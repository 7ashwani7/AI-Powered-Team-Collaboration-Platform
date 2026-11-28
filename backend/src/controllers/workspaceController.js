import { sendSuccess } from '../utils/apiResponse.js';
import * as workspaceService from '../services/workspaceService.js';

function getMeta(req) {
  return {
    ipAddress: req.ip || '',
    requestId: req.requestId || '',
  };
}

export async function listWorkspaces(req, res, next) {
  try {
    const workspaces = await workspaceService.listUserWorkspaces(req.user._id);
    return sendSuccess(res, { workspaces });
  } catch (error) {
    return next(error);
  }
}

export async function createWorkspace(req, res, next) {
  try {
    const workspace = await workspaceService.createWorkspace(req.user, req.body, getMeta(req));
    return sendSuccess(res, { workspace }, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function switchWorkspace(req, res, next) {
  try {
    const result = await workspaceService.switchActiveWorkspace(
      req.user._id,
      req.params.workspaceId
    );
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function getCurrentWorkspace(req, res, next) {
  try {
    const workspace = await workspaceService.getWorkspaceDetails(
      req.workspace,
      req.workspaceRole,
      req.teamRolesMap
    );
    return sendSuccess(res, { workspace });
  } catch (error) {
    return next(error);
  }
}

export async function updateCurrentWorkspace(req, res, next) {
  try {
    const workspace = await workspaceService.updateWorkspaceSettings(
      req.workspace,
      req.user,
      req.body,
      getMeta(req)
    );
    return sendSuccess(res, { workspace });
  } catch (error) {
    return next(error);
  }
}

export async function listMembers(req, res, next) {
  try {
    const result = await workspaceService.listWorkspaceMembers(req.workspaceId, req.query);
    return sendSuccess(res, { members: result.members }, { meta: result.meta });
  } catch (error) {
    return next(error);
  }
}

export async function updateMember(req, res, next) {
  try {
    const member = await workspaceService.updateWorkspaceMember(
      req.workspace,
      req.workspaceMember,
      req.params.userId,
      req.body,
      getMeta(req)
    );
    return sendSuccess(res, { member });
  } catch (error) {
    return next(error);
  }
}

export async function removeMember(req, res, next) {
  try {
    await workspaceService.removeWorkspaceMember(
      req.workspace,
      req.workspaceMember,
      req.params.userId,
      getMeta(req)
    );
    return sendSuccess(res, { message: 'Member removed from workspace' });
  } catch (error) {
    return next(error);
  }
}

export async function inviteMember(req, res, next) {
  try {
    const invitation = await workspaceService.createInvitation(
      req.workspace,
      req.user,
      req.body,
      getMeta(req)
    );
    return sendSuccess(res, { invitation }, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function getInvitations(req, res, next) {
  try {
    const invitations = await workspaceService.listInvitations(req.workspaceId);
    return sendSuccess(res, { invitations });
  } catch (error) {
    return next(error);
  }
}

export async function revokeInvite(req, res, next) {
  try {
    await workspaceService.revokeInvitation(
      req.workspaceId,
      req.params.invitationId,
      req.user._id,
      getMeta(req)
    );
    return sendSuccess(res, { message: 'Invitation revoked' });
  } catch (error) {
    return next(error);
  }
}

export async function acceptInvite(req, res, next) {
  try {
    const result = await workspaceService.acceptInvitation(
      req.body.token,
      req.user,
      getMeta(req)
    );
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}
