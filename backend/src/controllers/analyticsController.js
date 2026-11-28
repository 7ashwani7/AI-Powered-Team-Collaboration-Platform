import { sendSuccess } from '../utils/apiResponse.js';
import * as analyticsService from '../services/analyticsService.js';

export async function getAnalytics(req, res, next) {
  try {
    const analytics = await analyticsService.getWorkspaceAnalytics({
      workspaceId: req.workspaceId,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      teamRolesMap: req.teamRolesMap,
      filters: {
        days: req.query.days,
        projectId: req.query.projectId,
        teamId: req.query.teamId,
      },
    });
    return sendSuccess(res, { analytics });
  } catch (error) {
    return next(error);
  }
}

export async function exportAnalytics(req, res, next) {
  try {
    const analytics = await analyticsService.getWorkspaceAnalytics({
      workspaceId: req.workspaceId,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
      teamRolesMap: req.teamRolesMap,
      filters: {
        days: req.query.days,
        projectId: req.query.projectId,
        teamId: req.query.teamId,
      },
    });

    const format = req.query.format === 'csv' ? 'csv' : 'json';
    if (format === 'csv') {
      const csv = analyticsService.formatAnalyticsCsv(analytics);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="workspace-analytics-${new Date().toISOString().slice(0, 10)}.csv"`
      );
      return res.status(200).send(csv);
    }

    res.setHeader(
      'Content-Disposition',
      `attachment; filename="workspace-analytics-${new Date().toISOString().slice(0, 10)}.json"`
    );
    return res.status(200).json(analytics);
  } catch (error) {
    return next(error);
  }
}
