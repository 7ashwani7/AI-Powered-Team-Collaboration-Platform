import mongoose from 'mongoose';

const linkedRepoSchema = new mongoose.Schema(
  {
    repoId: { type: String, required: true },
    fullName: { type: String, required: true },
    defaultBranch: { type: String, default: 'main' },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Projects', required: true },
    webhookConfigured: { type: Boolean, default: false },
    lastRepoSyncAt: { type: Date, default: null },
  },
  { _id: false }
);

const integrationSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    provider: {
      type: String,
      enum: ['github'],
      required: true,
    },
    connectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    externalAccountId: {
      type: String,
      required: true,
    },
    externalUsername: {
      type: String,
      required: true,
    },
    accessTokenEncrypted: {
      type: String,
      required: true,
      select: false,
    },
    scopes: {
      type: [String],
      default: [],
    },
    webhookSecretEncrypted: {
      type: String,
      default: null,
      select: false,
    },
    status: {
      type: String,
      enum: ['active', 'revoked', 'error', 'disconnected'],
      default: 'active',
    },
    lastError: {
      type: String,
      default: '',
      maxlength: 500,
    },
    lastSyncedAt: {
      type: Date,
      default: null,
    },
    linkedRepositories: {
      type: [linkedRepoSchema],
      default: [],
    },
  },
  { timestamps: true }
);

integrationSchema.index({ workspaceId: 1, provider: 1 }, { unique: true });
integrationSchema.index({ 'linkedRepositories.fullName': 1 });

export const Integration = mongoose.model('Integrations', integrationSchema);
