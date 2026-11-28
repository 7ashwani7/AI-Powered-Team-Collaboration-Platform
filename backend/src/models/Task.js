import mongoose from 'mongoose';

const attachmentSubSchema = new mongoose.Schema(
  {
    fileName: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true, max: 10485760 },
    storageKey: { type: String, required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Users', required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const taskSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Projects',
      required: true,
    },
    taskKey: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      minlength: [2, 'Task title must be at least 2 characters'],
      maxlength: [240, 'Task title cannot exceed 240 characters'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 10000,
    },
    status: {
      type: String,
      enum: ['todo', 'in_progress', 'in_review', 'blocked', 'done'],
      default: 'todo',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },
    assignees: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Users' }],
      default: [],
    },
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    dueDateChangeCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    labels: {
      type: [{ type: String, trim: true, lowercase: true, maxlength: 32 }],
      default: [],
    },
    dependencies: {
      blocks: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Tasks' }], default: [] },
      blockedBy: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Tasks' }], default: [] },
    },
    attachments: {
      type: [attachmentSubSchema],
      default: [],
    },
    sourceMeetingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Meetings',
      default: null,
    },
    boardOrder: {
      type: Number,
      default: 0,
    },
    subtaskStats: {
      total: { type: Number, default: 0, min: 0 },
      completed: { type: Number, default: 0, min: 0 },
    },
  },
  { timestamps: true }
);

taskSchema.index({ workspaceId: 1, taskKey: 1 }, { unique: true });
taskSchema.index({ workspaceId: 1, projectId: 1, status: 1, boardOrder: 1 });
taskSchema.index({ workspaceId: 1, assignees: 1, status: 1, dueDate: 1 });
taskSchema.index({ workspaceId: 1, projectId: 1, dueDate: 1 });
taskSchema.index({ workspaceId: 1, status: 1, updatedAt: -1 });

export const Task = mongoose.model('Tasks', taskSchema);
