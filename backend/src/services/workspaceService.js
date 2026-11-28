import { Workspace } from '../models/Workspace.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { WorkspaceInvitation } from '../models/WorkspaceInvitation.js';
import { Team } from '../models/Team.js';
import { TeamMember } from '../models/TeamMember.js';
import { User } from '../models/User.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/AppError.js';
import { generateRandomToken, sha256Hash } from '../utils/crypto.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { sendWorkspaceInvitationEmail } from '../integrations/email/emailService.js';
import { recordAuditLog } from './auditService.js';
import { recordActivity } from './activityService.js';
import { createNotification } from './notificationService.js';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toWorkspaceSlug(name) {
  const base = String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'workspace';
}

async function generateUniqueSlug(desiredNameOrSlug) {
  const base = toWorkspaceSlug(desiredNameOrSlug);
  const existing = await Workspace.findOne({ slug: base }).lean();
  if (!existing) return base;
  const suffix = generateRandomToken(3);
  return `${base.slice(0, 56)}-${suffix}`;
}

export async function listUserWorkspaces(userId) {
  const memberships = await WorkspaceMember.find({
    userId,
    status: 'active',
  })
    .populate('workspaceId')
    .sort({ joinedAt: 1 })
    .lean();

  const user = await User.findById(userId).select('lastActiveWorkspaceId').lean();

  return memberships
    .filter((m) => m.workspaceId && !m.workspaceId.isArchived)
    .map((m) => ({
      id: m.workspaceId._id.toString(),
      name: m.workspaceId.name,
      slug: m.workspaceId.slug,
      description: m.workspaceId.description,
      settings: m.workspaceId.settings,
      role: m.role,
      joinedAt: m.joinedAt,
      isLastActive:
        user?.lastActiveWorkspaceId?.toString() === m.workspaceId._id.toString(),
    }));
}

export async function createWorkspace(user, payload, meta = {}) {
  let slug;
  if (payload.slug) {
    const cleanSlug = toWorkspaceSlug(payload.slug);
    const conflict = await Workspace.findOne({ slug: cleanSlug }).lean();
    if (conflict) {
      throw new ConflictError('Workspace slug is already in use', 'SLUG_EXISTS');
    }
    slug = cleanSlug;
  } else {
    slug = await generateUniqueSlug(payload.name);
  }

  const workspace = await Workspace.create({
    name: payload.name.trim(),
    slug,
    description: (payload.description || '').trim(),
    ownerId: user._id,
    settings: {
      timezone: payload.timezone || 'UTC',
    },
  });

  await WorkspaceMember.create({
    workspaceId: workspace._id,
    userId: user._id,
    role: 'owner',
    status: 'active',
    invitedBy: user._id,
  });

  await User.updateOne({ _id: user._id }, { lastActiveWorkspaceId: workspace._id });

  await Promise.all([
    recordAuditLog({
      workspaceId: workspace._id,
      actorId: user._id,
      category: 'workspace',
      action: 'workspace.created',
      outcome: 'success',
      targetType: 'workspace',
      targetId: workspace._id,
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
    recordActivity({
      workspaceId: workspace._id,
      actorId: user._id,
      entityType: 'workspace',
      entityId: workspace._id,
      action: 'workspace.created',
      summary: `${user.name} created workspace "${workspace.name}"`,
    }),
  ]);

  return {
    id: workspace._id.toString(),
    name: workspace.name,
    slug: workspace.slug,
    description: workspace.description,
    settings: workspace.settings,
    role: 'owner',
  };
}

export async function switchActiveWorkspace(userId, workspaceId) {
  const membership = await WorkspaceMember.findOne({
    workspaceId,
    userId,
    status: 'active',
  })
    .populate('workspaceId')
    .lean();

  if (!membership || !membership.workspaceId || membership.workspaceId.isArchived) {
    throw new ForbiddenError('Workspace access denied or workspace unavailable');
  }

  await User.updateOne({ _id: userId }, { lastActiveWorkspaceId: workspaceId });

  const teamMemberships = await TeamMember.find({ workspaceId, userId }).lean();
  const teamRoles = {};
  for (const tm of teamMemberships) {
    teamRoles[tm.teamId.toString()] = tm.role;
  }

  return {
    workspace: {
      id: membership.workspaceId._id.toString(),
      name: membership.workspaceId.name,
      slug: membership.workspaceId.slug,
      description: membership.workspaceId.description,
      settings: membership.workspaceId.settings,
      role: membership.role,
    },
    teamRoles,
  };
}

export async function getWorkspaceDetails(workspace, workspaceRole, teamRolesMap) {
  const [memberCount, teamCount] = await Promise.all([
    WorkspaceMember.countDocuments({ workspaceId: workspace._id, status: 'active' }),
    Team.countDocuments({ workspaceId: workspace._id, isArchived: false }),
  ]);

  return {
    id: workspace._id.toString(),
    name: workspace.name,
    slug: workspace.slug,
    description: workspace.description,
    ownerId: workspace.ownerId.toString(),
    settings: workspace.settings,
    role: workspaceRole,
    teamRoles: teamRolesMap,
    counts: {
      members: memberCount,
      teams: teamCount,
    },
    createdAt: workspace.createdAt,
  };
}

export async function updateWorkspaceSettings(workspace, actorUser, payload, meta = {}) {
  const updateDoc = {};
  if (payload.name !== undefined) updateDoc.name = payload.name.trim();
  if (payload.description !== undefined) updateDoc.description = payload.description.trim();

  if (payload.settings) {
    for (const key of [
      'timezone',
      'allowMemberTeamCreation',
      'allowLeadRepoLinking',
      'aiEnabled',
      'overloadTaskThreshold',
      'inactiveProjectDays',
    ]) {
      if (payload.settings[key] !== undefined) {
        updateDoc[`settings.${key}`] = payload.settings[key];
      }
    }
  }

  const updated = await Workspace.findByIdAndUpdate(
    workspace._id,
    { $set: updateDoc },
    { new: true, runValidators: true }
  ).lean();

  await recordAuditLog({
    workspaceId: workspace._id,
    actorId: actorUser._id,
    category: 'workspace',
    action: 'workspace.settings_updated',
    outcome: 'success',
    targetType: 'workspace',
    targetId: workspace._id,
    details: { updatedFields: Object.keys(updateDoc) },
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });

  return {
    id: updated._id.toString(),
    name: updated.name,
    slug: updated.slug,
    description: updated.description,
    settings: updated.settings,
  };
}

export async function listWorkspaceMembers(workspaceId, query = {}) {
  const { page, limit, skip, search } = parsePagination(query, {
    defaultSortBy: 'joinedAt',
    allowedSortFields: ['joinedAt', 'role'],
  });

  const filter = { workspaceId };
  if (query.role && ['owner', 'admin', 'member', 'guest'].includes(query.role)) {
    filter.role = query.role;
  }
  if (query.status && ['active', 'suspended'].includes(query.status)) {
    filter.status = query.status;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    const matchingUsers = await User.find({
      $or: [{ name: regex }, { email: regex }],
    })
      .select('_id')
      .lean();
    filter.userId = { $in: matchingUsers.map((u) => u._id) };
  }

  const [members, total] = await Promise.all([
    WorkspaceMember.find(filter)
      .sort({ role: 1, joinedAt: 1 })
      .skip(skip)
      .limit(limit)
      .populate('userId', 'name email avatarUrl jobTitle isEmailVerified')
      .lean(),
    WorkspaceMember.countDocuments(filter),
  ]);

  return {
    members: members
      .filter((m) => m.userId)
      .map((m) => ({
        id: m._id.toString(),
        userId: m.userId._id.toString(),
        name: m.userId.name,
        email: m.userId.email,
        avatarUrl: m.userId.avatarUrl || '',
        jobTitle: m.userId.jobTitle || '',
        isEmailVerified: m.userId.isEmailVerified,
        role: m.role,
        status: m.status,
        joinedAt: m.joinedAt,
      })),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function updateWorkspaceMember(workspace, actorMember, targetUserId, payload, meta = {}) {
  const targetMember = await WorkspaceMember.findOne({
    workspaceId: workspace._id,
    userId: targetUserId,
  });

  if (!targetMember) {
    throw new NotFoundError('Workspace member not found');
  }

  if (targetMember.role === 'owner' && actorMember.role !== 'owner') {
    throw new ForbiddenError('Only workspace owners can modify an owner account');
  }

  if (payload.role === 'owner' && actorMember.role !== 'owner') {
    throw new ForbiddenError('Only workspace owners can assign owner role');
  }

  if (targetMember.role === 'owner' && (payload.role && payload.role !== 'owner' || payload.status === 'suspended')) {
    const activeOwners = await WorkspaceMember.countDocuments({
      workspaceId: workspace._id,
      role: 'owner',
      status: 'active',
    });
    if (activeOwners <= 1) {
      throw new BadRequestError('Workspace must retain at least one active owner', null, 'SOLE_OWNER_REQUIRED');
    }
  }

  const previous = { role: targetMember.role, status: targetMember.status };
  if (payload.role !== undefined) targetMember.role = payload.role;
  if (payload.status !== undefined) targetMember.status = payload.status;
  await targetMember.save();

  await recordAuditLog({
    workspaceId: workspace._id,
    actorId: actorMember.userId,
    category: 'rbac',
    action: 'workspace_member.updated',
    outcome: 'success',
    targetType: 'user',
    targetId: targetUserId,
    details: { before: previous, after: { role: targetMember.role, status: targetMember.status } },
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });

  return {
    userId: targetUserId,
    role: targetMember.role,
    status: targetMember.status,
  };
}

export async function removeWorkspaceMember(workspace, actorMember, targetUserId, meta = {}) {
  const targetMember = await WorkspaceMember.findOne({
    workspaceId: workspace._id,
    userId: targetUserId,
  });

  if (!targetMember) {
    throw new NotFoundError('Workspace member not found');
  }

  if (targetMember.role === 'owner') {
    if (actorMember.role !== 'owner') {
      throw new ForbiddenError('Only workspace owners can remove an owner');
    }
    const activeOwners = await WorkspaceMember.countDocuments({
      workspaceId: workspace._id,
      role: 'owner',
      status: 'active',
    });
    if (activeOwners <= 1) {
      throw new BadRequestError('Cannot remove the sole active owner of the workspace', null, 'SOLE_OWNER_REQUIRED');
    }
  }

  await WorkspaceMember.deleteOne({ _id: targetMember._id });

  // Cascade cleanup of TeamMembers in this workspace and refresh affected team counts
  const removedTeamLinks = await TeamMember.find({
    workspaceId: workspace._id,
    userId: targetUserId,
  })
    .select('teamId')
    .lean();

  if (removedTeamLinks.length > 0) {
    await TeamMember.deleteMany({ workspaceId: workspace._id, userId: targetUserId });
    const affectedTeamIds = removedTeamLinks.map((t) => t.teamId);
    await Promise.all(
      affectedTeamIds.map(async (tid) => {
        const count = await TeamMember.countDocuments({ workspaceId: workspace._id, teamId: tid });
        await Team.updateOne({ _id: tid, workspaceId: workspace._id }, { memberCount: count });
      })
    );
  }

  await User.updateOne(
    { _id: targetUserId, lastActiveWorkspaceId: workspace._id },
    { lastActiveWorkspaceId: null }
  );

  await recordAuditLog({
    workspaceId: workspace._id,
    actorId: actorMember.userId,
    category: 'rbac',
    action: 'workspace_member.removed',
    outcome: 'success',
    targetType: 'user',
    targetId: targetUserId,
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });
}

export async function createInvitation(workspace, inviterUser, payload, meta = {}) {
  const email = payload.email.trim().toLowerCase();

  const existingUser = await User.findOne({ email }).select('_id').lean();
  if (existingUser) {
    const existingMember = await WorkspaceMember.findOne({
      workspaceId: workspace._id,
      userId: existingUser._id,
    }).lean();
    if (existingMember) {
      throw new ConflictError('This user is already a member of the workspace', 'ALREADY_MEMBER');
    }
  }

  const validTeamIds = [];
  if (Array.isArray(payload.teamIds) && payload.teamIds.length > 0) {
    const teams = await Team.find({
      _id: { $in: payload.teamIds },
      workspaceId: workspace._id,
      isArchived: false,
    })
      .select('_id')
      .lean();
    if (teams.length !== payload.teamIds.length) {
      throw new BadRequestError('One or more selected teams do not belong to this workspace');
    }
    validTeamIds.push(...teams.map((t) => t._id));
  }

  // Revoke previous pending invite for same email in this workspace
  await WorkspaceInvitation.updateMany(
    { workspaceId: workspace._id, email, status: 'pending' },
    { status: 'revoked' }
  );

  const rawToken = generateRandomToken(32);
  const invitation = await WorkspaceInvitation.create({
    workspaceId: workspace._id,
    email,
    role: payload.role || 'member',
    teamIds: validTeamIds,
    tokenHash: sha256Hash(rawToken),
    invitedBy: inviterUser._id,
    status: 'pending',
    expiresAt: new Date(Date.now() + INVITE_TTL_MS),
  });

  await sendWorkspaceInvitationEmail({
    to: email,
    workspaceName: workspace.name,
    inviterName: inviterUser.name,
    role: invitation.role,
    token: rawToken,
  });

  if (existingUser) {
    await createNotification({
      workspaceId: workspace._id,
      recipientId: existingUser._id,
      actorId: inviterUser._id,
      type: 'team_invite',
      title: `Invitation to ${workspace.name}`,
      message: `${inviterUser.name} invited you to join ${workspace.name} as ${invitation.role}.`,
      entityType: 'workspace',
      entityId: workspace._id,
    });
  }

  await recordAuditLog({
    workspaceId: workspace._id,
    actorId: inviterUser._id,
    category: 'workspace',
    action: 'workspace.invitation_created',
    outcome: 'success',
    targetType: 'invitation',
    targetId: invitation._id,
    details: { invitedEmail: email, role: invitation.role },
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });

  return {
    id: invitation._id.toString(),
    email: invitation.email,
    role: invitation.role,
    status: invitation.status,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
  };
}

export async function listInvitations(workspaceId) {
  const invitations = await WorkspaceInvitation.find({
    workspaceId,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  })
    .populate('invitedBy', 'name email')
    .sort({ createdAt: -1 })
    .lean();

  return invitations.map((inv) => ({
    id: inv._id.toString(),
    email: inv.email,
    role: inv.role,
    status: inv.status,
    expiresAt: inv.expiresAt,
    createdAt: inv.createdAt,
    invitedBy: inv.invitedBy
      ? { id: inv.invitedBy._id.toString(), name: inv.invitedBy.name, email: inv.invitedBy.email }
      : null,
  }));
}

export async function revokeInvitation(workspaceId, invitationId, actorUserId, meta = {}) {
  const invitation = await WorkspaceInvitation.findOne({
    _id: invitationId,
    workspaceId,
    status: 'pending',
  });

  if (!invitation) {
    throw new NotFoundError('Pending invitation not found');
  }

  invitation.status = 'revoked';
  await invitation.save();

  await recordAuditLog({
    workspaceId,
    actorId: actorUserId,
    category: 'workspace',
    action: 'workspace.invitation_revoked',
    outcome: 'success',
    targetType: 'invitation',
    targetId: invitation._id,
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });
}

export async function acceptInvitation(token, user, meta = {}) {
  const tokenHash = sha256Hash(token);
  const invitation = await WorkspaceInvitation.findOne({
    tokenHash,
    status: 'pending',
  }).select('+tokenHash');

  if (!invitation) {
    throw new BadRequestError('Invitation link is invalid or already used', null, 'INVALID_INVITATION');
  }

  if (invitation.expiresAt <= new Date()) {
    invitation.status = 'expired';
    await invitation.save();
    throw new BadRequestError('Invitation link has expired', null, 'INVITATION_EXPIRED');
  }

  if (invitation.email !== user.email.toLowerCase()) {
    throw new ForbiddenError(
      `This invitation was issued to ${invitation.email}. Sign in with that account to accept.`,
      'INVITE_EMAIL_MISMATCH'
    );
  }

  const workspace = await Workspace.findOne({ _id: invitation.workspaceId, isArchived: false }).lean();
  if (!workspace) {
    throw new NotFoundError('Target workspace no longer exists');
  }

  const existingMember = await WorkspaceMember.findOne({
    workspaceId: workspace._id,
    userId: user._id,
  });

  if (!existingMember) {
    await WorkspaceMember.create({
      workspaceId: workspace._id,
      userId: user._id,
      role: invitation.role,
      status: 'active',
      invitedBy: invitation.invitedBy,
    });
  }

  if (invitation.teamIds?.length > 0) {
    for (const tid of invitation.teamIds) {
      await TeamMember.updateOne(
        { workspaceId: workspace._id, teamId: tid, userId: user._id },
        {
          $setOnInsert: {
            workspaceId: workspace._id,
            teamId: tid,
            userId: user._id,
            role: 'team_member',
            addedBy: invitation.invitedBy,
          },
        },
        { upsert: true }
      );
      const count = await TeamMember.countDocuments({ workspaceId: workspace._id, teamId: tid });
      await Team.updateOne({ _id: tid, workspaceId: workspace._id }, { memberCount: count });
    }
  }

  invitation.status = 'accepted';
  invitation.acceptedAt = new Date();
  await invitation.save();

  await User.updateOne({ _id: user._id }, { lastActiveWorkspaceId: workspace._id });

  await Promise.all([
    recordAuditLog({
      workspaceId: workspace._id,
      actorId: user._id,
      category: 'workspace',
      action: 'workspace.invitation_accepted',
      outcome: 'success',
      targetType: 'invitation',
      targetId: invitation._id,
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
    recordActivity({
      workspaceId: workspace._id,
      actorId: user._id,
      entityType: 'workspace',
      entityId: workspace._id,
      action: 'member.joined',
      summary: `${user.name} joined workspace "${workspace.name}"`,
    }),
  ]);

  return {
    workspaceId: workspace._id.toString(),
    workspaceName: workspace.name,
    role: existingMember ? existingMember.role : invitation.role,
  };
}
