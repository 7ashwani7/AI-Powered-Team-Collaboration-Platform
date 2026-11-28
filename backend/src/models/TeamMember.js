import mongoose from 'mongoose';

const teamMemberSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Teams',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    role: {
      type: String,
      enum: ['team_lead', 'team_member', 'team_observer'],
      default: 'team_member',
      required: true,
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
  },
  { timestamps: true }
);

teamMemberSchema.index({ workspaceId: 1, teamId: 1, userId: 1 }, { unique: true });
teamMemberSchema.index({ workspaceId: 1, userId: 1, role: 1 });
teamMemberSchema.index({ workspaceId: 1, teamId: 1, role: 1 });

export const TeamMember = mongoose.model('TeamMembers', teamMemberSchema);
