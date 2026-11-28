import mongoose from 'mongoose';

const meetingNoteSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    meetingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Meetings',
      required: true,
    },
    content: {
      type: String,
      default: '',
      maxlength: 100000,
    },
    transcript: {
      type: String,
      default: '',
      maxlength: 250000,
    },
    summary: {
      type: String,
      default: '',
      maxlength: 20000,
    },
    contributors: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Users' }],
      default: [],
    },
    lastEditedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      default: null,
    },
  },
  { timestamps: true }
);

meetingNoteSchema.index({ workspaceId: 1, meetingId: 1 }, { unique: true });

export const MeetingNote = mongoose.model('MeetingNotes', meetingNoteSchema);
