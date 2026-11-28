import { ActivityLog } from '../models/ActivityLog.js';
import { logger } from '../config/logger.js';

export async function recordActivity({
  workspaceId,
  actorId = null,
  teamId = null,
  projectId = null,
  entityType,
  entityId,
  action,
  summary,
  metadata = {},
}) {
  try {
    return await ActivityLog.create({
      workspaceId,
      actorId,
      teamId,
      projectId,
      entityType,
      entityId,
      action,
      summary: String(summary).slice(0, 300),
      metadata,
    });
  } catch (error) {
    logger.error('Failed to persist ActivityLog', { action, error: error.message });
    return null;
  }
}

export async function listActivityLogs({ workspaceId, teamId = null, projectId = null, limit = 25, skip = 0 }) {
  const filter = { workspaceId };
  if (teamId) filter.teamId = teamId;
  if (projectId) filter.projectId = projectId;

  const [items, total] = await Promise.all([
    ActivityLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('actorId', 'name email avatarUrl jobTitle')
      .lean(),
    ActivityLog.countDocuments(filter),
  ]);

  return {
    items: items.map((entry) => ({
      id: entry._id.toString(),
      entityType: entry.entityType,
      entityId: entry.entityId.toString(),
      action: entry.action,
      summary: entry.summary,
      metadata: entry.metadata || {},
      teamId: entry.teamId ? entry.teamId.toString() : null,
      projectId: entry.projectId ? entry.projectId.toString() : null,
      actor: entry.actorId
        ? {
            id: entry.actorId._id.toString(),
            name: entry.actorId.name,
            email: entry.actorId.email,
            avatarUrl: entry.actorId.avatarUrl || '',
          }
        : null,
      createdAt: entry.createdAt,
    })),
    total,
  };
}
