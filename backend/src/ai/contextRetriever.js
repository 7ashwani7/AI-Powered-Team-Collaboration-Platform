import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Team } from '../models/Team.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { Meeting } from '../models/Meeting.js';
import { MeetingNote } from '../models/MeetingNote.js';
import { DocumentModel } from '../models/Document.js';
import { CodeActivity } from '../models/CodeActivity.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { buildProjectVisibilityFilter } from '../services/dashboardService.js';
import { assertProjectAccess } from '../services/projectService.js';
import { canViewMeeting } from '../services/meetingService.js';
import { getEffectiveDocumentAccess } from '../services/documentService.js';

/**
 * Retrieves workspace context strictly enforcing project visibility, meeting privacy,
 * document ACL permissions, and active team/member scoping.
 */
export async function gatherAuthorizedWorkspaceContext({
  workspaceId,
  user,
  workspaceRole,
  userTeamIds = [],
  teamRolesMap = {},
  projectId = null,
}) {
  let accessibleProjects = [];

  if (projectId) {
    const project = await assertProjectAccess({
      workspaceId,
      projectId,
      userId: user._id,
      workspaceRole,
      userTeamIds,
      teamRolesMap,
    });
    const populated = await Project.findById(project._id)
      .populate('assignedTeams', 'name code')
      .populate('ownerId', 'name email')
      .lean();
    if (populated) accessibleProjects = [populated];
  } else {
    const projectFilter = buildProjectVisibilityFilter({
      workspaceId,
      userId: user._id,
      workspaceRole,
      userTeamIds,
    });
    accessibleProjects = await Project.find(projectFilter)
      .sort({ lastActivityAt: -1 })
      .limit(50)
      .populate('assignedTeams', 'name code')
      .populate('ownerId', 'name email')
      .lean();
  }

  const accessibleProjectIds = accessibleProjects.map((p) => p._id);

  const [tasks, teams, members, rawMeetings, rawDocuments, recentActivities, codeActivities] =
    await Promise.all([
      accessibleProjectIds.length > 0
        ? Task.find({
            workspaceId,
            projectId: { $in: accessibleProjectIds },
          })
            .sort({ updatedAt: -1 })
            .limit(300)
            .populate('assignees', 'name email')
            .populate('dependencies.blockedBy', 'taskKey title status')
            .lean()
        : Promise.resolve([]),
      workspaceRole === 'guest'
        ? Team.find({ _id: { $in: userTeamIds }, workspaceId, isArchived: false }).lean()
        : Team.find({ workspaceId, isArchived: false }).limit(200).lean(),
      WorkspaceMember.find({ workspaceId, status: 'active' })
        .populate('userId', 'name email')
        .limit(250)
        .lean(),
      Meeting.find({
        workspaceId,
        ...(projectId ? { projectId } : {}),
      })
        .sort({ scheduledAt: -1 })
        .limit(25)
        .populate('participants.userId', 'name email')
        .lean(),
      DocumentModel.find({
        workspaceId,
        isArchived: false,
        ...(projectId ? { projectId } : {}),
      })
        .sort({ updatedAt: -1 })
        .limit(40)
        .lean(),
      ActivityLog.find({
        workspaceId,
        ...(accessibleProjectIds.length > 0 ? { projectId: { $in: accessibleProjectIds } } : {}),
      })
        .sort({ createdAt: -1 })
        .limit(30)
        .populate('actorId', 'name')
        .lean(),
      accessibleProjectIds.length > 0
        ? CodeActivity.find({
            workspaceId,
            projectId: { $in: accessibleProjectIds },
          })
            .sort({ occurredAt: -1 })
            .limit(25)
            .lean()
        : Promise.resolve([]),
    ]);

  const meetings = rawMeetings.filter((m) =>
    canViewMeeting(m, { userId: user._id, workspaceRole })
  );

  const meetingIds = meetings.map((m) => m._id);
  const notes =
    meetingIds.length > 0
      ? await MeetingNote.find({ workspaceId, meetingId: { $in: meetingIds } }).lean()
      : [];
  const notesByMeeting = new Map(notes.map((n) => [n.meetingId.toString(), n]));

  const documents = rawDocuments.filter(
    (doc) =>
      getEffectiveDocumentAccess(doc, {
        userId: user._id,
        workspaceRole,
        userTeamIds,
        teamRolesMap,
      }) !== null
  );

  const memberSummaries = members
    .filter((m) => m.userId?._id)
    .map((m) => ({
      userId: m.userId._id.toString(),
      name: m.userId.name,
      email: m.userId.email,
      role: m.role,
    }));

  const allowedProjectIds = new Set(accessibleProjects.map((p) => p._id.toString()));
  const allowedTaskIds = new Set(tasks.map((t) => t._id.toString()));
  const allowedMeetingIds = new Set(meetings.map((m) => m._id.toString()));
  const allowedMemberIds = new Set(memberSummaries.map((m) => m.userId));

  return {
    projects: accessibleProjects,
    tasks,
    teams,
    members: memberSummaries,
    meetings: meetings.map((m) => ({ ...m, notes: notesByMeeting.get(m._id.toString()) || null })),
    documents,
    recentActivities,
    codeActivities,
    allowedIds: {
      allowedProjectIds,
      allowedTaskIds,
      allowedMeetingIds,
      allowedMemberIds,
    },
  };
}
