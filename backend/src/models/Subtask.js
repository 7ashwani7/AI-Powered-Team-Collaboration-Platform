import mongoose from 'mongoose';

const subtaskSchema = new mongoose.Schema(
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
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tasks',
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Subtask title is required'],
      trim: true,
      minlength: [1, 'Subtask title cannot be empty'],
      maxlength: [200, 'Subtask title cannot exceed 200 characters'],
    },
    isCompleted: {
      type: Boolean,
      default: false,
    },
    assigneeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      default: null,
    },
    order: {
      type: Number,
      default: 0,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
  },
  { timestamps: true }
);

subtaskSchema.index({ workspaceId: 1, taskId: 1, order: 1 });

export const Subtask = mongoose.model('Subtasks', subtaskSchema);
