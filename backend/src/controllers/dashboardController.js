import { sendSuccess } from '../utils/apiResponse.js';
import * as dashboardService from '../services/dashboardService.js';

export async function getDashboard(req, res, next) {
  try {
    const dashboard = await dashboardService.getWorkspaceDashboard({
      workspace: req.workspace,
      user: req.user,
      workspaceRole: req.workspaceRole,
      userTeamIds: req.userTeamIds,
    });
    return sendSuccess(res, dashboard);
  } catch (error) {
    return next(error);
  }
}
