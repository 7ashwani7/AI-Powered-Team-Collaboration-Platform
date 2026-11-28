import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
      minlength: [2, 'Team name must be at least 2 characters'],
      maxlength: [100, 'Team name cannot exceed 100 characters'],
    },
    code: {
      type: String,
      required: [true, 'Team code is required'],
      uppercase: true,
      trim: true,
      match: [/^[A-Z0-9_-]{2,16}$/, 'Team code must be 2-16 uppercase letters, digits, _ or -'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    department: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    memberCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

teamSchema.index({ workspaceId: 1, code: 1 }, { unique: true });
teamSchema.index({ workspaceId: 1, name: 1 }, { unique: true });
teamSchema.index({ workspaceId: 1, isArchived: 1, department: 1, name: 1 });
teamSchema.index({ name: 'text', code: 'text', department: 'text' });

export const Team = mongoose.model('Teams', teamSchema);
