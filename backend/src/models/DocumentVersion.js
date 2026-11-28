import mongoose from 'mongoose';

const documentVersionSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspaces',
      required: true,
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Documents',
      required: true,
    },
    versionNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    titleSnapshot: {
      type: String,
      required: true,
    },
    contentSnapshot: {
      type: String,
      default: '',
    },
    editedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      required: true,
    },
    changeSummary: {
      type: String,
      default: '',
      maxlength: 300,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

documentVersionSchema.index(
  { workspaceId: 1, documentId: 1, versionNumber: -1 },
  { unique: true }
);

export const DocumentVersion = mongoose.model('DocumentVersions', documentVersionSchema);
