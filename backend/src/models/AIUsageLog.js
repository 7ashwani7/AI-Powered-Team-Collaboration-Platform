import mongoose from 'mongoose';

const aiUsageLogSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    feature: {
      type: String,
      enum: [
        'workspace_assistant',
        'project_health',
        'blocker_detection',
        'risk_detection',
        'meeting_intelligence',
        'document_intelligence',
      ],
      required: true,
    },
    provider: {
      type: String,
      default: 'disabled',
    },
    model: {
      type: String,
      default: '',
    },
    promptTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    completionTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    isFallback: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['completed', 'fallback', 'failed', 'budget_exceeded'],
      default: 'completed',
    },
    latencyMs: {
      type: Number,
      default: 0,
      min: 0,
    },
    errorMessage: {
      type: String,
      default: '',
      maxlength: 500,
    },
  },
  { timestamps: true }
);

aiUsageLogSchema.index({ workspaceId: 1, createdAt: -1 });
aiUsageLogSchema.index({ workspaceId: 1, feature: 1, createdAt: -1 });

export const AIUsageLog = mongoose.model('AIUsageLogs', aiUsageLogSchema);
