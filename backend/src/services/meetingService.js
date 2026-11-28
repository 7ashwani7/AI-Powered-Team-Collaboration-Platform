import { Meeting } from '../models/Meeting.js';
import { MeetingNote } from '../models/MeetingNote.js';
import { Project } from '../models/Project.js';
import { Team } from '../models/Team.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { assertProjectAccess } from './projectService.js';
import { createTask } from './taskService.js';
import { recordActivity } from './activityService.js';
import { recordAuditLog } from './auditService.js';
import { createNotification } from './notificationService.js';
import { emitToWorkspace } from '../sockets/socketServer.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function serializeMeeting(m, notes = null) {
  return {
    id: m._id.toString(),
    title: m.title,
    description: m.description,
    scheduledAt: m.scheduledAt,
    durationMinutes: m.durationMinutes,
    meetingUrl: m.meetingUrl || '',
    status: m.status,
    organizerId: m.organizerId?._id ? m.organizerId._id.toString() : m.organizerId?.toString(),
    organizer: m.organizerId?._id
      ? { id: m.organizerId._id.toString(), name: m.organizerId.name, email: m.organizerId.email }
      : undefined,
    projectId: m.projectId?._id ? m.projectId._id.toString() : m.projectId ? m.projectId.toString() : null,
    project: m.projectId?._id
      ? { id: m.projectId._id.toString(), name: m.projectId.name, key: m.projectId.key }
      : null,
    teamId: m.teamId?._id ? m.teamId._id.toString() : m.teamId ? m.teamId.toString() : null,
    team: m.teamId?._id
      ? { id: m.teamId._id.toString(), name: m.teamId.name, code: m.teamId.code }
      : null,
    agenda: (m.agenda || []).map((a) => ({
      id: a._id.toString(),
      topic: a.topic,
      durationMinutes: a.durationMinutes,
      ownerId: a.ownerId ? a.ownerId.toString() : null,
      isCompleted: Boolean(a.isCompleted),
    })),
    participants: (m.participants || []).map((p) => ({
      userId: p.userId?._id ? p.userId._id.toString() : p.userId.toString(),
      name: p.userId?.name,
      email: p.userId?.email,
      avatarUrl: p.userId?.avatarUrl || '',
      rsvpStatus: p.rsvpStatus,
      attended: Boolean(p.attended),
    })),
    actionItems: (m.actionItems || []).map((item) => ({
      id: item._id.toString(),
      title: item.title,
      assigneeId: item.assigneeId?._id
        ? item.assigneeId._id.toString()
        : item.assigneeId
          ? item.assigneeId.toString()
          : null,
      assignee: item.assigneeId?._id
        ? { id: item.assigneeId._id.toString(), name: item.assigneeId.name }
        : null,
      dueDate: item.dueDate,
      status: item.status,
      linkedTaskId: item.linkedTaskId ? item.linkedTaskId.toString() : null,
    })),
    aiSummaryStatus: m.aiSummaryStatus,
    notes: notes
      ? {
          content: notes.content || '',
          transcript: notes.transcript || '',
          summary: notes.summary || '',
          updatedAt: notes.updatedAt,
        }
      : undefined,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
}

export function canViewMeeting(meeting, { userId, workspaceRole }) {
  if (workspaceRole === 'owner' || workspaceRole === 'admin') return true;
  const uid = String(userId);
  if (meeting.organizerId?.toString() === uid) return true;
  const isParticipant = meeting.participants?.some(
    (p) => (p.userId?._id ? p.userId._id.toString() : p.userId.toString()) === uid
  );
  if (workspaceRole === 'guest') return isParticipant;
  return true;
}

async function validateParticipants(workspaceId, organizerId, participantIds = []) {
  const uniqueIds = [...new Set([String(organizerId), ...participantIds.map(String)])];
  const valid = await WorkspaceMember.find({
    workspaceId,
    userId: { $in: uniqueIds },
    status: 'active',
  })
    .select('userId')
    .lean();

  if (valid.length !== uniqueIds.length) {
    throw new BadRequestError('All meeting participants must be active workspace members');
  }

  return uniqueIds.map((uid) => ({
    userId: uid,
    rsvpStatus: uid === String(organizerId) ? 'accepted' : 'invited',
    attended: false,
  }));
}

export async function listMeetings({ workspaceId, user, workspaceRole, query = {} }) {
  const { page, limit, skip, search } = parsePagination(query, {
    defaultSortBy: 'scheduledAt',
    allowedSortFields: ['scheduledAt', 'createdAt'],
  });

  const filter = { workspaceId };
  if (workspaceRole === 'guest') {
    filter['participants.userId'] = user._id;
  }

  const now = new Date();
  if (query.timeframe === 'upcoming') {
    filter.scheduledAt = { $gte: now };
    filter.status = { $in: ['scheduled', 'in_progress'] };
  } else if (query.timeframe === 'history') {
    filter.$or = [{ scheduledAt: { $lt: now } }, { status: { $in: ['completed', 'cancelled'] } }];
  }

  if (query.projectId && /^[0-9a-fA-F]{24}$/.test(query.projectId)) {
    filter.projectId = query.projectId;
  }
  if (query.teamId && /^[0-9a-fA-F]{24}$/.test(query.teamId)) {
    filter.teamId = query.teamId;
  }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$and = [...(filter.$and || []), { $or: [{ title: regex }, { description: regex }] }];
  }

  const sortDirection = query.timeframe === 'upcoming' ? 1 : -1;

  const [meetings, total] = await Promise.all([
    Meeting.find(filter)
      .sort({ scheduledAt: sortDirection })
      .skip(skip)
      .limit(limit)
      .populate('organizerId', 'name email')
      .populate('projectId', 'name key')
      .populate('teamId', 'name code')
      .populate('participants.userId', 'name email avatarUrl')
      .lean(),
    Meeting.countDocuments(filter),
  ]);

  return {
    meetings: meetings.map((m) => serializeMeeting(m)),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function createMeeting({
  workspaceId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  payload,
  meta = {},
}) {
  if (workspaceRole === 'guest') {
    throw new ForbiddenError('Guest members cannot schedule meetings');
  }

  if (payload.projectId) {
    await assertProjectAccess({
      workspaceId,
      projectId: payload.projectId,
      userId: user._id,
      workspaceRole,
      userTeamIds,
      teamRolesMap,
    });
  }
  if (payload.teamId) {
    const team = await Team.findOne({ _id: payload.teamId, workspaceId }).lean();
    if (!team) throw new BadRequestError('Selected team does not exist in this workspace');
  }

  const participants = await validateParticipants(
    workspaceId,
    user._id,
    payload.participantIds || []
  );

  const meeting = await Meeting.create({
    workspaceId,
    projectId: payload.projectId || null,
    teamId: payload.teamId || null,
    title: payload.title.trim(),
    description: (payload.description || '').trim(),
    scheduledAt: new Date(payload.scheduledAt),
    durationMinutes: payload.durationMinutes || 30,
    meetingUrl: (payload.meetingUrl || '').trim(),
    organizerId: user._id,
    agenda: payload.agenda || [],
    participants,
  });

  await MeetingNote.create({
    workspaceId,
    meetingId: meeting._id,
    contributors: [user._id],
    lastEditedBy: user._id,
  });

  await Promise.all([
    recordActivity({
      workspaceId,
      actorId: user._id,
      projectId: meeting.projectId,
      teamId: meeting.teamId,
      entityType: 'meeting',
      entityId: meeting._id,
      action: 'meeting.scheduled',
      summary: `${user.name} scheduled meeting "${meeting.title}"`,
    }),
    recordAuditLog({
      workspaceId,
      actorId: user._id,
      category: 'workspace',
      action: 'meeting.created',
      outcome: 'success',
      targetType: 'meeting',
      targetId: meeting._id,
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
    ...participants
      .filter((p) => p.userId.toString() !== user._id.toString())
      .map((p) =>
        createNotification({
          workspaceId,
          recipientId: p.userId,
          actorId: user._id,
          type: 'meeting_invite',
          title: `Meeting invite: ${meeting.title}`,
          message: `${user.name} invited you to "${meeting.title}"`,
          entityType: 'meeting',
          entityId: meeting._id,
        })
      ),
  ]);

  emitToWorkspace(workspaceId, 'meeting:updated', {
    id: meeting._id.toString(),
    title: meeting.title,
    scheduledAt: meeting.scheduledAt,
    status: meeting.status,
  });

  const populated = await Meeting.findById(meeting._id)
    .populate('organizerId', 'name email')
    .populate('projectId', 'name key')
    .populate('teamId', 'name code')
    .populate('participants.userId', 'name email avatarUrl')
    .lean();

  return serializeMeeting(populated);
}

export async function getMeetingDetails({ workspaceId, meetingId, user, workspaceRole }) {
  const meeting = await Meeting.findOne({ _id: meetingId, workspaceId })
    .populate('organizerId', 'name email')
    .populate('projectId', 'name key')
    .populate('teamId', 'name code')
    .populate('participants.userId', 'name email avatarUrl')
    .populate('actionItems.assigneeId', 'name email')
    .lean();

  if (!meeting) {
    throw new NotFoundError('Meeting not found in this workspace');
  }
  if (!canViewMeeting(meeting, { userId: user._id, workspaceRole })) {
    throw new ForbiddenError('You do not have access to this meeting');
  }

  const notes = await MeetingNote.findOne({ workspaceId, meetingId: meeting._id }).lean();
  return serializeMeeting(meeting, notes || { content: '', transcript: '', summary: '' });
}

export async function updateMeeting({ workspaceId, meetingId, workspaceRole, payload }) {
  if (workspaceRole === 'guest') {
    throw new ForbiddenError('Guest members cannot modify meetings');
  }

  const meeting = await Meeting.findOne({ _id: meetingId, workspaceId });
  if (!meeting) throw new NotFoundError('Meeting not found');

  if (payload.title !== undefined) meeting.title = payload.title.trim();
  if (payload.description !== undefined) meeting.description = payload.description.trim();
  if (payload.scheduledAt !== undefined) meeting.scheduledAt = new Date(payload.scheduledAt);
  if (payload.durationMinutes !== undefined) meeting.durationMinutes = payload.durationMinutes;
  if (payload.meetingUrl !== undefined) meeting.meetingUrl = payload.meetingUrl.trim();
  if (payload.status !== undefined) meeting.status = payload.status;
  if (payload.projectId !== undefined) {
    if (payload.projectId) {
      const proj = await Project.findOne({ _id: payload.projectId, workspaceId }).lean();
      if (!proj) throw new BadRequestError('Invalid projectId for this workspace');
    }
    meeting.projectId = payload.projectId;
  }
  if (payload.teamId !== undefined) meeting.teamId = payload.teamId;
  if (payload.agenda !== undefined) meeting.agenda = payload.agenda;
  if (payload.participantIds !== undefined) {
    meeting.participants = await validateParticipants(
      workspaceId,
      meeting.organizerId,
      payload.participantIds
    );
  }

  await meeting.save();

  const [populated, notes] = await Promise.all([
    Meeting.findById(meeting._id)
      .populate('organizerId', 'name email')
      .populate('projectId', 'name key')
      .populate('teamId', 'name code')
      .populate('participants.userId', 'name email avatarUrl')
      .populate('actionItems.assigneeId', 'name email')
      .lean(),
    MeetingNote.findOne({ workspaceId, meetingId: meeting._id }).lean(),
  ]);

  return serializeMeeting(populated, notes);
}

export async function updateParticipantRsvp({ workspaceId, meetingId, user, payload }) {
  const meeting = await Meeting.findOne({ _id: meetingId, workspaceId });
  if (!meeting) throw new NotFoundError('Meeting not found');

  const idx = meeting.participants.findIndex(
    (p) => p.userId.toString() === user._id.toString()
  );
  if (idx === -1) {
    throw new ForbiddenError('You are not listed as a participant on this meeting');
  }

  if (payload.rsvpStatus !== undefined) meeting.participants[idx].rsvpStatus = payload.rsvpStatus;
  if (payload.attended !== undefined) meeting.participants[idx].attended = payload.attended;
  await meeting.save();

  return {
    userId: user._id.toString(),
    rsvpStatus: meeting.participants[idx].rsvpStatus,
    attended: meeting.participants[idx].attended,
  };
}

export async function updateMeetingNotes({ workspaceId, meetingId, user, workspaceRole, payload }) {
  if (workspaceRole === 'guest') {
    throw new ForbiddenError('Guest members cannot edit meeting notes');
  }

  const meeting = await Meeting.findOne({ _id: meetingId, workspaceId }).lean();
  if (!meeting) throw new NotFoundError('Meeting not found');

  const updateFields = { lastEditedBy: user._id };
  if (payload.content !== undefined) updateFields.content = payload.content;
  if (payload.transcript !== undefined) updateFields.transcript = payload.transcript;
  if (payload.summary !== undefined) updateFields.summary = payload.summary;

  const notes = await MeetingNote.findOneAndUpdate(
    { workspaceId, meetingId },
    {
      $set: updateFields,
      $addToSet: { contributors: user._id },
    },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  await recordActivity({
    workspaceId,
    actorId: user._id,
    projectId: meeting.projectId || null,
    entityType: 'meeting',
    entityId: meeting._id,
    action: 'meeting.notes_updated',
    summary: `${user.name} updated notes for "${meeting.title}"`,
  });

  return {
    content: notes.content,
    transcript: notes.transcript,
    summary: notes.summary,
    updatedAt: notes.updatedAt,
  };
}

export async function addMeetingActionItem({ workspaceId, meetingId, workspaceRole, payload }) {
  if (workspaceRole === 'guest') {
    throw new ForbiddenError('Guest members cannot add meeting action items');
  }

  const meeting = await Meeting.findOne({ _id: meetingId, workspaceId });
  if (!meeting) throw new NotFoundError('Meeting not found');

  meeting.actionItems.push({
    title: payload.title.trim(),
    assigneeId: payload.assigneeId || null,
    dueDate: payload.dueDate ? new Date(payload.dueDate) : null,
    status: 'open',
  });
  await meeting.save();

  const added = meeting.actionItems[meeting.actionItems.length - 1];
  return {
    id: added._id.toString(),
    title: added.title,
    assigneeId: added.assigneeId ? added.assigneeId.toString() : null,
    dueDate: added.dueDate,
    status: added.status,
    linkedTaskId: null,
  };
}

export async function updateMeetingActionItem({
  workspaceId,
  meetingId,
  itemId,
  workspaceRole,
  payload,
}) {
  if (workspaceRole === 'guest') {
    throw new ForbiddenError('Guest members cannot modify action items');
  }

  const meeting = await Meeting.findOne({ _id: meetingId, workspaceId });
  if (!meeting) throw new NotFoundError('Meeting not found');

  const item = meeting.actionItems.id(itemId);
  if (!item) throw new NotFoundError('Action item not found');

  if (payload.status !== undefined) item.status = payload.status;
  if (payload.title !== undefined) item.title = payload.title.trim();
  await meeting.save();

  return {
    id: item._id.toString(),
    title: item.title,
    status: item.status,
    linkedTaskId: item.linkedTaskId ? item.linkedTaskId.toString() : null,
  };
}

export async function convertActionItemToTask({
  workspaceId,
  meetingId,
  itemId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  payload,
  meta = {},
}) {
  if (workspaceRole === 'guest') {
    throw new ForbiddenError('Guest members cannot convert action items into tasks');
  }

  const meeting = await Meeting.findOne({ _id: meetingId, workspaceId });
  if (!meeting) throw new NotFoundError('Meeting not found');

  const item = meeting.actionItems.id(itemId);
  if (!item) throw new NotFoundError('Action item not found');
  if (item.linkedTaskId) {
    throw new BadRequestError('Action item has already been converted to a task');
  }

  const targetProjectId = payload.projectId || (meeting.projectId ? meeting.projectId.toString() : '');
  if (!targetProjectId) {
    throw new BadRequestError('Select a target project to convert this action item into a task');
  }

  const task = await createTask({
    workspaceId,
    user,
    workspaceRole,
    userTeamIds,
    teamRolesMap,
    payload: {
      projectId: targetProjectId,
      title: item.title,
      description: `Converted from meeting "${meeting.title}"`,
      priority: payload.priority || 'medium',
      assignees: item.assigneeId ? [item.assigneeId.toString()] : [],
      dueDate: item.dueDate ? new Date(item.dueDate).toISOString() : null,
      sourceMeetingId: meeting._id,
    },
    meta,
  });

  item.status = 'converted';
  item.linkedTaskId = task.id;
  await meeting.save();

  await recordActivity({
    workspaceId,
    actorId: user._id,
    projectId: targetProjectId,
    entityType: 'meeting',
    entityId: meeting._id,
    action: 'meeting.action_converted',
    summary: `${user.name} converted action item "${item.title}" to task ${task.taskKey}`,
  });

  return {
    actionItem: {
      id: item._id.toString(),
      status: item.status,
      linkedTaskId: task.id,
    },
    task,
  };
}
