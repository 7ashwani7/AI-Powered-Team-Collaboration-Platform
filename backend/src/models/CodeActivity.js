import mongoose from 'mongoose';

const codeActivitySchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    integrationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Integrations',
      required: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Projects',
      required: true,
    },
    repoFullName: {
      type: String,
      required: true,
    },
    activityType: {
      type: String,
      enum: ['commit', 'pull_request', 'branch'],
      required: true,
    },
    externalId: {
      type: String,
      required: true,
    },
    webhookDeliveryId: {
      type: String,
      default: null,
    },
    title: {
      type: String,
      required: true,
      maxlength: 500,
    },
    url: {
      type: String,
      required: true,
    },
    authorUsername: {
      type: String,
      required: true,
    },
    branchName: {
      type: String,
      default: '',
    },
    prState: {
      type: String,
      enum: ['open', 'closed', 'merged', null],
      default: null,
    },
    prNumber: {
      type: Number,
      default: null,
    },
    linkedTaskIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Tasks' }],
      default: [],
    },
    occurredAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

codeActivitySchema.index({ workspaceId: 1, projectId: 1, activityType: 1, occurredAt: -1 });
codeActivitySchema.index(
  { workspaceId: 1, repoFullName: 1, activityType: 1, externalId: 1 },
  { unique: true }
);
codeActivitySchema.index({ workspaceId: 1, linkedTaskIds: 1, occurredAt: -1 });
codeActivitySchema.index({ webhookDeliveryId: 1 }, { sparse: true });

export const CodeActivity = mongoose.model('CodeActivities', codeActivitySchema);
