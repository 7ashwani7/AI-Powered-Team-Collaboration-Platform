import { Team } from '../models/Team.js';
import { TeamMember } from '../models/TeamMember.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { recordActivity, listActivityLogs } from './activityService.js';
import { recordAuditLog } from './auditService.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function canManageTeam(workspaceRole, teamRolesMap, teamId) {
  if (workspaceRole === 'owner' || workspaceRole === 'admin') return true;
  return teamRolesMap?.[String(teamId)] === 'team_lead';
}

export async function listTeams(workspaceId, callerRole, userTeamIds, query = {}) {
  const { page, limit, skip, sort, search } = parsePagination(query, {
    defaultSortBy: 'name',
    allowedSortFields: ['name', 'code', 'memberCount', 'createdAt'],
  });

  const filter = {
    workspaceId,
    isArchived: query.archived === 'true',
  };

  if (callerRole === 'guest') {
    filter._id = { $in: userTeamIds || [] };
  }

  if (query.department && typeof query.department === 'string' && query.department.trim()) {
    filter.department = query.department.trim();
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: regex }, { code: regex }, { department: regex }];
  }

  const [teams, total, departments] = await Promise.all([
    Team.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Team.countDocuments(filter),
    Team.distinct('department', {
      workspaceId,
      isArchived: false,
      department: { $ne: '' },
    }),
  ]);

  return {
    teams: teams.map((t) => ({
      id: t._id.toString(),
      name: t.name,
      code: t.code,
      description: t.description,
      department: t.department,
      memberCount: t.memberCount,
      isArchived: t.isArchived,
      createdAt: t.createdAt,
    })),
    departments: departments.sort(),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function createTeam(workspace, actorMember, payload, meta = {}) {
  if (actorMember.role === 'guest') {
    throw new ForbiddenError('Guest members cannot create teams');
  }
  if (actorMember.role === 'member' && !workspace.settings?.allowMemberTeamCreation) {
    throw new ForbiddenError('Team creation is restricted to workspace administrators');
  }

  const normalizedCode = payload.code.trim().toUpperCase();
  const normalizedName = payload.name.trim();

  const existing = await Team.findOne({
    workspaceId: workspace._id,
    $or: [{ code: normalizedCode }, { name: normalizedName }],
  }).lean();

  if (existing) {
    throw new ConflictError('A team with this name or code already exists in this workspace');
  }

  const team = await Team.create({
    workspaceId: workspace._id,
    name: normalizedName,
    code: normalizedCode,
    description: (payload.description || '').trim(),
    department: (payload.department || '').trim(),
    createdBy: actorMember.userId,
    memberCount: 1,
  });

  await TeamMember.create({
    workspaceId: workspace._id,
    teamId: team._id,
    userId: actorMember.userId,
    role: 'team_lead',
    addedBy: actorMember.userId,
  });

  await Promise.all([
    recordActivity({
      workspaceId: workspace._id,
      actorId: actorMember.userId,
      teamId: team._id,
      entityType: 'team',
      entityId: team._id,
      action: 'team.created',
      summary: `Created team ${team.name} (${team.code})`,
    }),
    recordAuditLog({
      workspaceId: workspace._id,
      actorId: actorMember.userId,
      category: 'workspace',
      action: 'team.created',
      outcome: 'success',
      targetType: 'team',
      targetId: team._id,
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
  ]);

  return {
    id: team._id.toString(),
    name: team.name,
    code: team.code,
    description: team.description,
    department: team.department,
    memberCount: team.memberCount,
    isArchived: team.isArchived,
  };
}

export async function getTeamOverview(workspaceId, teamId, callerRole, teamRolesMap) {
  const team = await Team.findOne({ _id: teamId, workspaceId }).lean();
  if (!team) {
    throw new NotFoundError('Team not found in this workspace');
  }

  if (callerRole === 'guest' && !teamRolesMap?.[String(teamId)]) {
    throw new ForbiddenError('Guest members can only view teams they belong to');
  }

  const [members, activity] = await Promise.all([
    TeamMember.find({ workspaceId, teamId })
      .populate('userId', 'name email avatarUrl jobTitle')
      .sort({ role: 1, createdAt: 1 })
      .lean(),
    listActivityLogs({ workspaceId, teamId, limit: 25, skip: 0 }),
  ]);

  return {
    team: {
      id: team._id.toString(),
      name: team.name,
      code: team.code,
      description: team.description,
      department: team.department,
      memberCount: team.memberCount,
      isArchived: team.isArchived,
      createdAt: team.createdAt,
    },
    callerTeamRole: teamRolesMap?.[String(teamId)] || null,
    members: members
      .filter((m) => m.userId)
      .map((m) => ({
        id: m._id.toString(),
        userId: m.userId._id.toString(),
        name: m.userId.name,
        email: m.userId.email,
        avatarUrl: m.userId.avatarUrl || '',
        jobTitle: m.userId.jobTitle || '',
        role: m.role,
        joinedAt: m.createdAt,
      })),
    activity: activity.items,
  };
}

export async function updateTeam(workspaceId, teamId, actorMember, teamRolesMap, payload, meta = {}) {
  if (!canManageTeam(actorMember.role, teamRolesMap, teamId)) {
    throw new ForbiddenError('Only workspace admins or team leads can edit this team');
  }

  const team = await Team.findOne({ _id: teamId, workspaceId });
  if (!team) {
    throw new NotFoundError('Team not found in this workspace');
  }

  if (payload.name !== undefined) team.name = payload.name.trim();
  if (payload.description !== undefined) team.description = payload.description.trim();
  if (payload.department !== undefined) team.department = payload.department.trim();
  if (payload.isArchived !== undefined) team.isArchived = payload.isArchived;
  await team.save();

  await Promise.all([
    recordActivity({
      workspaceId,
      actorId: actorMember.userId,
      teamId: team._id,
      entityType: 'team',
      entityId: team._id,
      action: 'team.updated',
      summary: `Updated team ${team.name}`,
    }),
    recordAuditLog({
      workspaceId,
      actorId: actorMember.userId,
      category: 'workspace',
      action: 'team.updated',
      outcome: 'success',
      targetType: 'team',
      targetId: team._id,
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
  ]);

  return {
    id: team._id.toString(),
    name: team.name,
    code: team.code,
    description: team.description,
    department: team.department,
    memberCount: team.memberCount,
    isArchived: team.isArchived,
  };
}

export async function addTeamMember(workspaceId, teamId, actorMember, teamRolesMap, payload, meta = {}) {
  if (!canManageTeam(actorMember.role, teamRolesMap, teamId)) {
    throw new ForbiddenError('Only workspace admins or team leads can add team members');
  }

  const [team, wsMember] = await Promise.all([
    Team.findOne({ _id: teamId, workspaceId, isArchived: false }),
    WorkspaceMember.findOne({
      workspaceId,
      userId: payload.userId,
      status: 'active',
    }).populate('userId', 'name email avatarUrl jobTitle'),
  ]);

  if (!team) {
    throw new NotFoundError('Active team not found in this workspace');
  }
  if (!wsMember || !wsMember.userId) {
    throw new BadRequestError('Target user must be an active member of the same workspace');
  }

  const existing = await TeamMember.findOne({
    workspaceId,
    teamId,
    userId: payload.userId,
  }).lean();
  if (existing) {
    throw new ConflictError('User is already a member of this team');
  }

  const membership = await TeamMember.create({
    workspaceId,
    teamId,
    userId: payload.userId,
    role: payload.role || 'team_member',
    addedBy: actorMember.userId,
  });

  team.memberCount = await TeamMember.countDocuments({ workspaceId, teamId });
  await team.save();

  await Promise.all([
    recordActivity({
      workspaceId,
      actorId: actorMember.userId,
      teamId: team._id,
      entityType: 'team',
      entityId: team._id,
      action: 'team.member_added',
      summary: `Added ${wsMember.userId.name} to ${team.name} as ${membership.role}`,
    }),
    recordAuditLog({
      workspaceId,
      actorId: actorMember.userId,
      category: 'rbac',
      action: 'team_member.added',
      outcome: 'success',
      targetType: 'team',
      targetId: team._id,
      details: { targetUserId: payload.userId, role: membership.role },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
  ]);

  return {
    id: membership._id.toString(),
    userId: wsMember.userId._id.toString(),
    name: wsMember.userId.name,
    email: wsMember.userId.email,
    avatarUrl: wsMember.userId.avatarUrl || '',
    jobTitle: wsMember.userId.jobTitle || '',
    role: membership.role,
    joinedAt: membership.createdAt,
  };
}

export async function updateTeamMemberRole(
  workspaceId,
  teamId,
  targetUserId,
  actorMember,
  teamRolesMap,
  payload,
  meta = {}
) {
  if (!canManageTeam(actorMember.role, teamRolesMap, teamId)) {
    throw new ForbiddenError('Only workspace admins or team leads can update team roles');
  }

  const membership = await TeamMember.findOne({ workspaceId, teamId, userId: targetUserId });
  if (!membership) {
    throw new NotFoundError('Team member not found');
  }

  const previousRole = membership.role;
  membership.role = payload.role;
  await membership.save();

  await recordAuditLog({
    workspaceId,
    actorId: actorMember.userId,
    category: 'rbac',
    action: 'team_member.role_updated',
    outcome: 'success',
    targetType: 'team',
    targetId: teamId,
    details: { targetUserId, previousRole, newRole: membership.role },
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });

  return {
    userId: targetUserId,
    role: membership.role,
  };
}

export async function removeTeamMember(
  workspaceId,
  teamId,
  targetUserId,
  actorMember,
  teamRolesMap,
  meta = {}
) {
  if (!canManageTeam(actorMember.role, teamRolesMap, teamId)) {
    throw new ForbiddenError('Only workspace admins or team leads can remove team members');
  }

  const deleted = await TeamMember.findOneAndDelete({ workspaceId, teamId, userId: targetUserId });
  if (!deleted) {
    throw new NotFoundError('Team member not found');
  }

  const count = await TeamMember.countDocuments({ workspaceId, teamId });
  await Team.updateOne({ _id: teamId, workspaceId }, { memberCount: count });

  await Promise.all([
    recordActivity({
      workspaceId,
      actorId: actorMember.userId,
      teamId,
      entityType: 'team',
      entityId: teamId,
      action: 'team.member_removed',
      summary: 'Removed a member from team roster',
    }),
    recordAuditLog({
      workspaceId,
      actorId: actorMember.userId,
      category: 'rbac',
      action: 'team_member.removed',
      outcome: 'success',
      targetType: 'team',
      targetId: teamId,
      details: { targetUserId },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
  ]);
}
