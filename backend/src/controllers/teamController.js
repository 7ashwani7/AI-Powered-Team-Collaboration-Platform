import { sendSuccess } from '../utils/apiResponse.js';
import * as teamService from '../services/teamService.js';

function getMeta(req) {
  return {
    ipAddress: req.ip || '',
    requestId: req.requestId || '',
  };
}

export async function listTeams(req, res, next) {
  try {
    const result = await teamService.listTeams(
      req.workspaceId,
      req.workspaceRole,
      req.userTeamIds,
      req.query
    );
    return sendSuccess(
      res,
      { teams: result.teams, departments: result.departments },
      { meta: result.meta }
    );
  } catch (error) {
    return next(error);
  }
}

export async function createTeam(req, res, next) {
  try {
    const team = await teamService.createTeam(
      req.workspace,
      req.workspaceMember,
      req.body,
      getMeta(req)
    );
    return sendSuccess(res, { team }, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function getTeamOverview(req, res, next) {
  try {
    const overview = await teamService.getTeamOverview(
      req.workspaceId,
      req.params.teamId,
      req.workspaceRole,
      req.teamRolesMap
    );
    return sendSuccess(res, overview);
  } catch (error) {
    return next(error);
  }
}

export async function updateTeam(req, res, next) {
  try {
    const team = await teamService.updateTeam(
      req.workspaceId,
      req.params.teamId,
      req.workspaceMember,
      req.teamRolesMap,
      req.body,
      getMeta(req)
    );
    return sendSuccess(res, { team });
  } catch (error) {
    return next(error);
  }
}

export async function addTeamMember(req, res, next) {
  try {
    const member = await teamService.addTeamMember(
      req.workspaceId,
      req.params.teamId,
      req.workspaceMember,
      req.teamRolesMap,
      req.body,
      getMeta(req)
    );
    return sendSuccess(res, { member }, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function updateTeamMemberRole(req, res, next) {
  try {
    const member = await teamService.updateTeamMemberRole(
      req.workspaceId,
      req.params.teamId,
      req.params.userId,
      req.workspaceMember,
      req.teamRolesMap,
      req.body,
      getMeta(req)
    );
    return sendSuccess(res, { member });
  } catch (error) {
    return next(error);
  }
}

export async function removeTeamMember(req, res, next) {
  try {
    await teamService.removeTeamMember(
      req.workspaceId,
      req.params.teamId,
      req.params.userId,
      req.workspaceMember,
      req.teamRolesMap,
      getMeta(req)
    );
    return sendSuccess(res, { message: 'Team member removed' });
  } catch (error) {
    return next(error);
  }
}
