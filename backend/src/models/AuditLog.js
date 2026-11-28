import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      default: null,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      default: null,
    },
    category: {
      type: String,
      enum: [
        'auth',
        'rbac',
        'workspace',
        'integration',
        'document_acl',
        'ai_query',
        'ai_recommendation',
      ],
      required: true,
    },
    action: {
      type: String,
      required: true,
      maxlength: 100,
    },
    outcome: {
      type: String,
      enum: ['success', 'denied', 'failure'],
      required: true,
    },
    targetType: {
      type: String,
      default: null,
      maxlength: 60,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    ipAddress: {
      type: String,
      default: '',
      maxlength: 64,
    },
    requestId: {
      type: String,
      default: '',
      maxlength: 120,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

auditLogSchema.index({ workspaceId: 1, createdAt: -1 });
auditLogSchema.index({ workspaceId: 1, category: 1, createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });

export const AuditLog = mongoose.model('AuditLogs', auditLogSchema);
