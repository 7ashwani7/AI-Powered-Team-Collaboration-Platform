import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    avatarUrl: {
      type: String,
      default: '',
      trim: true,
    },
    jobTitle: {
      type: String,
      default: '',
      trim: true,
      maxlength: [100, 'Job title cannot exceed 100 characters'],
    },
    accountStatus: {
      type: String,
      enum: ['active', 'suspended', 'deleted'],
      default: 'active',
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationTokenHash: {
      type: String,
      select: false,
      default: null,
    },
    emailVerificationExpiresAt: {
      type: Date,
      select: false,
      default: null,
    },
    passwordResetTokenHash: {
      type: String,
      select: false,
      default: null,
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false,
      default: null,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    preferences: {
      theme: {
        type: String,
        enum: ['system', 'light', 'dark'],
        default: 'system',
      },
      notifications: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
        taskAssigned: { type: Boolean, default: true },
        mentions: { type: Boolean, default: true },
        deadlines: { type: Boolean, default: true },
        meetings: { type: Boolean, default: true },
        aiRecommendations: { type: Boolean, default: true },
      },
    },
    lastActiveWorkspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      default: null,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ accountStatus: 1 });

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    avatarUrl: this.avatarUrl,
    jobTitle: this.jobTitle,
    accountStatus: this.accountStatus,
    isEmailVerified: this.isEmailVerified,
    preferences: this.preferences,
    lastActiveWorkspaceId: this.lastActiveWorkspaceId ? this.lastActiveWorkspaceId.toString() : null,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('Users', userSchema);
