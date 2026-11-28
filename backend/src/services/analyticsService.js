import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Team } from '../models/Team.js';
import { TeamMember } from '../models/TeamMember.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { CodeActivity } from '../models/CodeActivity.js';
import { buildProjectVisibilityFilter } from './dashboardService.js';
import { assertProjectAccess } from './projectService.js';

function formatDayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

function buildDateBuckets(days) {
  const buckets = new Map();
  const today = new Date();
  const utcEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(utcEnd.getTime() - i * 24 * 60 * 60 * 1000);
    const key = formatDayKey(d);
    buckets.set(key, { date: key, createdTasks: 0, completedTasks: 0, workspaceEvents: 0, codeEvents: 0 });
  }
  return buckets;
}

/**
 * Computes workspace analytics strictly from real MongoDB records respecting
 * workspace/team/private/guest project ACL visibility rules.
 */
export async function getWorkspaceAnalytics({
  workspaceId,
  user,
  workspaceRole,
  userTeamIds = [],
  teamRolesMap = {},
  filters = {},
}) {
  const days = Math.min(Math.max(Number(filters.days) || 30, 7), 90);
  const projectFilterId =
    filters.projectId && mongoose.isValidObjectId(filters.projectId) ? filters.projectId : null;
  const teamFilterId =
    filters.teamId && mongoose.isValidObjectId(filters.teamId) ? filters.teamId : null;

  const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  let projects = [];
  if (projectFilterId) {
    const p = await assertProjectAccess({
      workspaceId,
      projectId: projectFilterId,
      userId: user._id,
      workspaceRole,
      userTeamIds,
      teamRolesMap,
    });
    const full = await Project.findById(p._id).populate('assignedTeams', 'name code').lean();
    if (full && full.status !== 'archived') {
      projects = [full];
    }
  } else {
    const visFilter = buildProjectVisibilityFilter({
      workspaceId,
      userId: user._id,
      workspaceRole,
      userTeamIds,
    });
    if (teamFilterId) {
      visFilter.assignedTeams = new mongoose.Types.ObjectId(teamFilterId);
    }
    projects = await Project.find(visFilter)
      .sort({ lastActivityAt: -1 })
      .populate('assignedTeams', 'name code')
      .lean();
  }

  const accessibleProjectIds = projects.map((p) => p._id);

  const [tasks, teams, teamMemberships, members, activityLogs, codeActivities] = await Promise.all([
    accessibleProjectIds.length > 0
      ? Task.find({
          workspaceId,
          projectId: { $in: accessibleProjectIds },
        })
          .select('projectId title taskKey status priority assignees dueDate completedAt createdAt')
          .lean()
      : Promise.resolve([]),
    workspaceRole === 'guest'
      ? Team.find({ _id: { $in: userTeamIds }, workspaceId, isArchived: false })
          .select('name code')
          .lean()
      : Team.find({ workspaceId, isArchived: false }).select('name code').limit(200).lean(),
    TeamMember.find({ workspaceId }).select('teamId userId').lean(),
    WorkspaceMember.find({ workspaceId, status: 'active' })
      .populate('userId', 'name email')
      .lean(),
    ActivityLog.find({
      workspaceId,
      createdAt: { $gte: sinceDate },
      ...(accessibleProjectIds.length > 0 ? { projectId: { $in: accessibleProjectIds } } : {}),
    })
      .select('createdAt')
      .lean(),
    accessibleProjectIds.length > 0
      ? CodeActivity.find({
          workspaceId,
          projectId: { $in: accessibleProjectIds },
          occurredAt: { $gte: sinceDate },
        })
          .select('occurredAt')
          .lean()
      : Promise.resolve([]),
  ]);

  const now = new Date();
  const statusCounts = { todo: 0, in_progress: 0, in_review: 0, blocked: 0, done: 0 };
  const priorityCounts = { low: 0, medium: 0, high: 0, critical: 0 };

  let overdueTasks = 0;
  let onTimeCompleted = 0;
  let lateCompleted = 0;
  let upcomingDatedOpen = 0;
  let noDueDateOpen = 0;

  const projectTaskStats = new Map(
    projects.map((p) => [
      p._id.toString(),
      { total: 0, done: 0, overdue: 0, blocked: 0 },
    ])
  );

  const memberNameMap = new Map(
    members
      .filter((m) => m.userId?._id)
      .map((m) => [m.userId._id.toString(), m.userId.name])
  );
  const memberWorkloadMap = new Map();
  for (const [uid, name] of memberNameMap.entries()) {
    memberWorkloadMap.set(uid, {
      userId: uid,
      name,
      openTasks: 0,
      completedTasks: 0,
      overdueTasks: 0,
    });
  }

  const teamMembersLookup = new Map();
  for (const tm of teamMemberships) {
    const uid = tm.userId.toString();
    if (!teamMembersLookup.has(uid)) teamMembersLookup.set(uid, new Set());
    teamMembersLookup.get(uid).add(tm.teamId.toString());
  }

  const teamWorkloadMap = new Map(
    teams.map((t) => [
      t._id.toString(),
      { teamId: t._id.toString(), name: t.name, code: t.code, openTasks: 0, completedTasks: 0 },
    ])
  );

  const buckets = buildDateBuckets(days);

  for (const task of tasks) {
    if (statusCounts[task.status] !== undefined) statusCounts[task.status] += 1;
    if (priorityCounts[task.priority] !== undefined) priorityCounts[task.priority] += 1;

    const pStat = projectTaskStats.get(task.projectId.toString());
    if (pStat) {
      pStat.total += 1;
      if (task.status === 'done') pStat.done += 1;
      if (task.status === 'blocked') pStat.blocked += 1;
    }

    const isDone = task.status === 'done';
    const isOverdueOpen = !isDone && task.dueDate && new Date(task.dueDate) < now;

    if (isOverdueOpen) {
      overdueTasks += 1;
      if (pStat) pStat.overdue += 1;
    }

    if (isDone) {
      if (task.dueDate && task.completedAt) {
        if (new Date(task.completedAt) <= new Date(task.dueDate)) {
          onTimeCompleted += 1;
        } else {
          lateCompleted += 1;
        }
      }
    } else if (!task.dueDate) {
      noDueDateOpen += 1;
    } else if (new Date(task.dueDate) >= now) {
      upcomingDatedOpen += 1;
    }

    const createdKey = formatDayKey(task.createdAt);
    if (buckets.has(createdKey)) {
      buckets.get(createdKey).createdTasks += 1;
    }
    if (isDone && task.completedAt) {
      const doneKey = formatDayKey(task.completedAt);
      if (buckets.has(doneKey)) {
        buckets.get(doneKey).completedTasks += 1;
      }
    }

    const countedTeams = new Set();
    for (const rawAssignee of task.assignees || []) {
      const uid = rawAssignee.toString();
      const mw = memberWorkloadMap.get(uid);
      if (mw) {
        if (isDone) mw.completedTasks += 1;
        else mw.openTasks += 1;
        if (isOverdueOpen) mw.overdueTasks += 1;
      }
      const userTeams = teamMembersLookup.get(uid);
      if (userTeams) {
        for (const tid of userTeams) {
          if (!countedTeams.has(tid) && teamWorkloadMap.has(tid)) {
            countedTeams.add(tid);
            const tw = teamWorkloadMap.get(tid);
            if (isDone) tw.completedTasks += 1;
            else tw.openTasks += 1;
          }
        }
      }
    }
  }

  for (const act of activityLogs) {
    const key = formatDayKey(act.createdAt);
    if (buckets.has(key)) {
      buckets.get(key).workspaceEvents += 1;
    }
  }
  for (const code of codeActivities) {
    const key = formatDayKey(code.occurredAt);
    if (buckets.has(key)) {
      buckets.get(key).codeEvents += 1;
    }
  }

  const totalTasks = tasks.length;
  const completedTasks = statusCounts.done;
  const completionRatePercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const datedCompletedTotal = onTimeCompleted + lateCompleted;
  const onTimeRatePercent =
    datedCompletedTotal > 0 ? Math.round((onTimeCompleted / datedCompletedTotal) * 100) : null;

  const projectHealthCounts = { planning: 0, active: 0, at_risk: 0, on_hold: 0, completed: 0 };
  const projectProgress = projects.map((p) => {
    if (projectHealthCounts[p.status] !== undefined) projectHealthCounts[p.status] += 1;
    const stats = projectTaskStats.get(p._id.toString()) || { total: 0, done: 0, overdue: 0, blocked: 0 };
    const progressPercent = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
    return {
      id: p._id.toString(),
      key: p.key,
      name: p.name,
      status: p.status,
      priority: p.priority,
      totalTasks: stats.total,
      completedTasks: stats.done,
      overdueTasks: stats.overdue,
      blockedTasks: stats.blocked,
      progressPercent,
      dueDate: p.dueDate,
    };
  });

  const memberWorkload = [...memberWorkloadMap.values()]
    .filter((m) => m.openTasks > 0 || m.completedTasks > 0)
    .sort((a, b) => b.openTasks - a.openTasks)
    .slice(0, 15);

  const teamWorkload = [...teamWorkloadMap.values()]
    .filter((t) => t.openTasks > 0 || t.completedTasks > 0)
    .sort((a, b) => b.openTasks - a.openTasks)
    .slice(0, 15);

  return {
    filters: {
      days,
      projectId: projectFilterId,
      teamId: teamFilterId,
    },
    summary: {
      totalProjects: projects.length,
      activeProjects: projectHealthCounts.active,
      atRiskProjects: projectHealthCounts.at_risk,
      completedProjects: projectHealthCounts.completed,
      totalTasks,
      completedTasks,
      overdueTasks,
      blockedTasks: statusCounts.blocked,
      completionRatePercent,
      onTimeRatePercent,
    },
    projectHealth: [
      { status: 'planning', label: 'Planning', count: projectHealthCounts.planning },
      { status: 'active', label: 'Active', count: projectHealthCounts.active },
      { status: 'at_risk', label: 'At Risk', count: projectHealthCounts.at_risk },
      { status: 'on_hold', label: 'On Hold', count: projectHealthCounts.on_hold },
      { status: 'completed', label: 'Completed', count: projectHealthCounts.completed },
    ],
    projectProgress,
    taskByStatus: [
      { status: 'todo', label: 'To Do', count: statusCounts.todo },
      { status: 'in_progress', label: 'In Progress', count: statusCounts.in_progress },
      { status: 'in_review', label: 'In Review', count: statusCounts.in_review },
      { status: 'blocked', label: 'Blocked', count: statusCounts.blocked },
      { status: 'done', label: 'Done', count: statusCounts.done },
    ],
    taskByPriority: [
      { priority: 'low', label: 'Low', count: priorityCounts.low },
      { priority: 'medium', label: 'Medium', count: priorityCounts.medium },
      { priority: 'high', label: 'High', count: priorityCounts.high },
      { priority: 'critical', label: 'Critical', count: priorityCounts.critical },
    ],
    deadlinePerformance: [
      { label: 'On Time (Done)', count: onTimeCompleted },
      { label: 'Late (Done)', count: lateCompleted },
      { label: 'Upcoming (Open)', count: upcomingDatedOpen },
      { label: 'Overdue (Open)', count: overdueTasks },
      { label: 'Unscheduled', count: noDueDateOpen },
    ],
    memberWorkload,
    teamWorkload,
    trends: [...buckets.values()],
  };
}

function escapeCsvCell(value) {
  let str = String(value ?? '');
  // Neutralize Excel/Sheets CSV formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatAnalyticsCsv(analytics) {
  const header = [
    'Project Key',
    'Project Name',
    'Status',
    'Priority',
    'Total Tasks',
    'Completed Tasks',
    'Overdue Tasks',
    'Blocked Tasks',
    'Progress (%)',
    'Due Date',
  ].join(',');

  const rows = (analytics.projectProgress || []).map((p) =>
    [
      p.key,
      p.name,
      p.status,
      p.priority,
      p.totalTasks,
      p.completedTasks,
      p.overdueTasks,
      p.blockedTasks,
      p.progressPercent,
      p.dueDate ? new Date(p.dueDate).toISOString().slice(0, 10) : '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [header, ...rows].join('\r\n');
}
