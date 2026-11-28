import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Subtask } from '../models/Subtask.js';
import { Comment } from '../models/Comment.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { buildProjectVisibilityFilter } from './dashboardService.js';
import { assertProjectAccess, recalculateProjectProgress } from './projectService.js';
import { recordActivity } from './activityService.js';
import { recordAuditLog } from './auditService.js';
import { createNotification } from './notificationService.js';
import { emitToProject, emitToWorkspace } from '../sockets/socketServer.js';
import {
  deleteStoredAttachment,
  resolveAttachmentPath,
  saveWorkspaceAttachment,
} from '../integrations/storage/storageService.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function serializeTask(t, projectMap = null) {
  const proj =
    t.projectId?._id
      ? { id: t.projectId._id.toString(), name: t.projectId.name, key: t.projectId.key }
      : projectMap?.get(t.projectId?.toString()) || null;

  return {
    id: t._id.toString(),
    projectId: t.projectId?._id ? t.projectId._id.toString() : t.projectId.toString(),
    project: proj
      ? { id: proj.id || proj._id?.toString(), name: proj.name, key: proj.key }
      : null,
    taskKey: t.taskKey,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    assignees: (t.assignees || []).map((u) =>
      u?._id
        ? { id: u._id.toString(), name: u.name, email: u.email, avatarUrl: u.avatarUrl || '' }
        : u.toString()
    ),
    reporterId: t.reporterId?._id ? t.reporterId._id.toString() : t.reporterId?.toString(),
    reporter: t.reporterId?._id
      ? { id: t.reporterId._id.toString(), name: t.reporterId.name, email: t.reporterId.email }
      : undefined,
    dueDate: t.dueDate,
    dueDateChangeCount: t.dueDateChangeCount || 0,
    completedAt: t.completedAt,
    labels: t.labels || [],
    dependencies: {
      blocks: (t.dependencies?.blocks || []).map((d) =>
        d?._id
          ? { id: d._id.toString(), taskKey: d.taskKey, title: d.title, status: d.status }
          : d.toString()
      ),
      blockedBy: (t.dependencies?.blockedBy || []).map((d) =>
        d?._id
          ? { id: d._id.toString(), taskKey: d.taskKey, title: d.title, status: d.status }
          : d.toString()
      ),
    },
    attachments: (t.attachments || []).map((a) => ({
      id: a._id.toString(),
      originalName: a.originalName,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      uploadedBy: a.uploadedBy?.toString(),
      uploadedAt: a.uploadedAt,
    })),
    sourceMeetingId: t.sourceMeetingId ? t.sourceMeetingId.toString() : null,
    boardOrder: t.boardOrder || 0,
    subtaskStats: t.subtaskStats || { total: 0, completed: 0 },
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

async function validateAssignees(workspaceId, assigneeIds = []) {
  if (!assigneeIds || assigneeIds.length === 0) return [];
  const uniqueIds = [...new Set(assigneeIds.map(String))];
  const valid = await WorkspaceMember.find({
    workspaceId,
    userId: { $in: uniqueIds },
    status: 'active',
  })
    .select('userId')
    .lean();

  if (valid.length !== uniqueIds.length) {
    throw new BadRequestError('One or more assignees are not active members of this workspace');
  }
  return valid.map((m) => m.userId);
}

async function syncSubtaskStats(workspaceId, taskId) {
  const [total, completed] = await Promise.all([
    Subtask.countDocuments({ workspaceId, taskId }),
    Subtask.countDocuments({ workspaceId, taskId, isCompleted: true }),
  ]);
  await Task.updateOne(
    { _id: taskId, workspaceId },
    { $set: { 'subtaskStats.total': total, 'subtaskStats.completed': completed } }
  );
  return { total, completed };
}

/**
 * Checks whether adding edge `blockerId -> blockedId` would create a directed cycle.
 */
async function wouldCreateDependencyCycle(workspaceId, blockerId, blockedId) {
  if (String(blockerId) === String(blockedId)) return true;

  const visited = new Set();
  const queue = [String(blockedId)];

  while (queue.length > 0) {
    const current = queue.shift();
    if (current === String(blockerId)) return true;
    if (visited.has(current)) continue;
    visited.add(current);

    const task = await Task.findOne({ _id: current, workspaceId })
      .select('dependencies.blocks')
      .lean();
    if (task?.dependencies?.blocks?.length) {
      for (const nextId of task.dependencies.blocks) {
        const nextStr = nextId.toString();
        if (!visited.has(nextStr)) queue.push(nextStr);
      }
    }
  }

  return false;
}

export async function listTasks({ workspaceId, user, workspaceRole, userTeamIds, query = {} }) {
  const { page, limit, skip, sort, search } = parsePagination(query, {
    defaultSortBy: 'updatedAt',
    allowedSortFields: ['updatedAt', 'createdAt', 'dueDate', 'priority', 'boardOrder', 'status'],
  });

  const projectFilter = buildProjectVisibilityFilter({
    workspaceId,
    userId: user._id,
    workspaceRole,
    userTeamIds,
  });

  const accessibleProjects = await Project.find(projectFilter).select('_id name key').lean();
  const projectMap = new Map(accessibleProjects.map((p) => [p._id.toString(), p]));
  let allowedProjectIds = accessibleProjects.map((p) => p._id);

  if (query.projectId && /^[0-9a-fA-F]{24}$/.test(query.projectId)) {
    if (!projectMap.has(query.projectId)) {
      throw new ForbiddenError('You do not have access to the requested project');
    }
    allowedProjectIds = [query.projectId];
  }

  if (allowedProjectIds.length === 0) {
    return { tasks: [], meta: buildPaginationMeta({ page, limit, total: 0 }) };
  }

  const filter = {
    workspaceId,
    projectId: { $in: allowedProjectIds },
  };

  if (query.status && ['todo', 'in_progress', 'in_review', 'blocked', 'done'].includes(query.status)) {
    filter.status = query.status;
  }
  if (query.priority && ['low', 'medium', 'high', 'critical'].includes(query.priority)) {
    filter.priority = query.priority;
  }
  if (query.assigneeId === 'me') {
    filter.assignees = user._id;
  } else if (query.assigneeId && /^[0-9a-fA-F]{24}$/.test(query.assigneeId)) {
    filter.assignees = query.assigneeId;
  }
  if (query.label) {
    filter.labels = String(query.label).trim().toLowerCase();
  }
  if (query.blockedOnly === 'true') {
    filter.$or = [{ status: 'blocked' }, { 'dependencies.blockedBy.0': { $exists: true } }];
  }
  if (query.dueFrom || query.dueTo) {
    filter.dueDate = {};
    if (query.dueFrom) filter.dueDate.$gte = new Date(query.dueFrom);
    if (query.dueTo) filter.dueDate.$lte = new Date(query.dueTo);
  }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ title: regex }, { taskKey: regex }, { labels: regex }] },
    ];
  }

  const [tasks, total] = await Promise.all([
    Task.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('assignees', 'name email avatarUrl')
      .populate('reporterId', 'name email')
      .lean(),
    Task.countDocuments(filter),
  ]);

  return {
    tasks: tasks.map((t) => serializeTask(t, projectMap)),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function createTask({
  workspaceId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  payload,
  meta = {},
}) {
  const project = await assertProjectAccess(
    {
      workspaceId,
      projectId: payload.projectId,
      userId: user._id,
      workspaceRole,
      userTeamIds,
      teamRolesMap,
    },
    { requireWrite: true }
  );

  if (project.status === 'archived') {
    throw new BadRequestError('Cannot create tasks in an archived project');
  }

  const validAssignees = await validateAssignees(workspaceId, payload.assignees);

  // Atomically increment project sequence for unique task key (e.g. CORE-1)
  const updatedProj = await Project.findOneAndUpdate(
    { _id: project._id, workspaceId },
    { $inc: { taskSequence: 1 }, $set: { lastActivityAt: new Date() } },
    { new: true }
  );
  const taskKey = `${updatedProj.key}-${updatedProj.taskSequence}`;

  const task = await Task.create({
    workspaceId,
    projectId: project._id,
    taskKey,
    title: payload.title.trim(),
    description: (payload.description || '').trim(),
    status: payload.status || 'todo',
    priority: payload.priority || 'medium',
    assignees: validAssignees,
    reporterId: user._id,
    dueDate: payload.dueDate ? new Date(payload.dueDate) : null,
    completedAt: payload.status === 'done' ? new Date() : null,
    labels: [...new Set((payload.labels || []).map((l) => l.trim().toLowerCase()))],
    sourceMeetingId: payload.sourceMeetingId || null,
  });

  await Promise.all([
    recalculateProjectProgress(workspaceId, project._id),
    recordActivity({
      workspaceId,
      actorId: user._id,
      projectId: project._id,
      teamId: project.assignedTeams?.[0] || null,
      entityType: 'task',
      entityId: task._id,
      action: 'task.created',
      summary: `${user.name} created task ${task.taskKey}: ${task.title}`,
      metadata: { taskKey: task.taskKey },
    }),
    recordAuditLog({
      workspaceId,
      actorId: user._id,
      category: 'workspace',
      action: 'task.created',
      outcome: 'success',
      targetType: 'task',
      targetId: task._id,
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
  ]);

  const populated = await Task.findById(task._id)
    .populate('projectId', 'name key')
    .populate('assignees', 'name email avatarUrl')
    .populate('reporterId', 'name email')
    .lean();

  const serialized = serializeTask(populated);

  await Promise.all(
    (task.assignees || []).map((assigneeId) =>
      createNotification({
        workspaceId,
        recipientId: assigneeId,
        actorId: user._id,
        type: 'task_assigned',
        title: `Assigned to ${task.taskKey}`,
        message: `${user.name} assigned you to "${task.title}"`,
        entityType: 'task',
        entityId: task._id,
      })
    )
  );

  emitToProject(project._id, 'task:created', serialized);
  emitToWorkspace(workspaceId, 'task:created', {
    id: serialized.id,
    projectId: project._id.toString(),
    taskKey: task.taskKey,
  });

  return serialized;
}

export async function getTaskDetails({
  workspaceId,
  taskId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
}) {
  const taskDoc = await Task.findOne({ _id: taskId, workspaceId });
  if (!taskDoc) {
    throw new NotFoundError('Task not found in this workspace');
  }

  await assertProjectAccess({
    workspaceId,
    projectId: taskDoc.projectId,
    userId: user._id,
    workspaceRole,
    userTeamIds,
    teamRolesMap,
  });

  const [populatedTask, subtasks, comments] = await Promise.all([
    Task.findById(taskDoc._id)
      .populate('projectId', 'name key')
      .populate('assignees', 'name email avatarUrl')
      .populate('reporterId', 'name email')
      .populate('dependencies.blocks', 'taskKey title status')
      .populate('dependencies.blockedBy', 'taskKey title status')
      .lean(),
    Subtask.find({ workspaceId, taskId: taskDoc._id })
      .sort({ order: 1, createdAt: 1 })
      .populate('assigneeId', 'name email')
      .lean(),
    Comment.find({ workspaceId, entityType: 'task', entityId: taskDoc._id })
      .sort({ createdAt: 1 })
      .populate('authorId', 'name email avatarUrl')
      .lean(),
  ]);

  return {
    task: serializeTask(populatedTask),
    subtasks: subtasks.map((s) => ({
      id: s._id.toString(),
      title: s.title,
      isCompleted: s.isCompleted,
      assigneeId: s.assigneeId?._id ? s.assigneeId._id.toString() : null,
      assignee: s.assigneeId?._id
        ? { id: s.assigneeId._id.toString(), name: s.assigneeId.name }
        : null,
      order: s.order,
      completedAt: s.completedAt,
      createdAt: s.createdAt,
    })),
    comments: comments.map((c) => ({
      id: c._id.toString(),
      body: c.body,
      authorId: c.authorId?._id ? c.authorId._id.toString() : null,
      author: c.authorId?._id
        ? {
            id: c.authorId._id.toString(),
            name: c.authorId.name,
            email: c.authorId.email,
            avatarUrl: c.authorId.avatarUrl || '',
          }
        : null,
      isEdited: c.isEdited,
      editedAt: c.editedAt,
      createdAt: c.createdAt,
    })),
  };
}

export async function updateTask({
  workspaceId,
  taskId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  payload,
  meta = {},
}) {
  const task = await Task.findOne({ _id: taskId, workspaceId });
  if (!task) {
    throw new NotFoundError('Task not found in this workspace');
  }

  const project = await assertProjectAccess(
    {
      workspaceId,
      projectId: task.projectId,
      userId: user._id,
      workspaceRole,
      userTeamIds,
      teamRolesMap,
    },
    { requireWrite: true }
  );

  const previousAssigneeIds = new Set((task.assignees || []).map((id) => id.toString()));
  const changes = [];
  let statusChanged = false;

  if (payload.title !== undefined) {
    task.title = payload.title.trim();
    changes.push('title');
  }
  if (payload.description !== undefined) {
    task.description = payload.description.trim();
    changes.push('description');
  }
  if (payload.priority !== undefined && payload.priority !== task.priority) {
    changes.push(`priority (${task.priority} -> ${payload.priority})`);
    task.priority = payload.priority;
  }
  if (payload.status !== undefined && payload.status !== task.status) {
    changes.push(`status (${task.status} -> ${payload.status})`);
    task.status = payload.status;
    task.completedAt = payload.status === 'done' ? new Date() : null;
    statusChanged = true;
  }
  if (payload.assignees !== undefined) {
    task.assignees = await validateAssignees(workspaceId, payload.assignees);
    changes.push('assignees');
  }
  if (payload.labels !== undefined) {
    task.labels = [...new Set(payload.labels.map((l) => l.trim().toLowerCase()))];
    changes.push('labels');
  }
  if (payload.boardOrder !== undefined) {
    task.boardOrder = payload.boardOrder;
  }
  if (payload.dueDate !== undefined) {
    const nextDue = payload.dueDate ? new Date(payload.dueDate) : null;
    const prevTime = task.dueDate ? new Date(task.dueDate).getTime() : null;
    const nextTime = nextDue ? nextDue.getTime() : null;
    if (prevTime !== null && nextTime !== prevTime) {
      task.dueDateChangeCount = (task.dueDateChangeCount || 0) + 1;
    }
    task.dueDate = nextDue;
    changes.push('dueDate');
  }

  await task.save();

  if (statusChanged) {
    await recalculateProjectProgress(workspaceId, project._id);
  } else {
    await Project.updateOne({ _id: project._id }, { $set: { lastActivityAt: new Date() } });
  }

  await recordActivity({
    workspaceId,
    actorId: user._id,
    projectId: project._id,
    entityType: 'task',
    entityId: task._id,
    action: 'task.updated',
    summary: `${user.name} updated ${task.taskKey}${changes.length ? `: ${changes.join(', ')}` : ''}`,
    metadata: { taskKey: task.taskKey, changes },
  });

  if (statusChanged) {
    await recordAuditLog({
      workspaceId,
      actorId: user._id,
      category: 'workspace',
      action: 'task.status_updated',
      outcome: 'success',
      targetType: 'task',
      targetId: task._id,
      details: { status: task.status },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });
  }

  const populated = await Task.findById(task._id)
    .populate('projectId', 'name key')
    .populate('assignees', 'name email avatarUrl')
    .populate('reporterId', 'name email')
    .lean();

  const serialized = serializeTask(populated);

  const currentAssigneeIds = (task.assignees || []).map((id) => id.toString());
  const newlyAssigned = currentAssigneeIds.filter((id) => !previousAssigneeIds.has(id));
  const notificationJobs = newlyAssigned.map((assigneeId) =>
    createNotification({
      workspaceId,
      recipientId: assigneeId,
      actorId: user._id,
      type: 'task_assigned',
      title: `Assigned to ${task.taskKey}`,
      message: `${user.name} assigned you to "${task.title}"`,
      entityType: 'task',
      entityId: task._id,
    })
  );

  if (statusChanged) {
    for (const assigneeId of currentAssigneeIds) {
      if (!newlyAssigned.includes(assigneeId)) {
        notificationJobs.push(
          createNotification({
            workspaceId,
            recipientId: assigneeId,
            actorId: user._id,
            type: 'task_updated',
            title: `${task.taskKey} status updated`,
            message: `${user.name} changed "${task.title}" to ${task.status.replace('_', ' ')}`,
            entityType: 'task',
            entityId: task._id,
          })
        );
      }
    }
  }

  if (notificationJobs.length > 0) {
    await Promise.all(notificationJobs);
  }

  emitToProject(project._id, 'task:updated', serialized);
  emitToWorkspace(workspaceId, 'task:updated', {
    id: serialized.id,
    projectId: project._id.toString(),
    status: task.status,
  });

  return serialized;
}

export async function deleteTask({
  workspaceId,
  taskId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  meta = {},
}) {
  const task = await Task.findOne({ _id: taskId, workspaceId });
  if (!task) {
    throw new NotFoundError('Task not found in this workspace');
  }

  const project = await assertProjectAccess(
    {
      workspaceId,
      projectId: task.projectId,
      userId: user._id,
      workspaceRole,
      userTeamIds,
      teamRolesMap,
    },
    { requireWrite: true }
  );

  for (const attachment of task.attachments || []) {
    await deleteStoredAttachment(attachment.storageKey);
  }

  await Promise.all([
    Subtask.deleteMany({ workspaceId, taskId: task._id }),
    Comment.deleteMany({ workspaceId, entityType: 'task', entityId: task._id }),
    Task.updateMany(
      { workspaceId, 'dependencies.blocks': task._id },
      { $pull: { 'dependencies.blocks': task._id } }
    ),
    Task.updateMany(
      { workspaceId, 'dependencies.blockedBy': task._id },
      { $pull: { 'dependencies.blockedBy': task._id } }
    ),
    Task.deleteOne({ _id: task._id, workspaceId }),
  ]);

  await recalculateProjectProgress(workspaceId, project._id);

  await Promise.all([
    recordActivity({
      workspaceId,
      actorId: user._id,
      projectId: project._id,
      entityType: 'task',
      entityId: task._id,
      action: 'task.deleted',
      summary: `${user.name} deleted task ${task.taskKey}`,
    }),
    recordAuditLog({
      workspaceId,
      actorId: user._id,
      category: 'workspace',
      action: 'task.deleted',
      outcome: 'success',
      targetType: 'task',
      targetId: task._id,
      details: { taskKey: task.taskKey },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
  ]);
}

export async function createSubtask({
  workspaceId,
  taskId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  payload,
}) {
  const task = await Task.findOne({ _id: taskId, workspaceId });
  if (!task) throw new NotFoundError('Task not found');

  await assertProjectAccess(
    { workspaceId, projectId: task.projectId, userId: user._id, workspaceRole, userTeamIds, teamRolesMap },
    { requireWrite: true }
  );

  const count = await Subtask.countDocuments({ workspaceId, taskId: task._id });
  const subtask = await Subtask.create({
    workspaceId,
    projectId: task.projectId,
    taskId: task._id,
    title: payload.title.trim(),
    assigneeId: payload.assigneeId || null,
    order: count,
    createdBy: user._id,
  });

  const stats = await syncSubtaskStats(workspaceId, task._id);
  return {
    subtask: {
      id: subtask._id.toString(),
      title: subtask.title,
      isCompleted: subtask.isCompleted,
      order: subtask.order,
    },
    subtaskStats: stats,
  };
}

export async function updateSubtask({
  workspaceId,
  taskId,
  subtaskId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  payload,
}) {
  const task = await Task.findOne({ _id: taskId, workspaceId });
  if (!task) throw new NotFoundError('Task not found');

  await assertProjectAccess(
    { workspaceId, projectId: task.projectId, userId: user._id, workspaceRole, userTeamIds, teamRolesMap },
    { requireWrite: true }
  );

  const subtask = await Subtask.findOne({ _id: subtaskId, taskId: task._id, workspaceId });
  if (!subtask) throw new NotFoundError('Subtask not found');

  if (payload.title !== undefined) subtask.title = payload.title.trim();
  if (payload.assigneeId !== undefined) subtask.assigneeId = payload.assigneeId;
  if (payload.isCompleted !== undefined) {
    subtask.isCompleted = payload.isCompleted;
    subtask.completedAt = payload.isCompleted ? new Date() : null;
  }
  await subtask.save();

  const stats = await syncSubtaskStats(workspaceId, task._id);
  return {
    subtask: {
      id: subtask._id.toString(),
      title: subtask.title,
      isCompleted: subtask.isCompleted,
      completedAt: subtask.completedAt,
    },
    subtaskStats: stats,
  };
}

export async function deleteSubtask({
  workspaceId,
  taskId,
  subtaskId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
}) {
  const task = await Task.findOne({ _id: taskId, workspaceId });
  if (!task) throw new NotFoundError('Task not found');

  await assertProjectAccess(
    { workspaceId, projectId: task.projectId, userId: user._id, workspaceRole, userTeamIds, teamRolesMap },
    { requireWrite: true }
  );

  const deleted = await Subtask.findOneAndDelete({ _id: subtaskId, taskId: task._id, workspaceId });
  if (!deleted) throw new NotFoundError('Subtask not found');

  const stats = await syncSubtaskStats(workspaceId, task._id);
  return { subtaskStats: stats };
}

export async function addTaskDependency({
  workspaceId,
  taskId,
  targetTaskId,
  relation,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
}) {
  const [task, target] = await Promise.all([
    Task.findOne({ _id: taskId, workspaceId }),
    Task.findOne({ _id: targetTaskId, workspaceId }),
  ]);

  if (!task || !target) {
    throw new NotFoundError('Both tasks must exist within the active workspace');
  }

  await Promise.all([
    assertProjectAccess(
      { workspaceId, projectId: task.projectId, userId: user._id, workspaceRole, userTeamIds, teamRolesMap },
      { requireWrite: true }
    ),
    assertProjectAccess({
      workspaceId,
      projectId: target.projectId,
      userId: user._id,
      workspaceRole,
      userTeamIds,
      teamRolesMap,
    }),
  ]);

  // Directed edge: blockerId -> blockedId
  const blockerId = relation === 'blocks' ? task._id : target._id;
  const blockedId = relation === 'blocks' ? target._id : task._id;

  if (await wouldCreateDependencyCycle(workspaceId, blockerId, blockedId)) {
    throw new BadRequestError(
      'Circular task dependency detected. A task cannot directly or indirectly block itself.',
      null,
      'CIRCULAR_DEPENDENCY'
    );
  }

  await Promise.all([
    Task.updateOne(
      { _id: blockerId, workspaceId },
      { $addToSet: { 'dependencies.blocks': blockedId } }
    ),
    Task.updateOne(
      { _id: blockedId, workspaceId },
      { $addToSet: { 'dependencies.blockedBy': blockerId } }
    ),
  ]);

  return { blockerId: blockerId.toString(), blockedId: blockedId.toString() };
}

export async function removeTaskDependency({
  workspaceId,
  taskId,
  targetTaskId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
}) {
  const task = await Task.findOne({ _id: taskId, workspaceId });
  if (!task) throw new NotFoundError('Task not found');

  await assertProjectAccess(
    { workspaceId, projectId: task.projectId, userId: user._id, workspaceRole, userTeamIds, teamRolesMap },
    { requireWrite: true }
  );

  await Promise.all([
    Task.updateOne(
      { _id: taskId, workspaceId },
      {
        $pull: {
          'dependencies.blocks': targetTaskId,
          'dependencies.blockedBy': targetTaskId,
        },
      }
    ),
    Task.updateOne(
      { _id: targetTaskId, workspaceId },
      {
        $pull: {
          'dependencies.blocks': taskId,
          'dependencies.blockedBy': taskId,
        },
      }
    ),
  ]);
}

export async function addTaskComment({
  workspaceId,
  taskId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  payload,
}) {
  const task = await Task.findOne({ _id: taskId, workspaceId });
  if (!task) throw new NotFoundError('Task not found');

  await assertProjectAccess(
    { workspaceId, projectId: task.projectId, userId: user._id, workspaceRole, userTeamIds, teamRolesMap },
    { requireWrite: true }
  );

  const comment = await Comment.create({
    workspaceId,
    entityType: 'task',
    entityId: task._id,
    projectId: task.projectId,
    authorId: user._id,
    body: payload.body.trim(),
    mentions: payload.mentions || [],
  });

  await recordActivity({
    workspaceId,
    actorId: user._id,
    projectId: task.projectId,
    entityType: 'comment',
    entityId: comment._id,
    action: 'task.comment_added',
    summary: `${user.name} commented on ${task.taskKey}`,
  });

  const populated = await Comment.findById(comment._id)
    .populate('authorId', 'name email avatarUrl')
    .lean();

  const serialized = {
    id: populated._id.toString(),
    body: populated.body,
    authorId: populated.authorId._id.toString(),
    author: {
      id: populated.authorId._id.toString(),
      name: populated.authorId.name,
      email: populated.authorId.email,
      avatarUrl: populated.authorId.avatarUrl || '',
    },
    isEdited: populated.isEdited,
    createdAt: populated.createdAt,
  };

  const uniqueMentions = [...new Set((payload.mentions || []).map((id) => String(id)))];
  if (uniqueMentions.length > 0) {
    await Promise.all(
      uniqueMentions.map((mentionedUserId) =>
        createNotification({
          workspaceId,
          recipientId: mentionedUserId,
          actorId: user._id,
          type: 'comment_mention',
          title: `Mentioned on ${task.taskKey}`,
          message: `${user.name} mentioned you in a comment on "${task.title}"`,
          entityType: 'task',
          entityId: task._id,
        })
      )
    );
  }

  emitToProject(task.projectId, 'comment:created', {
    taskId: task._id.toString(),
    projectId: task.projectId.toString(),
    comment: serialized,
  });

  return serialized;
}

export async function updateTaskComment({ workspaceId, taskId, commentId, user, body }) {
  const comment = await Comment.findOne({
    _id: commentId,
    workspaceId,
    entityType: 'task',
    entityId: taskId,
  });
  if (!comment) throw new NotFoundError('Comment not found');
  if (comment.authorId.toString() !== user._id.toString()) {
    throw new ForbiddenError('Only the comment author can edit this comment');
  }

  comment.body = body.trim();
  comment.isEdited = true;
  comment.editedAt = new Date();
  await comment.save();

  return {
    id: comment._id.toString(),
    body: comment.body,
    isEdited: comment.isEdited,
    editedAt: comment.editedAt,
  };
}

export async function deleteTaskComment({ workspaceId, taskId, commentId, user, workspaceRole }) {
  const comment = await Comment.findOne({
    _id: commentId,
    workspaceId,
    entityType: 'task',
    entityId: taskId,
  });
  if (!comment) throw new NotFoundError('Comment not found');

  const isAuthor = comment.authorId.toString() === user._id.toString();
  const isAdmin = workspaceRole === 'owner' || workspaceRole === 'admin';
  if (!isAuthor && !isAdmin) {
    throw new ForbiddenError('You do not have permission to delete this comment');
  }

  await Comment.deleteOne({ _id: comment._id, workspaceId });
}

export async function addTaskAttachment({
  workspaceId,
  taskId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  file,
}) {
  if (!file) {
    throw new BadRequestError('Attachment file is required');
  }

  const task = await Task.findOne({ _id: taskId, workspaceId });
  if (!task) throw new NotFoundError('Task not found');

  await assertProjectAccess(
    { workspaceId, projectId: task.projectId, userId: user._id, workspaceRole, userTeamIds, teamRolesMap },
    { requireWrite: true }
  );

  if ((task.attachments?.length || 0) >= 20) {
    throw new BadRequestError('Maximum 20 attachments allowed per task');
  }

  const saved = await saveWorkspaceAttachment(workspaceId, file);
  task.attachments.push({
    ...saved,
    uploadedBy: user._id,
  });
  await task.save();

  const added = task.attachments[task.attachments.length - 1];
  return {
    id: added._id.toString(),
    originalName: added.originalName,
    mimeType: added.mimeType,
    sizeBytes: added.sizeBytes,
    uploadedAt: added.uploadedAt,
  };
}

export async function getTaskAttachmentForDownload({
  workspaceId,
  taskId,
  attachmentId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
}) {
  const task = await Task.findOne({ _id: taskId, workspaceId }).lean();
  if (!task) throw new NotFoundError('Task not found');

  await assertProjectAccess({
    workspaceId,
    projectId: task.projectId,
    userId: user._id,
    workspaceRole,
    userTeamIds,
    teamRolesMap,
  });

  const attachment = (task.attachments || []).find((a) => a._id.toString() === String(attachmentId));
  if (!attachment) throw new NotFoundError('Attachment not found');

  return {
    filePath: resolveAttachmentPath(attachment.storageKey),
    originalName: attachment.originalName,
    mimeType: attachment.mimeType,
  };
}

export async function deleteTaskAttachment({
  workspaceId,
  taskId,
  attachmentId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
}) {
  const task = await Task.findOne({ _id: taskId, workspaceId });
  if (!task) throw new NotFoundError('Task not found');

  await assertProjectAccess(
    { workspaceId, projectId: task.projectId, userId: user._id, workspaceRole, userTeamIds, teamRolesMap },
    { requireWrite: true }
  );

  const idx = task.attachments.findIndex((a) => a._id.toString() === String(attachmentId));
  if (idx === -1) throw new NotFoundError('Attachment not found');

  const [removed] = task.attachments.splice(idx, 1);
  await task.save();
  await deleteStoredAttachment(removed.storageKey);
}
