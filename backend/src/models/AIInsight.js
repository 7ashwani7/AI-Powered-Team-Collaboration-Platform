import mongoose from 'mongoose';

const findingSubSchema = new mongoose.Schema(
  {
    category: { type: String, required: true },
    severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    title: { type: String, required: true },
    explanation: { type: String, required: true },
    entityType: { type: String, default: '' },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
  },
  { _id: false }
);

const aiInsightSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    insightType: {
      type: String,
      enum: [
        'workspace_assistant',
        'project_health',
        'blocker_detection',
        'risk_detection',
        'meeting_summary',
        'document_intelligence',
      ],
      required: true,
    },
    scopeType: {
      type: String,
      enum: ['workspace', 'team', 'project', 'meeting', 'document'],
      required: true,
    },
    scopeId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    healthStatus: {
      type: String,
      enum: ['healthy', 'at_risk', 'critical', 'informational'],
      default: 'informational',
    },
    summary: {
      type: String,
      required: true,
      maxlength: 15000,
    },
    findings: {
      type: [findingSubSchema],
      default: [],
    },
    metricsSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    providerMeta: {
      provider: { type: String, default: 'disabled' },
      model: { type: String, default: '' },
      promptTokens: { type: Number, default: 0 },
      completionTokens: { type: Number, default: 0 },
      isFallback: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

aiInsightSchema.index({ workspaceId: 1, insightType: 1, scopeId: 1, createdAt: -1 });
aiInsightSchema.index({ workspaceId: 1, requestedBy: 1, createdAt: -1 });

export const AIInsight = mongoose.model('AIInsights', aiInsightSchema);
