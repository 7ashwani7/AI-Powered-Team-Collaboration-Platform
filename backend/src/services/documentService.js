import { Folder } from '../models/Folder.js';
import { DocumentModel } from '../models/Document.js';
import { DocumentVersion } from '../models/DocumentVersion.js';
import { Team } from '../models/Team.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { recordActivity } from './activityService.js';
import { recordAuditLog } from './auditService.js';

const ACCESS_RANK = {
  view: 1,
  comment: 2,
  edit: 3,
  manage: 4,
};

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Computes effective document access level ('view'|'comment'|'edit'|'manage'|null)
 * strictly enforcing owner, workspace admin, team scope, and explicit user/team ACLs.
 */
export function getEffectiveDocumentAccess(doc, { userId, workspaceRole, userTeamIds = [], teamRolesMap = {} }) {
  if (!doc) return null;
  if (workspaceRole === 'owner' || workspaceRole === 'admin') return 'manage';

  const uid = String(userId);
  if (doc.ownerId?.toString() === uid) return 'manage';

  let highest = 0;
  let highestLabel = null;
  const teamIdSet = new Set((userTeamIds || []).map(String));

  for (const entry of doc.permissions?.acl || []) {
    const matches =
      (entry.subjectType === 'user' && entry.subjectId?.toString() === uid) ||
      (entry.subjectType === 'team' && teamIdSet.has(entry.subjectId?.toString()));

    if (matches && (ACCESS_RANK[entry.access] || 0) > highest) {
      highest = ACCESS_RANK[entry.access];
      highestLabel = entry.access;
    }
  }

  if (workspaceRole === 'guest') {
    return highestLabel;
  }

  const scope = doc.permissions?.scope || 'workspace';
  if (scope === 'workspace' && ACCESS_RANK.edit > highest) {
    highest = ACCESS_RANK.edit;
    highestLabel = 'edit';
  } else if (scope === 'team' && doc.teamId && teamIdSet.has(doc.teamId.toString())) {
    const teamRole = teamRolesMap?.[doc.teamId.toString()];
    const teamAccess = teamRole === 'team_observer' ? 'view' : 'edit';
    if (ACCESS_RANK[teamAccess] > highest) {
      highest = ACCESS_RANK[teamAccess];
      highestLabel = teamAccess;
    }
  }

  return highestLabel;
}

export function hasDocumentAccessLevel(effectiveAccess, requiredLevel = 'view') {
  if (!effectiveAccess) return false;
  return (ACCESS_RANK[effectiveAccess] || 0) >= (ACCESS_RANK[requiredLevel] || 1);
}

/**
 * MongoDB filter matching documents a user might access (still verified via getEffectiveDocumentAccess).
 */
export function buildAccessibleDocumentFilter({ workspaceId, userId, workspaceRole, userTeamIds = [] }) {
  const base = { workspaceId, isArchived: false };
  if (workspaceRole === 'owner' || workspaceRole === 'admin') return base;

  const aclSubjects = [userId, ...(userTeamIds || [])];
  if (workspaceRole === 'guest') {
    return {
      ...base,
      $or: [{ ownerId: userId }, { 'permissions.acl.subjectId': { $in: aclSubjects } }],
    };
  }

  return {
    ...base,
    $or: [
      { ownerId: userId },
      { 'permissions.scope': 'workspace' },
      ...(userTeamIds?.length > 0 ? [{ 'permissions.scope': 'team', teamId: { $in: userTeamIds } }] : []),
      { 'permissions.acl.subjectId': { $in: aclSubjects } },
    ],
  };
}

function serializeDocument(doc, effectiveAccess, includeContent = false) {
  return {
    id: doc._id.toString(),
    title: doc.title,
    ...(includeContent ? { content: doc.content || '' } : {}),
    folderId: doc.folderId ? doc.folderId.toString() : null,
    projectId: doc.projectId?._id
      ? doc.projectId._id.toString()
      : doc.projectId
        ? doc.projectId.toString()
        : null,
    project: doc.projectId?._id
      ? { id: doc.projectId._id.toString(), name: doc.projectId.name, key: doc.projectId.key }
      : null,
    teamId: doc.teamId ? doc.teamId.toString() : null,
    tags: doc.tags || [],
    ownerId: doc.ownerId?._id ? doc.ownerId._id.toString() : doc.ownerId?.toString(),
    owner: doc.ownerId?._id
      ? { id: doc.ownerId._id.toString(), name: doc.ownerId.name, email: doc.ownerId.email }
      : undefined,
    lastEditedBy: doc.lastEditedBy?._id
      ? { id: doc.lastEditedBy._id.toString(), name: doc.lastEditedBy.name }
      : undefined,
    currentVersion: doc.currentVersion || 1,
    permissions: doc.permissions || { scope: 'workspace', acl: [] },
    effectiveAccess,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function listFolders({ workspaceId, parentFolderId = null }) {
  const filter = {
    workspaceId,
    parentFolderId: parentFolderId || null,
  };

  const folders = await Folder.find(filter).sort({ name: 1 }).lean();
  return folders.map((f) => ({
    id: f._id.toString(),
    name: f.name,
    parentFolderId: f.parentFolderId ? f.parentFolderId.toString() : null,
    ancestors: (f.ancestors || []).map((a) => a.toString()),
    projectId: f.projectId ? f.projectId.toString() : null,
    teamId: f.teamId ? f.teamId.toString() : null,
    createdAt: f.createdAt,
  }));
}

export async function createFolder({ workspaceId, user, workspaceRole, payload }) {
  if (workspaceRole === 'guest') {
    throw new ForbiddenError('Guest members cannot create folders');
  }

  let ancestors = [];
  if (payload.parentFolderId) {
    const parent = await Folder.findOne({ _id: payload.parentFolderId, workspaceId }).lean();
    if (!parent) throw new NotFoundError('Parent folder not found in this workspace');
    ancestors = [...(parent.ancestors || []), parent._id];
  }

  const existing = await Folder.findOne({
    workspaceId,
    parentFolderId: payload.parentFolderId || null,
    name: payload.name.trim(),
  }).lean();
  if (existing) {
    throw new ConflictError('A folder with this name already exists in this location');
  }

  const folder = await Folder.create({
    workspaceId,
    name: payload.name.trim(),
    parentFolderId: payload.parentFolderId || null,
    ancestors,
    projectId: payload.projectId || null,
    teamId: payload.teamId || null,
    ownerId: user._id,
  });

  return {
    id: folder._id.toString(),
    name: folder.name,
    parentFolderId: folder.parentFolderId ? folder.parentFolderId.toString() : null,
    ancestors: folder.ancestors.map((a) => a.toString()),
  };
}

export async function updateFolder({ workspaceId, folderId, workspaceRole, payload }) {
  if (workspaceRole === 'guest') {
    throw new ForbiddenError('Guest members cannot modify folders');
  }

  const folder = await Folder.findOne({ _id: folderId, workspaceId });
  if (!folder) throw new NotFoundError('Folder not found');

  if (payload.parentFolderId !== undefined) {
    if (payload.parentFolderId === String(folderId)) {
      throw new BadRequestError('A folder cannot be its own parent');
    }
    if (payload.parentFolderId) {
      const targetParent = await Folder.findOne({ _id: payload.parentFolderId, workspaceId }).lean();
      if (!targetParent) throw new NotFoundError('Target parent folder not found');
      if (targetParent.ancestors?.some((a) => a.toString() === String(folderId))) {
        throw new BadRequestError('Cannot move folder inside its own descendant');
      }
      folder.parentFolderId = targetParent._id;
      folder.ancestors = [...(targetParent.ancestors || []), targetParent._id];
    } else {
      folder.parentFolderId = null;
      folder.ancestors = [];
    }
  }

  if (payload.name !== undefined) {
    folder.name = payload.name.trim();
  }

  await folder.save();
  return {
    id: folder._id.toString(),
    name: folder.name,
    parentFolderId: folder.parentFolderId ? folder.parentFolderId.toString() : null,
  };
}

export async function deleteFolder({ workspaceId, folderId, workspaceRole }) {
  if (workspaceRole === 'guest') {
    throw new ForbiddenError('Guest members cannot delete folders');
  }

  const folder = await Folder.findOne({ _id: folderId, workspaceId });
  if (!folder) throw new NotFoundError('Folder not found');

  const [childFolderCount, docCount] = await Promise.all([
    Folder.countDocuments({ workspaceId, parentFolderId: folder._id }),
    DocumentModel.countDocuments({ workspaceId, folderId: folder._id, isArchived: false }),
  ]);

  if (childFolderCount > 0 || docCount > 0) {
    throw new BadRequestError('Empty subfolders and documents before deleting this folder');
  }

  await Folder.deleteOne({ _id: folder._id, workspaceId });
}

export async function listDocuments({
  workspaceId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  query = {},
}) {
  const { page, limit, skip, search } = parsePagination(query, {
    defaultSortBy: 'updatedAt',
    allowedSortFields: ['updatedAt', 'title', 'createdAt'],
  });

  const filter = buildAccessibleDocumentFilter({
    workspaceId,
    userId: user._id,
    workspaceRole,
    userTeamIds,
  });

  if (query.folderId === 'root') {
    filter.folderId = null;
  } else if (query.folderId && /^[0-9a-fA-F]{24}$/.test(query.folderId)) {
    filter.folderId = query.folderId;
  }

  if (query.projectId && /^[0-9a-fA-F]{24}$/.test(query.projectId)) {
    filter.projectId = query.projectId;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ title: regex }, { content: regex }, { tags: regex }] },
    ];
  }

  const [docs, total] = await Promise.all([
    DocumentModel.find(filter)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('ownerId', 'name email')
      .populate('lastEditedBy', 'name')
      .populate('projectId', 'name key')
      .lean(),
    DocumentModel.countDocuments(filter),
  ]);

  const authorizedDocs = [];
  for (const doc of docs) {
    const access = getEffectiveDocumentAccess(doc, {
      userId: user._id,
      workspaceRole,
      userTeamIds,
      teamRolesMap,
    });
    if (hasDocumentAccessLevel(access, 'view')) {
      authorizedDocs.push(serializeDocument(doc, access, false));
    }
  }

  return {
    documents: authorizedDocs,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function createDocument({ workspaceId, user, workspaceRole, payload, meta = {} }) {
  if (workspaceRole === 'guest') {
    throw new ForbiddenError('Guest members cannot create documents');
  }

  if (payload.folderId) {
    const folder = await Folder.findOne({ _id: payload.folderId, workspaceId }).lean();
    if (!folder) throw new BadRequestError('Folder not found in this workspace');
  }
  if (payload.teamId) {
    const team = await Team.findOne({ _id: payload.teamId, workspaceId }).lean();
    if (!team) throw new BadRequestError('Team not found in this workspace');
  }

  const doc = await DocumentModel.create({
    workspaceId,
    folderId: payload.folderId || null,
    projectId: payload.projectId || null,
    teamId: payload.teamId || null,
    title: payload.title.trim(),
    content: payload.content || '',
    tags: [...new Set((payload.tags || []).map((t) => t.trim().toLowerCase()))],
    ownerId: user._id,
    lastEditedBy: user._id,
    currentVersion: 1,
    permissions: payload.permissions || { scope: 'workspace', acl: [] },
  });

  await DocumentVersion.create({
    workspaceId,
    documentId: doc._id,
    versionNumber: 1,
    titleSnapshot: doc.title,
    contentSnapshot: doc.content,
    editedBy: user._id,
    changeSummary: 'Initial version',
  });

  await Promise.all([
    recordActivity({
      workspaceId,
      actorId: user._id,
      projectId: doc.projectId,
      teamId: doc.teamId,
      entityType: 'document',
      entityId: doc._id,
      action: 'document.created',
      summary: `${user.name} created document "${doc.title}"`,
    }),
    recordAuditLog({
      workspaceId,
      actorId: user._id,
      category: 'document_acl',
      action: 'document.created',
      outcome: 'success',
      targetType: 'document',
      targetId: doc._id,
      details: { scope: doc.permissions.scope },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    }),
  ]);

  return serializeDocument(doc.toObject(), 'manage', true);
}

export async function getDocumentDetails({
  workspaceId,
  documentId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
}) {
  const doc = await DocumentModel.findOne({ _id: documentId, workspaceId, isArchived: false })
    .populate('ownerId', 'name email')
    .populate('lastEditedBy', 'name')
    .populate('projectId', 'name key')
    .lean();

  if (!doc) throw new NotFoundError('Document not found in this workspace');

  const access = getEffectiveDocumentAccess(doc, {
    userId: user._id,
    workspaceRole,
    userTeamIds,
    teamRolesMap,
  });
  if (!hasDocumentAccessLevel(access, 'view')) {
    throw new ForbiddenError('You do not have permission to view this document');
  }

  const versions = await DocumentVersion.find({ workspaceId, documentId: doc._id })
    .sort({ versionNumber: -1 })
    .limit(30)
    .populate('editedBy', 'name email')
    .lean();

  return {
    document: serializeDocument(doc, access, true),
    versions: versions.map((v) => ({
      id: v._id.toString(),
      versionNumber: v.versionNumber,
      titleSnapshot: v.titleSnapshot,
      contentSnapshot: v.contentSnapshot,
      changeSummary: v.changeSummary,
      editedBy: v.editedBy ? { id: v.editedBy._id.toString(), name: v.editedBy.name } : null,
      createdAt: v.createdAt,
    })),
  };
}

export async function updateDocument({
  workspaceId,
  documentId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  payload,
}) {
  const doc = await DocumentModel.findOne({ _id: documentId, workspaceId, isArchived: false });
  if (!doc) throw new NotFoundError('Document not found');

  const access = getEffectiveDocumentAccess(doc, {
    userId: user._id,
    workspaceRole,
    userTeamIds,
    teamRolesMap,
  });
  if (!hasDocumentAccessLevel(access, 'edit')) {
    throw new ForbiddenError('You require edit permission to modify this document');
  }

  if (payload.title !== undefined) doc.title = payload.title.trim();
  if (payload.content !== undefined) doc.content = payload.content;
  if (payload.folderId !== undefined) doc.folderId = payload.folderId;
  if (payload.projectId !== undefined) doc.projectId = payload.projectId;
  if (payload.teamId !== undefined) doc.teamId = payload.teamId;
  if (payload.tags !== undefined) {
    doc.tags = [...new Set(payload.tags.map((t) => t.trim().toLowerCase()))];
  }

  doc.lastEditedBy = user._id;
  doc.currentVersion += 1;
  await doc.save();

  await DocumentVersion.create({
    workspaceId,
    documentId: doc._id,
    versionNumber: doc.currentVersion,
    titleSnapshot: doc.title,
    contentSnapshot: doc.content,
    editedBy: user._id,
    changeSummary: payload.changeSummary || `Saved version ${doc.currentVersion}`,
  });

  await recordActivity({
    workspaceId,
    actorId: user._id,
    projectId: doc.projectId,
    entityType: 'document',
    entityId: doc._id,
    action: 'document.updated',
    summary: `${user.name} updated "${doc.title}" (v${doc.currentVersion})`,
  });

  return serializeDocument(doc.toObject(), access, true);
}

export async function updateDocumentPermissions({
  workspaceId,
  documentId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  payload,
  meta = {},
}) {
  const doc = await DocumentModel.findOne({ _id: documentId, workspaceId, isArchived: false });
  if (!doc) throw new NotFoundError('Document not found');

  const access = getEffectiveDocumentAccess(doc, {
    userId: user._id,
    workspaceRole,
    userTeamIds,
    teamRolesMap,
  });
  if (!hasDocumentAccessLevel(access, 'manage')) {
    throw new ForbiddenError('Only document owners, managers, or workspace admins can change sharing permissions');
  }

  doc.permissions = {
    scope: payload.scope,
    acl: payload.acl || [],
  };
  await doc.save();

  await recordAuditLog({
    workspaceId,
    actorId: user._id,
    category: 'document_acl',
    action: 'document.permissions_updated',
    outcome: 'success',
    targetType: 'document',
    targetId: doc._id,
    details: { scope: doc.permissions.scope, aclCount: doc.permissions.acl.length },
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });

  return serializeDocument(doc.toObject(), 'manage', true);
}

export async function restoreDocumentVersion({
  workspaceId,
  documentId,
  versionNumber,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
}) {
  const doc = await DocumentModel.findOne({ _id: documentId, workspaceId, isArchived: false });
  if (!doc) throw new NotFoundError('Document not found');

  const access = getEffectiveDocumentAccess(doc, {
    userId: user._id,
    workspaceRole,
    userTeamIds,
    teamRolesMap,
  });
  if (!hasDocumentAccessLevel(access, 'edit')) {
    throw new ForbiddenError('You require edit permission to restore document versions');
  }

  const version = await DocumentVersion.findOne({
    workspaceId,
    documentId: doc._id,
    versionNumber,
  }).lean();
  if (!version) throw new NotFoundError(`Version v${versionNumber} not found`);

  doc.title = version.titleSnapshot;
  doc.content = version.contentSnapshot;
  doc.lastEditedBy = user._id;
  doc.currentVersion += 1;
  await doc.save();

  await DocumentVersion.create({
    workspaceId,
    documentId: doc._id,
    versionNumber: doc.currentVersion,
    titleSnapshot: doc.title,
    contentSnapshot: doc.content,
    editedBy: user._id,
    changeSummary: `Restored from v${versionNumber}`,
  });

  await recordActivity({
    workspaceId,
    actorId: user._id,
    projectId: doc.projectId,
    entityType: 'document',
    entityId: doc._id,
    action: 'document.restored',
    summary: `${user.name} restored "${doc.title}" to v${versionNumber}`,
  });

  return serializeDocument(doc.toObject(), access, true);
}

export async function deleteDocument({
  workspaceId,
  documentId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
}) {
  const doc = await DocumentModel.findOne({ _id: documentId, workspaceId });
  if (!doc) throw new NotFoundError('Document not found');

  const access = getEffectiveDocumentAccess(doc, {
    userId: user._id,
    workspaceRole,
    userTeamIds,
    teamRolesMap,
  });
  if (!hasDocumentAccessLevel(access, 'manage')) {
    throw new ForbiddenError('Only document managers or workspace admins can delete documents');
  }

  await Promise.all([
    DocumentVersion.deleteMany({ workspaceId, documentId: doc._id }),
    DocumentModel.deleteOne({ _id: doc._id, workspaceId }),
  ]);
}
