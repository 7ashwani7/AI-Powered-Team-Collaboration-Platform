import { sendSuccess } from '../utils/apiResponse.js';
import * as notificationService from '../services/notificationService.js';

export async function listNotifications(req, res, next) {
  try {
    const result = await notificationService.listNotifications({
      workspaceId: req.workspaceId,
      userId: req.user._id,
      query: req.query,
    });
    return sendSuccess(
      res,
      { notifications: result.notifications, unreadCount: result.unreadCount },
      { meta: result.meta }
    );
  } catch (error) {
    return next(error);
  }
}

export async function markRead(req, res, next) {
  try {
    const notification = await notificationService.markNotificationRead({
      workspaceId: req.workspaceId,
      userId: req.user._id,
      notificationId: req.params.notificationId,
    });
    return sendSuccess(res, { notification });
  } catch (error) {
    return next(error);
  }
}

export async function markAllRead(req, res, next) {
  try {
    const result = await notificationService.markAllNotificationsRead({
      workspaceId: req.workspaceId,
      userId: req.user._id,
    });
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function getPreferences(req, res) {
  return sendSuccess(res, {
    preferences: req.user.preferences?.notifications || {},
  });
}

export async function updatePreferences(req, res, next) {
  try {
    const preferences = await notificationService.updateNotificationPreferences(
      req.user._id,
      req.body
    );
    return sendSuccess(res, { preferences });
  } catch (error) {
    return next(error);
  }
}

export async function checkReminders(req, res, next) {
  try {
    const result = await notificationService.dispatchWorkspaceReminders(req.workspaceId);
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}
