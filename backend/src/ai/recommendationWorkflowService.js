import { AIRecommendation } from '../models/AIRecommendation.js';
import { Task } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { recordAuditLog } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { assertProjectAccess, archiveOrRestoreProject, updateProject } from '../services/projectService.js';
import { createTask, updateTask } from '../services/taskService.js';
import { gatherAuthorizedWorkspaceContext } from './contextRetriever.js';
import { serializeRecommendation } from './aiIntelligenceService.js';

export async function listRecommendations({
  workspaceId,
  user = null,
  workspaceRole = 'owner',
  userTeamIds = [],
  query = {},
}) {
  const { page, limit, skip } = parsePagination(query, { defaultSortBy: 'createdAt' });
  const filter = { workspaceId };
  if (query.status) {
    filter.status = query.status;
  }

  if (user && workspaceRole !== 'owner' && workspaceRole !== 'admin') {
    const ctx = await gatherAuthorizedWorkspaceContext({
      workspaceId,
      user,
      workspaceRole,
      userTeamIds,
    });
    const allowedTargets = [
      ...[...ctx.allowedIds.allowedProjectIds],
      ...[...ctx.allowedIds.allowedTaskIds],
      ...[...ctx.allowedIds.allowedMeetingIds],
    ];
    filter.$or = [{ requestedBy: user._id }, { targetEntityId: { $in: allowedTargets } }];
  }

  const [items, total] = await Promise.all([
    AIRecommendation.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('reviewedBy', 'name email')
      .lean(),
    AIRecommendation.countDocuments(filter),
  ]);

  return {
    recommendations: items.map(serializeRecommendation),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

/**
 * Capability 7: Mandatory Human-in-the-Loop Recommendation Review & Auditable Execution.
 */
export async function reviewRecommendation({
  workspaceId,
  recommendationId,
  decision,
  confirm = false,
  projectIdOverride = null,
  reviewComment = '',
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  meta = {},
}) {
  if (workspaceRole === 'guest') {
    throw new ForbiddenError('Guest members cannot approve or reject AI recommendations');
  }

  const rec = await AIRecommendation.findOne({ _id: recommendationId, workspaceId });
  if (!rec) {
    throw new NotFoundError('AI recommendation not found in this workspace');
  }

  if (rec.status !== 'pending') {
    throw new ConflictError(
      `This recommendation has already been ${rec.status}`,
      'RECOMMENDATION_ALREADY_REVIEWED'
    );
  }

  if (rec.expiresAt && rec.expiresAt <= new Date()) {
    rec.status = 'expired';
    await rec.save();
    throw new BadRequestError('This recommendation has expired and can no longer be executed');
  }

  if (decision === 'reject') {
    rec.status = 'rejected';
    rec.reviewedBy = user._id;
    rec.reviewedAt = new Date();
    rec.reviewComment = reviewComment;
    await rec.save();

    await recordAuditLog({
      workspaceId,
      actorId: user._id,
      category: 'ai_recommendation',
      action: 'ai.recommendation_rejected',
      outcome: 'success',
      targetType: 'ai_recommendation',
      targetId: rec._id,
      details: { actionType: rec.actionType, reviewComment },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });

    const populated = await AIRecommendation.findById(rec._id)
      .populate('reviewedBy', 'name email')
      .lean();
    return { recommendation: serializeRecommendation(populated) };
  }

  if (!confirm) {
    throw new BadRequestError(
      'Explicit confirmation (confirm: true) is required before executing an AI recommendation',
      null,
      'CONFIRMATION_REQUIRED'
    );
  }

  let executedEntityId = null;

  try {
    if (rec.actionType === 'create_task') {
      const targetProjectId = projectIdOverride || rec.proposedPayload?.projectId;
      if (!targetProjectId) {
        throw new BadRequestError(
          'A target projectId is required to convert this recommendation into a task'
        );
      }

      const task = await createTask({
        workspaceId,
        user,
        workspaceRole,
        userTeamIds,
        teamRolesMap,
        payload: {
          projectId: targetProjectId,
          title: rec.proposedPayload.title,
          description: rec.proposedPayload.description || rec.rationale,
          priority: rec.proposedPayload.priority || 'medium',
          assignees: rec.proposedPayload.assignees || [],
        },
        meta,
      });
      executedEntityId = task.id;
    } else if (
      rec.actionType === 'update_task_priority' ||
      rec.actionType === 'reassign_task' ||
      rec.actionType === 'update_task_due_date'
    ) {
      const taskDoc = await Task.findOne({ _id: rec.targetEntityId, workspaceId }).lean();
      if (!taskDoc) throw new NotFoundError('Target task no longer exists');

      const updatePayload = {};
      if (rec.actionType === 'update_task_priority' && rec.proposedPayload?.priority) {
        updatePayload.priority = rec.proposedPayload.priority;
      }
      if (rec.actionType === 'reassign_task' && rec.proposedPayload?.assigneeId) {
        updatePayload.assignees = [rec.proposedPayload.assigneeId];
      }
      if (rec.actionType === 'update_task_due_date' && rec.proposedPayload?.dueDate) {
        updatePayload.dueDate = rec.proposedPayload.dueDate;
      }

      const updatedTask = await updateTask({
        workspaceId,
        taskId: taskDoc._id,
        user,
        workspaceRole,
        userTeamIds,
        teamRolesMap,
        payload: updatePayload,
        meta,
      });
      executedEntityId = updatedTask.id;
    } else if (rec.actionType === 'flag_project_at_risk') {
      const projectDoc = await Project.findOne({ _id: rec.targetEntityId, workspaceId }).lean();
      if (!projectDoc) throw new NotFoundError('Target project no longer exists');

      await assertProjectAccess(
        {
          workspaceId,
          projectId: projectDoc._id,
          userId: user._id,
          workspaceRole,
          userTeamIds,
          teamRolesMap,
        },
        { requireWrite: true }
      );

      const updatedProj = await updateProject({
        workspaceId,
        projectId: projectDoc._id,
        user,
        workspaceRole,
        userTeamIds,
        teamRolesMap,
        payload: { status: rec.proposedPayload?.status || 'at_risk' },
        meta,
      });
      executedEntityId = updatedProj.id;
    } else if (rec.actionType === 'archive_inactive_project') {
      const archived = await archiveOrRestoreProject({
        workspaceId,
        projectId: rec.targetEntityId,
        user,
        workspaceRole,
        userTeamIds,
        teamRolesMap,
        archive: true,
        meta,
      });
      executedEntityId = archived.id;
    } else {
      throw new BadRequestError(`Unsupported AI recommendation action type: ${rec.actionType}`);
    }

    rec.status = 'executed';
    rec.reviewedBy = user._id;
    rec.reviewedAt = new Date();
    rec.reviewComment = reviewComment;
    rec.executedEntityId = executedEntityId;
    await rec.save();

    await Promise.all([
      recordAuditLog({
        workspaceId,
        actorId: user._id,
        category: 'ai_recommendation',
        action: 'ai.recommendation_approved',
        outcome: 'success',
        targetType: 'ai_recommendation',
        targetId: rec._id,
        details: {
          actionType: rec.actionType,
          executedEntityId,
          reviewComment,
        },
        ipAddress: meta.ipAddress,
        requestId: meta.requestId,
      }),
      rec.requestedBy && rec.requestedBy.toString() !== user._id.toString()
        ? createNotification({
            workspaceId,
            recipientId: rec.requestedBy,
            actorId: user._id,
            type: 'ai_recommendation',
            title: `AI Recommendation Executed: ${rec.title}`,
            message: `${user.name} approved and executed this AI recommendation.`,
            entityType: 'ai_recommendation',
            entityId: rec._id,
          })
        : Promise.resolve(),
    ]);

    const populated = await AIRecommendation.findById(rec._id)
      .populate('reviewedBy', 'name email')
      .lean();
    return { recommendation: serializeRecommendation(populated) };
  } catch (error) {
    rec.status = 'failed';
    rec.reviewedBy = user._id;
    rec.reviewedAt = new Date();
    rec.reviewComment = reviewComment;
    rec.executionError = String(error.message || 'Execution failed').slice(0, 400);
    await rec.save();

    await recordAuditLog({
      workspaceId,
      actorId: user._id,
      category: 'ai_recommendation',
      action: 'ai.recommendation_failed',
      outcome: 'failure',
      targetType: 'ai_recommendation',
      targetId: rec._id,
      details: { error: rec.executionError },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });

    throw error;
  }
}
