import mongoose from 'mongoose';

const aclEntrySchema = new mongoose.Schema(
  {
    subjectType: { type: String, enum: ['user', 'team'], required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
    access: { type: String, enum: ['view', 'comment', 'edit', 'manage'], required: true },
  },
  { _id: false }
);

const folderSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Folder name is required'],
      trim: true,
      minlength: 1,
      maxlength: 120,
    },
    parentFolderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Folders',
      default: null,
    },
    ancestors: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Folders' }],
      default: [],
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
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    permissions: {
      scope: {
        type: String,
        enum: ['private', 'team', 'workspace', 'custom'],
        default: 'workspace',
      },
      acl: {
        type: [aclEntrySchema],
        default: [],
      },
    },
  },
  { timestamps: true }
);

folderSchema.index({ workspaceId: 1, parentFolderId: 1, name: 1 }, { unique: true });
folderSchema.index({ workspaceId: 1, ancestors: 1 });
folderSchema.index({ workspaceId: 1, projectId: 1 });

export const Folder = mongoose.model('Folders', folderSchema);
