import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Team } from '../models/Team.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { Notification } from '../models/Notification.js';
import { AIInsight } from '../models/AIInsight.js';
import { AIRecommendation } from '../models/AIRecommendation.js';
import { listActivityLogs } from './activityService.js';

/**
 * Builds the MongoDB visibility filter for Projects strictly enforcing
 * workspace, team, private, and guest authorization rules.
 */
export function buildProjectVisibilityFilter({ workspaceId, userId, workspaceRole, userTeamIds }) {
  const base = { workspaceId, status: { $ne: 'archived' } };

  if (workspaceRole === 'owner' || workspaceRole === 'admin') {
    return base;
  }

  if (workspaceRole === 'guest') {
    return {
      ...base,
      $or: [
        { explicitMembers: userId },
        ...(userTeamIds?.length > 0 ? [{ visibility: 'team', assignedTeams: { $in: userTeamIds } }] : []),
      ],
    };
  }

  return {
    ...base,
    $or: [
      { visibility: 'workspace' },
      { ownerId: userId },
      { explicitMembers: userId },
      ...(userTeamIds?.length > 0 ? [{ visibility: 'team', assignedTeams: { $in: userTeamIds } }] : []),
    ],
  };
}

/**
 * Aggregates live workspace dashboard metrics strictly from persisted database records.
 */
export async function getWorkspaceDashboard({ workspace, user, workspaceRole, userTeamIds }) {
  const workspaceId = workspace._id;
  const now = new Date();
  const fourteenDaysOut = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

  const projectFilter = buildProjectVisibilityFilter({
    workspaceId,
    userId: user._id,
    workspaceRole,
    userTeamIds,
  });

  const accessibleProjects = await Project.find(projectFilter)
    .sort({ lastActivityAt: -1 })
    .select('name key status priority visibility dueDate progressStats assignedTeams lastActivityAt')
    .lean();

  const accessibleProjectIds = accessibleProjects.map((p) => p._id);
  const projectMap = new Map(accessibleProjects.map((p) => [p._id.toString(), p]));

  const [
    teamsCount,
    membersCount,
    myTasks,
    upcomingTasks,
    overdueTasksCount,
    blockedTasksCount,
    unreadNotificationsCount,
    recentNotifications,
    activityData,
    aiInsights,
    pendingRecommendationsCount,
  ] = await Promise.all([
    workspaceRole === 'guest'
      ? Promise.resolve(userTeamIds?.length || 0)
      : Team.countDocuments({ workspaceId, isArchived: false }),
    WorkspaceMember.countDocuments({ workspaceId, status: 'active' }),
    accessibleProjectIds.length > 0
      ? Task.find({
          workspaceId,
          projectId: { $in: accessibleProjectIds },
          assignees: user._id,
          status: { $ne: 'done' },
        })
          .sort({ dueDate: 1, updatedAt: -1 })
          .limit(8)
          .lean()
      : Promise.resolve([]),
    accessibleProjectIds.length > 0
      ? Task.find({
          workspaceId,
          projectId: { $in: accessibleProjectIds },
          status: { $ne: 'done' },
          dueDate: { $ne: null, $lte: fourteenDaysOut },
        })
          .sort({ dueDate: 1 })
          .limit(8)
          .lean()
      : Promise.resolve([]),
    accessibleProjectIds.length > 0
      ? Task.countDocuments({
          workspaceId,
          projectId: { $in: accessibleProjectIds },
          status: { $ne: 'done' },
          dueDate: { $ne: null, $lt: now },
        })
      : Promise.resolve(0),
    accessibleProjectIds.length > 0
      ? Task.countDocuments({
          workspaceId,
          projectId: { $in: accessibleProjectIds },
          status: 'blocked',
        })
      : Promise.resolve(0),
    Notification.countDocuments({ workspaceId, recipientId: user._id, isRead: false }),
    Notification.find({ workspaceId, recipientId: user._id })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    listActivityLogs({ workspaceId, limit: 12, skip: 0 }),
    AIInsight.find({
      workspaceId,
      $or: [
        { scopeType: 'workspace' },
        { scopeType: 'project', scopeId: { $in: accessibleProjectIds } },
        { requestedBy: user._id },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    AIRecommendation.countDocuments({ workspaceId, status: 'pending' }),
  ]);

  const statusBreakdown = {
    planning: 0,
    active: 0,
    at_risk: 0,
    on_hold: 0,
    completed: 0,
  };
  for (const proj of accessibleProjects) {
    if (Object.hasOwn(statusBreakdown, proj.status)) {
      statusBreakdown[proj.status] += 1;
    }
  }

  // Filter activity stream so guests only see activity from authorized projects/teams
  const visibleActivity =
    workspaceRole === 'guest'
      ? activityData.items.filter(
          (item) =>
            (item.projectId && projectMap.has(item.projectId)) ||
            (item.teamId && userTeamIds?.some((tid) => tid.toString() === item.teamId))
        )
      : activityData.items;

  return {
    overview: {
      workspaceName: workspace.name,
      workspaceRole,
      teamsCount,
      membersCount,
      projectsCount: accessibleProjects.length,
      myOpenTasksCount: myTasks.length,
      overdueTasksCount,
      blockedTasksCount,
      unreadNotificationsCount,
      pendingRecommendationsCount,
    },
    recentProjects: accessibleProjects.slice(0, 6).map((p) => ({
      id: p._id.toString(),
      name: p.name,
      key: p.key,
      status: p.status,
      priority: p.priority,
      dueDate: p.dueDate,
      progressPercent: p.progressStats?.progressPercent || 0,
      totalTasks: p.progressStats?.totalTasks || 0,
      completedTasks: p.progressStats?.completedTasks || 0,
      lastActivityAt: p.lastActivityAt,
    })),
    myTasks: myTasks.map((t) => {
      const proj = projectMap.get(t.projectId.toString());
      return {
        id: t._id.toString(),
        taskKey: t.taskKey,
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate,
        projectId: t.projectId.toString(),
        projectName: proj?.name || '',
        isOverdue: Boolean(t.dueDate && new Date(t.dueDate) < now),
      };
    }),
    upcomingDeadlines: upcomingTasks.map((t) => {
      const proj = projectMap.get(t.projectId.toString());
      return {
        id: t._id.toString(),
        taskKey: t.taskKey,
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate,
        projectId: t.projectId.toString(),
        projectName: proj?.name || '',
        isOverdue: Boolean(t.dueDate && new Date(t.dueDate) < now),
      };
    }),
    recentActivity: visibleActivity,
    notifications: {
      unreadCount: unreadNotificationsCount,
      recent: recentNotifications.map((n) => ({
        id: n._id.toString(),
        type: n.type,
        title: n.title,
        message: n.message,
        entityType: n.entityType,
        entityId: n.entityId.toString(),
        isRead: n.isRead,
        createdAt: n.createdAt,
      })),
    },
    projectHealthSummary: {
      totalProjects: accessibleProjects.length,
      statusBreakdown,
      overdueTasksCount,
      blockedTasksCount,
    },
    aiInsights: aiInsights.map((insight) => ({
      id: insight._id.toString(),
      insightType: insight.insightType,
      scopeType: insight.scopeType,
      scopeId: insight.scopeId.toString(),
      healthStatus: insight.healthStatus,
      summary: insight.summary,
      isFallback: Boolean(insight.providerMeta?.isFallback),
      createdAt: insight.createdAt,
    })),
  };
}
