import mongoose from 'mongoose';

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Workspace name is required'],
      trim: true,
      minlength: [2, 'Workspace name must be at least 2 characters'],
      maxlength: [100, 'Workspace name cannot exceed 100 characters'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens'],
      maxlength: 64,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    settings: {
      timezone: { type: String, default: 'UTC', maxlength: 64 },
      allowMemberTeamCreation: { type: Boolean, default: true },
      allowLeadRepoLinking: { type: Boolean, default: true },
      aiEnabled: { type: Boolean, default: true },
      overloadTaskThreshold: { type: Number, default: 10, min: 1, max: 100 },
      inactiveProjectDays: { type: Number, default: 14, min: 3, max: 180 },
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

workspaceSchema.index({ ownerId: 1 });

export const Workspace = mongoose.model('Workspaces', workspaceSchema);
