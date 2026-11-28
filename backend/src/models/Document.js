import mongoose from 'mongoose';

const aclEntrySchema = new mongoose.Schema(
  {
    subjectType: { type: String, enum: ['user', 'team'], required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
    access: { type: String, enum: ['view', 'comment', 'edit', 'manage'], required: true },
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    folderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Folders',
      default: null,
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
      required: [true, 'Document title is required'],
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    content: {
      type: String,
      default: '',
      maxlength: 500000,
    },
    tags: {
      type: [{ type: String, trim: true, lowercase: true, maxlength: 32 }],
      default: [],
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    lastEditedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    currentVersion: {
      type: Number,
      default: 1,
      min: 1,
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
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

documentSchema.index({ workspaceId: 1, folderId: 1, isArchived: 1, updatedAt: -1 });
documentSchema.index({ workspaceId: 1, projectId: 1, isArchived: 1 });
documentSchema.index({ workspaceId: 1, 'permissions.scope': 1 });
documentSchema.index({ workspaceId: 1, 'permissions.acl.subjectId': 1 });
documentSchema.index({ title: 'text', content: 'text', tags: 'text' });

export const DocumentModel = mongoose.model('Documents', documentSchema);
