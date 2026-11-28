import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { Task } from '../models/Task.js';
import { Meeting } from '../models/Meeting.js';
import { NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { emitToUser } from '../sockets/socketServer.js';

const TYPE_TO_PREF_KEY = {
  task_assigned: 'taskAssigned',
  task_updated: 'taskAssigned',
  comment_mention: 'mentions',
  deadline_reminder: 'deadlines',
  meeting_invite: 'meetings',
  meeting_reminder: 'meetings',
  ai_recommendation: 'aiRecommendations',
};

function serializeNotification(n) {
  return {
    id: n._id.toString(),
    type: n.type,
    title: n.title,
    message: n.message,
    entityType: n.entityType,
    entityId: n.entityId.toString(),
    actorId: n.actorId ? n.actorId.toString() : null,
    isRead: n.isRead,
    readAt: n.readAt,
    createdAt: n.createdAt,
  };
}

/**
 * Respects user notification preferences before persisting and emitting real-time Socket.IO notification.
 */
export async function createNotification({
  workspaceId,
  recipientId,
  actorId = null,
  type,
  title,
  message,
  entityType,
  entityId,
}) {
  if (!recipientId) return null;
  if (actorId && String(recipientId) === String(actorId)) {
    return null;
  }

  const recipient = await User.findById(recipientId).select('preferences.notifications accountStatus').lean();
  if (!recipient || recipient.accountStatus !== 'active') return null;

  const prefs = recipient.preferences?.notifications || {};
  if (prefs.inApp === false) return null;

  const prefKey = TYPE_TO_PREF_KEY[type];
  if (prefKey && prefs[prefKey] === false) {
    return null;
  }

  const notification = await Notification.create({
    workspaceId,
    recipientId,
    actorId,
    type,
    title: String(title).slice(0, 200),
    message: String(message).slice(0, 500),
    entityType,
    entityId,
  });

  const serialized = serializeNotification(notification.toObject());
  emitToUser(String(recipientId), 'notification:new', serialized);
  return serialized;
}

export async function listNotifications({ workspaceId, userId, query = {} }) {
  const { page, limit, skip } = parsePagination(query, { defaultSortBy: 'createdAt' });

  const filter = { workspaceId, recipientId: userId };
  if (query.unreadOnly === 'true') {
    filter.isRead = false;
  }

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ workspaceId, recipientId: userId, isRead: false }),
  ]);

  return {
    notifications: items.map(serializeNotification),
    unreadCount,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function markNotificationRead({ workspaceId, userId, notificationId }) {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, workspaceId, recipientId: userId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  ).lean();

  if (!notification) {
    throw new NotFoundError('Notification not found');
  }

  return serializeNotification(notification);
}

export async function markAllNotificationsRead({ workspaceId, userId }) {
  const result = await Notification.updateMany(
    { workspaceId, recipientId: userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return { markedCount: result.modifiedCount };
}

export async function updateNotificationPreferences(userId, prefsPayload) {
  const setUpdate = {};
  for (const key of [
    'inApp',
    'email',
    'taskAssigned',
    'mentions',
    'deadlines',
    'meetings',
    'aiRecommendations',
  ]) {
    if (prefsPayload[key] !== undefined) {
      setUpdate[`preferences.notifications.${key}`] = prefsPayload[key];
    }
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: setUpdate },
    { new: true }
  ).lean();

  return user?.preferences?.notifications || {};
}

/**
 * Generates real deadline reminders (tasks due within 24h) and meeting reminders (meetings within 60m).
 */
export async function dispatchWorkspaceReminders(workspaceId) {
  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const in60Minutes = new Date(now.getTime() + 60 * 60 * 1000);

  let createdCount = 0;

  // 1. Deadline reminders for tasks due in the next 24h (deduplicated within last 24h)
  const upcomingTasks = await Task.find({
    workspaceId,
    status: { $ne: 'done' },
    dueDate: { $gte: now, $lte: in24Hours },
    'assignees.0': { $exists: true },
  }).lean();

  for (const task of upcomingTasks) {
    for (const assigneeId of task.assignees) {
      const existing = await Notification.findOne({
        workspaceId,
        recipientId: assigneeId,
        type: 'deadline_reminder',
        entityId: task._id,
        createdAt: { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
      }).lean();

      if (!existing) {
        const res = await createNotification({
          workspaceId,
          recipientId: assigneeId,
          type: 'deadline_reminder',
          title: `Upcoming deadline: ${task.taskKey}`,
          message: `Task "${task.title}" is due on ${new Date(task.dueDate).toLocaleString()}`,
          entityType: 'task',
          entityId: task._id,
        });
        if (res) createdCount += 1;
      }
    }
  }

  // 2. Meeting reminders for scheduled meetings starting within 60 minutes
  const upcomingMeetings = await Meeting.find({
    workspaceId,
    status: 'scheduled',
    reminderSentAt: null,
    scheduledAt: { $gte: now, $lte: in60Minutes },
  });

  for (const meeting of upcomingMeetings) {
    for (const participant of meeting.participants || []) {
      if (participant.rsvpStatus === 'declined') continue;
      const res = await createNotification({
        workspaceId,
        recipientId: participant.userId,
        type: 'meeting_reminder',
        title: `Meeting starting soon: ${meeting.title}`,
        message: `Scheduled at ${new Date(meeting.scheduledAt).toLocaleTimeString()}`,
        entityType: 'meeting',
        entityId: meeting._id,
      });
      if (res) createdCount += 1;
    }
    meeting.reminderSentAt = new Date();
    await meeting.save();
  }

  return { createdCount };
}
