import { sendSuccess } from '../utils/apiResponse.js';
import { getPublicAIStatus } from '../ai/aiConfig.js';
import { getWorkspaceDailyTokenUsage } from '../ai/tokenBudgetService.js';
import * as aiIntelligenceService from '../ai/aiIntelligenceService.js';
import * as recommendationWorkflowService from '../ai/recommendationWorkflowService.js';

export async function getStatus(req, res, next) {
  try {
    const usage = await getWorkspaceDailyTokenUsage(req.workspaceId);
    return sendSuccess(res, {
      ...getPublicAIStatus(),
      usage,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listInsights(req, res, next) {
  try {
    const result = await aiIntelligenceService.listInsights({
      workspaceId: req.workspaceId,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      query: req.query,
    });
    return sendSuccess(res, { insights: result.insights }, { meta: result.meta });
  } catch (error) {
    return next(error);
  }
}

export async function listRecommendations(req, res, next) {
  try {
    const result = await recommendationWorkflowService.listRecommendations({
      workspaceId: req.workspaceId,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      query: req.query,
    });
    return sendSuccess(
      res,
      { recommendations: result.recommendations },
      { meta: result.meta }
    );
  } catch (error) {
    return next(error);
  }
}

export async function askAssistant(req, res, next) {
  try {
    const result = await aiIntelligenceService.askWorkspaceAssistant({
      workspace: req.workspace,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      teamRolesMap: req.teamRolesMap,
      question: req.body.question,
      projectId: req.body.projectId || null,
    });
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function analyzeProjectHealth(req, res, next) {
  try {
    const result = await aiIntelligenceService.analyzeProjectHealth({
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

export async function detectBlockers(req, res, next) {
  try {
    const result = await aiIntelligenceService.detectBlockers({
      workspaceId: req.workspaceId,
      projectId: req.body?.projectId || null,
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

export async function detectRisks(req, res, next) {
  try {
    const result = await aiIntelligenceService.detectRisks({
      workspaceId: req.workspaceId,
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

export async function analyzeMeeting(req, res, next) {
  try {
    const result = await aiIntelligenceService.analyzeMeetingIntelligence({
      workspaceId: req.workspaceId,
      meetingId: req.params.meetingId,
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

export async function analyzeDocument(req, res, next) {
  try {
    const result = await aiIntelligenceService.analyzeDocumentIntelligence({
      workspaceId: req.workspaceId,
      documentId: req.params.documentId,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      teamRolesMap: req.teamRolesMap,
      mode: req.body?.mode || 'summarize',
      question: req.body?.question || '',
    });
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function reviewRecommendation(req, res, next) {
  try {
    const result = await recommendationWorkflowService.reviewRecommendation({
      workspaceId: req.workspaceId,
      recommendationId: req.params.recommendationId,
      decision: req.body.decision,
      confirm: Boolean(req.body.confirm),
      projectIdOverride: req.body.projectId || null,
      reviewComment: req.body.reviewComment || '',
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      teamRolesMap: req.teamRolesMap,
      meta: { ipAddress: req.ip, requestId: req.requestId },
    });
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}
