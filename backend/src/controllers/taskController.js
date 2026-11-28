import { sendSuccess } from '../utils/apiResponse.js';
import * as taskService from '../services/taskService.js';

function getMeta(req) {
  return { ipAddress: req.ip || '', requestId: req.requestId || '' };
}

function getAccessCtx(req) {
  return {
    workspaceId: req.workspaceId,
    user: req.user,
    workspaceRole: req.workspaceRole,
    userTeamIds: req.userTeamIds,
    teamRolesMap: req.teamRolesMap,
  };
}

export async function listTasks(req, res, next) {
  try {
    const result = await taskService.listTasks({ ...getAccessCtx(req), query: req.query });
    return sendSuccess(res, { tasks: result.tasks }, { meta: result.meta });
  } catch (error) {
    return next(error);
  }
}

export async function createTask(req, res, next) {
  try {
    const task = await taskService.createTask({
      ...getAccessCtx(req),
      payload: req.body,
      meta: getMeta(req),
    });
    return sendSuccess(res, { task }, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function getTask(req, res, next) {
  try {
    const details = await taskService.getTaskDetails({
      ...getAccessCtx(req),
      taskId: req.params.taskId,
    });
    return sendSuccess(res, details);
  } catch (error) {
    return next(error);
  }
}

export async function updateTask(req, res, next) {
  try {
    const task = await taskService.updateTask({
      ...getAccessCtx(req),
      taskId: req.params.taskId,
      payload: req.body,
      meta: getMeta(req),
    });
    return sendSuccess(res, { task });
  } catch (error) {
    return next(error);
  }
}

export async function deleteTask(req, res, next) {
  try {
    await taskService.deleteTask({
      ...getAccessCtx(req),
      taskId: req.params.taskId,
      meta: getMeta(req),
    });
    return sendSuccess(res, { message: 'Task deleted' });
  } catch (error) {
    return next(error);
  }
}

export async function createSubtask(req, res, next) {
  try {
    const result = await taskService.createSubtask({
      ...getAccessCtx(req),
      taskId: req.params.taskId,
      payload: req.body,
    });
    return sendSuccess(res, result, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function updateSubtask(req, res, next) {
  try {
    const result = await taskService.updateSubtask({
      ...getAccessCtx(req),
      taskId: req.params.taskId,
      subtaskId: req.params.subtaskId,
      payload: req.body,
    });
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function deleteSubtask(req, res, next) {
  try {
    const result = await taskService.deleteSubtask({
      ...getAccessCtx(req),
      taskId: req.params.taskId,
      subtaskId: req.params.subtaskId,
    });
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function addDependency(req, res, next) {
  try {
    const result = await taskService.addTaskDependency({
      ...getAccessCtx(req),
      taskId: req.params.taskId,
      targetTaskId: req.body.targetTaskId,
      relation: req.body.relation,
    });
    return sendSuccess(res, result, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function removeDependency(req, res, next) {
  try {
    await taskService.removeTaskDependency({
      ...getAccessCtx(req),
      taskId: req.params.taskId,
      targetTaskId: req.params.targetTaskId,
    });
    return sendSuccess(res, { message: 'Dependency removed' });
  } catch (error) {
    return next(error);
  }
}

export async function addComment(req, res, next) {
  try {
    const comment = await taskService.addTaskComment({
      ...getAccessCtx(req),
      taskId: req.params.taskId,
      payload: req.body,
    });
    return sendSuccess(res, { comment }, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function updateComment(req, res, next) {
  try {
    const comment = await taskService.updateTaskComment({
      workspaceId: req.workspaceId,
      taskId: req.params.taskId,
      commentId: req.params.commentId,
      user: req.user,
      body: req.body.body,
    });
    return sendSuccess(res, { comment });
  } catch (error) {
    return next(error);
  }
}

export async function deleteComment(req, res, next) {
  try {
    await taskService.deleteTaskComment({
      workspaceId: req.workspaceId,
      taskId: req.params.taskId,
      commentId: req.params.commentId,
      user: req.user,
      workspaceRole: req.workspaceRole,
    });
    return sendSuccess(res, { message: 'Comment deleted' });
  } catch (error) {
    return next(error);
  }
}

export async function uploadAttachment(req, res, next) {
  try {
    const attachment = await taskService.addTaskAttachment({
      ...getAccessCtx(req),
      taskId: req.params.taskId,
      file: req.file,
    });
    return sendSuccess(res, { attachment }, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function downloadAttachment(req, res, next) {
  try {
    const info = await taskService.getTaskAttachmentForDownload({
      ...getAccessCtx(req),
      taskId: req.params.taskId,
      attachmentId: req.params.attachmentId,
    });
    res.setHeader('Content-Type', info.mimeType);
    return res.download(info.filePath, info.originalName);
  } catch (error) {
    return next(error);
  }
}

export async function deleteAttachment(req, res, next) {
  try {
    await taskService.deleteTaskAttachment({
      ...getAccessCtx(req),
      taskId: req.params.taskId,
      attachmentId: req.params.attachmentId,
    });
    return sendSuccess(res, { message: 'Attachment deleted' });
  } catch (error) {
    return next(error);
  }
}
