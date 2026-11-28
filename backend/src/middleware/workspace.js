import mongoose from 'mongoose';
import { Workspace } from '../models/Workspace.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { TeamMember } from '../models/TeamMember.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/AppError.js';

/**
 * Resolves and verifies active workspace context from `X-Workspace-Id` header or route param.
 * Prevents cross-tenant access by strictly validating active WorkspaceMember record.
 */
export async function requireWorkspaceContext(req, _res, next) {
  try {
    const rawWorkspaceId = req.get('x-workspace-id') || req.params?.workspaceId || '';
    if (!rawWorkspaceId || !mongoose.isValidObjectId(rawWorkspaceId)) {
      return next(new BadRequestError('Valid X-Workspace-Id header is required', null, 'MISSING_WORKSPACE_ID'));
    }

    const workspace = await Workspace.findOne({ _id: rawWorkspaceId, isArchived: false }).lean();
    if (!workspace) {
      return next(new NotFoundError('Workspace not found or archived'));
    }

    const membership = await WorkspaceMember.findOne({
      workspaceId: workspace._id,
      userId: req.user._id,
      status: 'active',
    }).lean();

    if (!membership) {
      return next(
        new ForbiddenError('You are not an active member of this workspace', 'WORKSPACE_ACCESS_DENIED')
      );
    }

    const teamMemberships = await TeamMember.find({
      workspaceId: workspace._id,
      userId: req.user._id,
    }).lean();

    const teamRolesMap = {};
    for (const tm of teamMemberships) {
      teamRolesMap[tm.teamId.toString()] = tm.role;
    }

    req.workspace = workspace;
    req.workspaceId = workspace._id;
    req.workspaceMember = membership;
    req.workspaceRole = membership.role;
    req.userTeamIds = teamMemberships.map((tm) => tm.teamId);
    req.teamRolesMap = teamRolesMap;

    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireNonGuestMember(req, _res, next) {
  if (req.workspaceRole === 'guest') {
    return next(
      new ForbiddenError('Guest members cannot access workspace-wide directories', 'GUEST_RESTRICTED')
    );
  }
  return next();
}
