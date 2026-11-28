import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: [2, 'Project name must be at least 2 characters'],
      maxlength: [140, 'Project name cannot exceed 140 characters'],
    },
    key: {
      type: String,
      required: [true, 'Project key is required'],
      uppercase: true,
      trim: true,
      match: [/^[A-Z][A-Z0-9]{1,9}$/, 'Project key must be 2-10 uppercase alphanumeric characters starting with a letter'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 5000,
    },
    status: {
      type: String,
      enum: ['planning', 'active', 'at_risk', 'on_hold', 'completed', 'archived'],
      default: 'planning',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },
    visibility: {
      type: String,
      enum: ['workspace', 'team', 'private'],
      default: 'team',
    },
    assignedTeams: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Teams' }],
      default: [],
    },
    explicitMembers: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Users' }],
      default: [],
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    startDate: {
      type: Date,
      default: null,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    taskSequence: {
      type: Number,
      default: 0,
      min: 0,
    },
    progressStats: {
      totalTasks: { type: Number, default: 0, min: 0 },
      completedTasks: { type: Number, default: 0, min: 0 },
      progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

projectSchema.index({ workspaceId: 1, key: 1 }, { unique: true });
projectSchema.index({ workspaceId: 1, status: 1, dueDate: 1 });
projectSchema.index({ workspaceId: 1, assignedTeams: 1, status: 1 });
projectSchema.index({ workspaceId: 1, lastActivityAt: -1 });

export const Project = mongoose.model('Projects', projectSchema);
