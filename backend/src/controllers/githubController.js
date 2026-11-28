import { sendSuccess } from '../utils/apiResponse.js';
import * as githubService from '../integrations/github/githubService.js';

function getMeta(req) {
  return { ipAddress: req.ip || '', requestId: req.requestId || '' };
}

function getAccessCtx(req) {
  return {
    workspaceId: req.workspaceId,
    workspace: req.workspace,
    user: req.user,
    workspaceRole: req.workspaceRole,
    userTeamIds: req.userTeamIds,
    teamRolesMap: req.teamRolesMap,
  };
}

export async function getStatus(req, res, next) {
  try {
    const status = await githubService.getGitHubStatus(req.workspaceId);
    return sendSuccess(res, status);
  } catch (error) {
    return next(error);
  }
}

export async function connect(req, res, next) {
  try {
    const result = await githubService.initiateGitHubOAuth({
      workspace: req.workspace,
      user: req.user,
      workspaceRole: req.workspaceRole,
    });
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function callback(req, res, next) {
  try {
    const result = await githubService.completeGitHubOAuthCallback({
      code: req.query.code,
      state: req.query.state,
      meta: getMeta(req),
    });
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function disconnect(req, res, next) {
  try {
    await githubService.disconnectGitHub(
      req.workspaceId,
      req.user,
      req.workspaceRole,
      getMeta(req)
    );
    return sendSuccess(res, { message: 'GitHub disconnected' });
  } catch (error) {
    return next(error);
  }
}

export async function listRepositories(req, res, next) {
  try {
    const repositories = await githubService.listGitHubRepositories(req.workspaceId);
    return sendSuccess(res, { repositories });
  } catch (error) {
    return next(error);
  }
}

export async function linkRepository(req, res, next) {
  try {
    const status = await githubService.linkRepositoryToProject({
      ...getAccessCtx(req),
      payload: req.body,
      meta: getMeta(req),
    });
    return sendSuccess(res, status);
  } catch (error) {
    return next(error);
  }
}

export async function unlinkRepository(req, res, next) {
  try {
    await githubService.unlinkRepository({
      workspace: req.workspace,
      user: req.user,
      workspaceRole: req.workspaceRole,
      fullName: req.body.fullName,
    });
    return sendSuccess(res, { message: 'Repository unlinked' });
  } catch (error) {
    return next(error);
  }
}

export async function syncRepository(req, res, next) {
  try {
    const result = await githubService.syncRepositoryActivity({
      workspaceId: req.workspaceId,
      user: req.user,
      fullName: req.body.fullName,
    });
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function listActivities(req, res, next) {
  try {
    const result = await githubService.listCodeActivities({
      ...getAccessCtx(req),
      query: req.query,
    });
    return sendSuccess(res, { activities: result.activities }, { meta: result.meta });
  } catch (error) {
    return next(error);
  }
}

export async function linkActivityToTask(req, res, next) {
  try {
    await githubService.linkCodeActivityToTask({
      ...getAccessCtx(req),
      activityId: req.params.activityId,
      taskId: req.body.taskId,
    });
    return sendSuccess(res, { message: 'Code activity linked to task' });
  } catch (error) {
    return next(error);
  }
}

export async function receiveWebhook(req, res, next) {
  try {
    const rawBodyBuffer = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(JSON.stringify(req.body || {}), 'utf8');

    const result = await githubService.processGitHubWebhook({
      rawBodyBuffer,
      signatureHeader: req.get('x-hub-signature-256'),
      eventHeader: req.get('x-github-event'),
      deliveryId: req.get('x-github-delivery'),
      meta: getMeta(req),
    });
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}
