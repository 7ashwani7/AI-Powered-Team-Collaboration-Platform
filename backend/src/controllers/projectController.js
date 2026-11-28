import { sendSuccess } from '../utils/apiResponse.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { listActivityLogs } from '../services/activityService.js';
import * as projectService from '../services/projectService.js';

function getMeta(req) {
  return { ipAddress: req.ip || '', requestId: req.requestId || '' };
}

export async function listProjects(req, res, next) {
  try {
    const result = await projectService.listProjects({
      workspaceId: req.workspaceId,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      query: req.query,
    });
    return sendSuccess(res, { projects: result.projects }, { meta: result.meta });
  } catch (error) {
    return next(error);
  }
}

export async function createProject(req, res, next) {
  try {
    const project = await projectService.createProject({
      workspaceId: req.workspaceId,
      user: req.user,
      workspaceRole: req.workspaceRole,
      payload: req.body,
      meta: getMeta(req),
    });
    return sendSuccess(res, { project }, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function getProject(req, res, next) {
  try {
    const result = await projectService.getProjectDetails({
      workspaceId: req.workspaceId,
      projectId: req.params.projectId,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      teamRolesMap: req.teamRolesMap,
    });
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function updateProject(req, res, next) {
  try {
    const project = await projectService.updateProject({
      workspaceId: req.workspaceId,
      projectId: req.params.projectId,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      teamRolesMap: req.teamRolesMap,
      payload: req.body,
      meta: getMeta(req),
    });
    return sendSuccess(res, { project });
  } catch (error) {
    return next(error);
  }
}

export async function assignTeams(req, res, next) {
  try {
    const project = await projectService.updateProject({
      workspaceId: req.workspaceId,
      projectId: req.params.projectId,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      teamRolesMap: req.teamRolesMap,
      payload: { assignedTeams: req.body.assignedTeams },
      meta: getMeta(req),
    });
    return sendSuccess(res, { project });
  } catch (error) {
    return next(error);
  }
}

export async function archiveProject(req, res, next) {
  try {
    const project = await projectService.archiveOrRestoreProject({
      workspaceId: req.workspaceId,
      projectId: req.params.projectId,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      teamRolesMap: req.teamRolesMap,
      archive: true,
      meta: getMeta(req),
    });
    return sendSuccess(res, { project });
  } catch (error) {
    return next(error);
  }
}

export async function restoreProject(req, res, next) {
  try {
    const project = await projectService.archiveOrRestoreProject({
      workspaceId: req.workspaceId,
      projectId: req.params.projectId,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      teamRolesMap: req.teamRolesMap,
      archive: false,
      meta: getMeta(req),
    });
    return sendSuccess(res, { project });
  } catch (error) {
    return next(error);
  }
}

export async function getProjectActivity(req, res, next) {
  try {
    await projectService.assertProjectAccess({
      workspaceId: req.workspaceId,
      projectId: req.params.projectId,
      userId: req.user._id,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      teamRolesMap: req.teamRolesMap,
    });
    const { page, limit, skip } = parsePagination(req.query);
    const activity = await listActivityLogs({
      workspaceId: req.workspaceId,
      projectId: req.params.projectId,
      limit,
      skip,
    });
    return sendSuccess(
      res,
      { activity: activity.items },
      { meta: buildPaginationMeta({ page, limit, total: activity.total }) }
    );
  } catch (error) {
    return next(error);
  }
}
