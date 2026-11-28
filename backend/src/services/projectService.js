import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Team } from '../models/Team.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { listActivityLogs, recordActivity } from './activityService.js';
import { recordAuditLog } from './auditService.js';
import { buildProjectVisibilityFilter } from './dashboardService.js';
import { createNotification } from './notificationService.js';
import { emitToProject, emitToWorkspace } from '../sockets/socketServer.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Checks whether a caller can view a specific project under workspace/team/private visibility rules.
 */
export function canViewProject(project, { userId, workspaceRole, userTeamIds }) {
  if (!project) return false;
  if (workspaceRole === 'owner' || workspaceRole === 'admin') return true;

  const uid = String(userId);
  if (project.ownerId?.toString() === uid) return true;
  if (project.explicitMembers?.some((id) => id.toString() === uid)) return true;

  if (workspaceRole === 'guest') {
    return (
      project.visibility === 'team' &&
      project.assignedTeams?.some((tid) => userTeamIds?.some((uTid) => uTid.toString() === tid.toString()))
    );
  }

  if (project.visibility === 'workspace') return true;
  if (project.visibility === 'team') {
    return project.assignedTeams?.some((tid) =>
      userTeamIds?.some((uTid) => uTid.toString() === tid.toString())
    );
  }

  return false;
}

/**
 * Checks whether a caller has write permissions on a project (excludes guests and team_observers).
 */
export function canEditProject(project, { userId, workspaceRole, teamRolesMap }) {
  if (!project) return false;
  if (workspaceRole === 'owner' || workspaceRole === 'admin') return true;
  if (workspaceRole === 'guest') return false;

  const uid = String(userId);
  if (project.ownerId?.toString() === uid) return true;

  const hasTeamWriteAccess = project.assignedTeams?.some((tid) => {
    const role = teamRolesMap?.[tid.toString()];
    return role === 'team_lead' || role === 'team_member';
  });

  if (hasTeamWriteAccess) return true;
  if (project.visibility === 'workspace' && workspaceRole === 'member') return true;
  if (project.explicitMembers?.some((id) => id.toString() === uid)) return true;

  return false;
}

export async function assertProjectAccess(
  { workspaceId, projectId, userId, workspaceRole, userTeamIds, teamRolesMap },
  { requireWrite = false } = {}
) {
  const project = await Project.findOne({ _id: projectId, workspaceId });
  if (!project) {
    throw new NotFoundError('Project not found in this workspace');
  }

  if (!canViewProject(project, { userId, workspaceRole, userTeamIds })) {
    throw new ForbiddenError('You do not have access to this project');
  }

  if (requireWrite && !canEditProject(project, { userId, workspaceRole, teamRolesMap })) {
    throw new ForbiddenError('You do not have write permission on this project');
  }

  return project;
}

/**
 * Recomputes real progressStats on a Project directly from persisted Tasks.
 */
export async function recalculateProjectProgress(workspaceId, projectId) {
  const [totalTasks, completedTasks] = await Promise.all([
    Task.countDocuments({ workspaceId, projectId }),
    Task.countDocuments({ workspaceId, projectId, status: 'done' }),
  ]);

  const progressPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  await Project.updateOne(
    { _id: projectId, workspaceId },
    {
      $set: {
        'progressStats.totalTasks': totalTasks,
        'progressStats.completedTasks': completedTasks,
        'progressStats.progressPercent': progressPercent,
        lastActivityAt: new Date(),
      },
    }
  );

  return { totalTasks, completedTasks, progressPercent };
}

async function validateWorkspaceTeams(workspaceId, teamIds = []) {
  if (!teamIds || teamIds.length === 0) return [];
  const uniqueIds = [...new Set(teamIds.map(String))];
  const teams = await Team.find({
    _id: { $in: uniqueIds },
    workspaceId,
    isArchived: false,
  })
    .select('_id')
    .lean();

  if (teams.length !== uniqueIds.length) {
    throw new BadRequestError('One or more assigned teams do not belong to this workspace');
  }
  return teams.map((t) => t._id);
}

async function validateWorkspaceUsers(workspaceId, userIds = []) {
  if (!userIds || userIds.length === 0) return [];
  const uniqueIds = [...new Set(userIds.map(String))];
  const members = await WorkspaceMember.find({
    workspaceId,
    userId: { $in: uniqueIds },
    status: 'active',
  })
    .select('userId')
    .lean();

  if (members.length !== uniqueIds.length) {
    throw new BadRequestError('One or more selected users are not active members of this workspace');
  }
  return members.map((m) => m.userId);
}

function serializeProject(p) {
  return {
    id: p._id.toString(),
    name: p.name,
    key: p.key,
    description: p.description,
    status: p.status,
    priority: p.priority,
    visibility: p.visibility,
    assignedTeams: (p.assignedTeams || []).map((t) =>
      t?._id ? { id: t._id.toString(), name: t.name, code: t.code } : t.toString()
    ),
    ownerId: p.ownerId?._id ? p.ownerId._id.toString() : p.ownerId?.toString(),
    owner: p.ownerId?._id
      ? { id: p.ownerId._id.toString(), name: p.ownerId.name, email: p.ownerId.email }
      : undefined,
    startDate: p.startDate,
    dueDate: p.dueDate,
    progressStats: p.progressStats || { totalTasks: 0, completedTasks: 0, progressPercent: 0 },
    lastActivityAt: p.lastActivityAt,
    archivedAt: p.archivedAt,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export async function listProjects({ workspaceId, user, workspaceRole, userTeamIds, query = {} }) {
  const { page, limit, skip, sort, search } = parsePagination(query, {
    defaultSortBy: 'lastActivityAt',
    allowedSortFields: ['lastActivityAt', 'dueDate', 'name', 'priority', 'createdAt'],
  });

  const baseVisibility = buildProjectVisibilityFilter({
    workspaceId,
    userId: user._id,
    workspaceRole,
    userTeamIds,
  });

  if (query.status === 'archived' || query.archived === 'true') {
    baseVisibility.status = 'archived';
  } else if (
    query.status &&
    ['planning', 'active', 'at_risk', 'on_hold', 'completed'].includes(query.status)
  ) {
    baseVisibility.status = query.status;
  }

  if (query.priority && ['low', 'medium', 'high', 'critical'].includes(query.priority)) {
    baseVisibility.priority = query.priority;
  }

  if (query.teamId && /^[0-9a-fA-F]{24}$/.test(query.teamId)) {
    baseVisibility.assignedTeams = query.teamId;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    baseVisibility.$and = [
      ...(baseVisibility.$and || []),
      { $or: [{ name: regex }, { key: regex }] },
    ];
  }

  const [projects, total] = await Promise.all([
    Project.find(baseVisibility)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('assignedTeams', 'name code')
      .populate('ownerId', 'name email')
      .lean(),
    Project.countDocuments(baseVisibility),
  ]);

  return {
    projects: projects.map(serializeProject),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function createProject({ workspaceId, user, workspaceRole, payload, meta = {} }) {
  if (workspaceRole === 'guest') {
    throw new ForbiddenError('Guest members cannot create projects');
  }

  const normalizedKey = payload.key.trim().toUpperCase();
  const existing = await Project.findOne({ workspaceId, key: normalizedKey }).lean();
  if (existing) {
    throw new ConflictError(`Project key "${normalizedKey}" already exists in this workspace`, 'PROJECT_KEY_EXISTS');
  }

  const [validTeams, validMembers] = await Promise.all([
    validateWorkspaceTeams(workspaceId, payload.assignedTeams),
    validateWorkspaceUsers(workspaceId, payload.explicitMembers),
  ]);

  const project = await Project.create({
    workspaceId,
    name: payload.name.trim(),
    key: normalizedKey,
    description: (payload.description || '').trim(),
    status: payload.status || 'planning',
    priority: payload.priority || 'medium',
    visibility: payload.visibility || 'team',
    assignedTeams: validTeams,
    explicitMembers: validMembers,
    ownerId: user._id,
    startDate: payload.startDate ? new Date(payload.startDate) : null,
    dueDate: payload.dueDate ? new Date(payload.dueDate) : null,
    lastActivityAt: new Date(),
  });

  await Promise.all([
    recordActivity({
      workspaceId,
      actorId: user._id,
      projectId: project._id,
      teamId: validTeams[0] || null,
      entityType: 'project',
      entityId: project._id,
      action: 'project.created',
      summary: `${user.name} created project ${project.name} (${project.key})`,
    }),
    recordAuditLog({
      workspaceId,
      actorId: user._id,
      category: 'workspace',
      action: 'project.created',
      outcome: 'success',
      targetType: 'project',
      targetId: project._id,
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
  ]);

  const populated = await Project.findById(project._id)
    .populate('assignedTeams', 'name code')
    .populate('ownerId', 'name email')
    .lean();

  const serialized = serializeProject(populated);
  emitToWorkspace(workspaceId, 'project:created', serialized);

  return serialized;
}

export async function getProjectDetails({
  workspaceId,
  projectId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
}) {
  const projectDoc = await assertProjectAccess({
    workspaceId,
    projectId,
    userId: user._id,
    workspaceRole,
    userTeamIds,
    teamRolesMap,
  });

  const [populated, activity] = await Promise.all([
    Project.findById(projectDoc._id)
      .populate('assignedTeams', 'name code department')
      .populate('ownerId', 'name email avatarUrl')
      .lean(),
    listActivityLogs({ workspaceId, projectId, limit: 30, skip: 0 }),
  ]);

  return {
    project: serializeProject(populated),
    permissions: {
      canEdit: canEditProject(projectDoc, { userId: user._id, workspaceRole, teamRolesMap }),
      canArchive:
        workspaceRole === 'owner' ||
        workspaceRole === 'admin' ||
        projectDoc.ownerId.toString() === user._id.toString(),
    },
    activity: activity.items,
  };
}

export async function updateProject({
  workspaceId,
  projectId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  payload,
  meta = {},
}) {
  const project = await assertProjectAccess(
    {
      workspaceId,
      projectId,
      userId: user._id,
      workspaceRole,
      userTeamIds,
      teamRolesMap,
    },
    { requireWrite: true }
  );

  if (project.status === 'archived') {
    throw new BadRequestError('Restore an archived project before editing it');
  }

  const nextStart = payload.startDate !== undefined ? (payload.startDate ? new Date(payload.startDate) : null) : project.startDate;
  const nextDue = payload.dueDate !== undefined ? (payload.dueDate ? new Date(payload.dueDate) : null) : project.dueDate;
  if (nextStart && nextDue && nextDue < nextStart) {
    throw new BadRequestError('Due date cannot be earlier than start date');
  }

  const changes = [];
  if (payload.name !== undefined && payload.name.trim() !== project.name) {
    project.name = payload.name.trim();
    changes.push('name');
  }
  if (payload.description !== undefined) {
    project.description = payload.description.trim();
    changes.push('description');
  }
  if (payload.status !== undefined && payload.status !== project.status) {
    changes.push(`status (${project.status} -> ${payload.status})`);
    project.status = payload.status;
  }
  if (payload.priority !== undefined && payload.priority !== project.priority) {
    changes.push(`priority (${project.priority} -> ${payload.priority})`);
    project.priority = payload.priority;
  }
  if (payload.visibility !== undefined) {
    project.visibility = payload.visibility;
    changes.push('visibility');
  }
  if (payload.startDate !== undefined) {
    project.startDate = nextStart;
    changes.push('startDate');
  }
  if (payload.dueDate !== undefined) {
    project.dueDate = nextDue;
    changes.push('dueDate');
  }
  if (payload.assignedTeams !== undefined) {
    project.assignedTeams = await validateWorkspaceTeams(workspaceId, payload.assignedTeams);
    changes.push('assignedTeams');
  }
  if (payload.explicitMembers !== undefined) {
    project.explicitMembers = await validateWorkspaceUsers(workspaceId, payload.explicitMembers);
    changes.push('explicitMembers');
  }

  project.lastActivityAt = new Date();
  await project.save();

  await Promise.all([
    recordActivity({
      workspaceId,
      actorId: user._id,
      projectId: project._id,
      entityType: 'project',
      entityId: project._id,
      action: 'project.updated',
      summary: `${user.name} updated ${project.key}${changes.length > 0 ? `: ${changes.join(', ')}` : ''}`,
    }),
    recordAuditLog({
      workspaceId,
      actorId: user._id,
      category: 'workspace',
      action: 'project.updated',
      outcome: 'success',
      targetType: 'project',
      targetId: project._id,
      details: { changes },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
  ]);

  const populated = await Project.findById(project._id)
    .populate('assignedTeams', 'name code')
    .populate('ownerId', 'name email')
    .lean();

  const serialized = serializeProject(populated);

  if (project.ownerId && project.ownerId.toString() !== user._id.toString()) {
    await createNotification({
      workspaceId,
      recipientId: project.ownerId,
      actorId: user._id,
      type: 'project_updated',
      title: `Project ${project.key} updated`,
      message: `${user.name} updated "${project.name}"`,
      entityType: 'project',
      entityId: project._id,
    });
  }

  emitToProject(project._id, 'project:updated', serialized);
  emitToWorkspace(workspaceId, 'project:updated', serialized);

  return serialized;
}

export async function archiveOrRestoreProject({
  workspaceId,
  projectId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  archive,
  meta = {},
}) {
  const project = await assertProjectAccess({
    workspaceId,
    projectId,
    userId: user._id,
    workspaceRole,
    userTeamIds,
    teamRolesMap,
  });

  const allowed =
    workspaceRole === 'owner' ||
    workspaceRole === 'admin' ||
    project.ownerId.toString() === user._id.toString();

  if (!allowed) {
    throw new ForbiddenError('Only project owners or workspace administrators can archive or restore projects');
  }

  project.status = archive ? 'archived' : 'active';
  project.archivedAt = archive ? new Date() : null;
  project.lastActivityAt = new Date();
  await project.save();

  const action = archive ? 'project.archived' : 'project.restored';
  await Promise.all([
    recordActivity({
      workspaceId,
      actorId: user._id,
      projectId: project._id,
      entityType: 'project',
      entityId: project._id,
      action,
      summary: `${user.name} ${archive ? 'archived' : 'restored'} project ${project.name}`,
    }),
    recordAuditLog({
      workspaceId,
      actorId: user._id,
      category: 'workspace',
      action,
      outcome: 'success',
      targetType: 'project',
      targetId: project._id,
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
  ]);

  const populated = await Project.findById(project._id)
    .populate('assignedTeams', 'name code')
    .populate('ownerId', 'name email')
    .lean();

  const serialized = serializeProject(populated);

  if (project.ownerId && project.ownerId.toString() !== user._id.toString()) {
    await createNotification({
      workspaceId,
      recipientId: project.ownerId,
      actorId: user._id,
      type: 'project_updated',
      title: `Project ${project.key} updated`,
      message: `${user.name} updated "${project.name}"`,
      entityType: 'project',
      entityId: project._id,
    });
  }

  emitToProject(project._id, 'project:updated', serialized);
  emitToWorkspace(workspaceId, 'project:updated', serialized);

  return serialized;
}
