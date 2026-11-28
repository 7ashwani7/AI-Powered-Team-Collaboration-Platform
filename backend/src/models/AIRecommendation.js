import mongoose from 'mongoose';

const aiRecommendationSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    insightId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AIInsights',
      default: null,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    actionType: {
      type: String,
      enum: [
        'create_task',
        'update_task_priority',
        'reassign_task',
        'update_task_due_date',
        'flag_project_at_risk',
        'archive_inactive_project',
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
      maxlength: 200,
    },
    rationale: {
      type: String,
      required: true,
      maxlength: 2000,
    },
    targetEntityType: {
      type: String,
      enum: ['project', 'task', 'meeting'],
      required: true,
    },
    targetEntityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    proposedPayload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'executed', 'failed', 'expired'],
      default: 'pending',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewComment: {
      type: String,
      default: '',
      maxlength: 500,
    },
    executedEntityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    executionError: {
      type: String,
      default: '',
    },
    expiresAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

aiRecommendationSchema.index({ workspaceId: 1, status: 1, createdAt: -1 });
aiRecommendationSchema.index({ workspaceId: 1, targetEntityType: 1, targetEntityId: 1, status: 1 });

export const AIRecommendation = mongoose.model('AIRecommendations', aiRecommendationSchema);
