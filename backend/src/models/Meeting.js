import mongoose from 'mongoose';

const agendaItemSchema = new mongoose.Schema(
  {
    topic: { type: String, required: true, trim: true, maxlength: 240 },
    durationMinutes: { type: Number, default: 10, min: 1, max: 240 },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Users', default: null },
    isCompleted: { type: Boolean, default: false },
  },
  { _id: true }
);

const participantSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'Users', required: true },
    rsvpStatus: {
      type: String,
      enum: ['invited', 'accepted', 'declined'],
      default: 'invited',
    },
    attended: { type: Boolean, default: false },
  },
  { _id: false }
);

const actionItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 240 },
    assigneeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Users', default: null },
    dueDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['open', 'converted', 'done'],
      default: 'open',
    },
    linkedTaskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tasks', default: null },
  },
  { _id: true }
);

const meetingSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Projects',
      default: null,
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Teams',
      default: null,
    },
    title: {
      type: String,
      required: [true, 'Meeting title is required'],
      trim: true,
      minlength: [2, 'Meeting title must be at least 2 characters'],
      maxlength: [200, 'Meeting title cannot exceed 200 characters'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
    scheduledAt: {
      type: Date,
      required: true,
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 5,
      max: 480,
      default: 30,
    },
    meetingUrl: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    organizerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    status: {
      type: String,
      enum: ['scheduled', 'in_progress', 'completed', 'cancelled'],
      default: 'scheduled',
    },
    agenda: {
      type: [agendaItemSchema],
      default: [],
    },
    participants: {
      type: [participantSchema],
      default: [],
    },
    actionItems: {
      type: [actionItemSchema],
      default: [],
    },
    aiSummaryStatus: {
      type: String,
      enum: ['none', 'generated', 'failed'],
      default: 'none',
    },
    reminderSentAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

meetingSchema.index({ workspaceId: 1, scheduledAt: 1, status: 1 });
meetingSchema.index({ workspaceId: 1, 'participants.userId': 1, scheduledAt: -1 });
meetingSchema.index({ workspaceId: 1, projectId: 1, scheduledAt: -1 });
meetingSchema.index({ workspaceId: 1, teamId: 1, scheduledAt: -1 });

export const Meeting = mongoose.model('Meetings', meetingSchema);
