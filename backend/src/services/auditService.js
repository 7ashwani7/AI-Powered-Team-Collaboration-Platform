import { AuditLog } from '../models/AuditLog.js';
import { redactSensitive, logger } from '../config/logger.js';

/**
 * Records an append-only security, RBAC, or AI audit log entry without failing caller flow on secondary log errors.
 */
export async function recordAuditLog({
  workspaceId = null,
  actorId = null,
  category,
  action,
  outcome,
  targetType = null,
  targetId = null,
  details = {},
  ipAddress = '',
  requestId = '',
}) {
  try {
    return await AuditLog.create({
      workspaceId,
      actorId,
      category,
      action,
      outcome,
      targetType,
      targetId,
      details: redactSensitive(details),
      ipAddress,
      requestId,
    });
  } catch (error) {
    logger.error('Audit log persistence failed', { action, error: error.message });
    return null;
  }
}
