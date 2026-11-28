import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      default: null,
    },
    type: {
      type: String,
      enum: [
        'task_assigned',
        'task_updated',
        'comment_mention',
        'deadline_reminder',
        'project_updated',
        'meeting_invite',
        'meeting_reminder',
        'team_invite',
        'ai_recommendation',
        'integration_alert',
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: true,
      maxlength: 500,
    },
    entityType: {
      type: String,
      enum: [
        'task',
        'project',
        'meeting',
        'document',
        'team',
        'workspace',
        'ai_recommendation',
        'integration',
      ],
      required: true,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

notificationSchema.index({ workspaceId: 1, recipientId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model('Notifications', notificationSchema);
