import { sendSuccess } from '../utils/apiResponse.js';
import * as documentService from '../services/documentService.js';

function getMeta(req) {
  return { ipAddress: req.ip || '', requestId: req.requestId || '' };
}

function getAccessCtx(req) {
  return {
    workspaceId: req.workspaceId,
    user: req.user,
    workspaceRole: req.workspaceRole,
    userTeamIds: req.userTeamIds,
    teamRolesMap: req.teamRolesMap,
  };
}

export async function listFolders(req, res, next) {
  try {
    const folders = await documentService.listFolders({
      workspaceId: req.workspaceId,
      parentFolderId: req.query.parentFolderId || null,
    });
    return sendSuccess(res, { folders });
  } catch (error) {
    return next(error);
  }
}

export async function createFolder(req, res, next) {
  try {
    const folder = await documentService.createFolder({
      ...getAccessCtx(req),
      payload: req.body,
    });
    return sendSuccess(res, { folder }, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function updateFolder(req, res, next) {
  try {
    const folder = await documentService.updateFolder({
      ...getAccessCtx(req),
      folderId: req.params.folderId,
      payload: req.body,
    });
    return sendSuccess(res, { folder });
  } catch (error) {
    return next(error);
  }
}

export async function deleteFolder(req, res, next) {
  try {
    await documentService.deleteFolder({
      ...getAccessCtx(req),
      folderId: req.params.folderId,
    });
    return sendSuccess(res, { message: 'Folder deleted' });
  } catch (error) {
    return next(error);
  }
}

export async function listDocuments(req, res, next) {
  try {
    const result = await documentService.listDocuments({
      ...getAccessCtx(req),
      query: req.query,
    });
    return sendSuccess(res, { documents: result.documents }, { meta: result.meta });
  } catch (error) {
    return next(error);
  }
}

export async function createDocument(req, res, next) {
  try {
    const document = await documentService.createDocument({
      ...getAccessCtx(req),
      payload: req.body,
      meta: getMeta(req),
    });
    return sendSuccess(res, { document }, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function getDocument(req, res, next) {
  try {
    const result = await documentService.getDocumentDetails({
      ...getAccessCtx(req),
      documentId: req.params.documentId,
    });
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function updateDocument(req, res, next) {
  try {
    const document = await documentService.updateDocument({
      ...getAccessCtx(req),
      documentId: req.params.documentId,
      payload: req.body,
    });
    return sendSuccess(res, { document });
  } catch (error) {
    return next(error);
  }
}

export async function updatePermissions(req, res, next) {
  try {
    const document = await documentService.updateDocumentPermissions({
      ...getAccessCtx(req),
      documentId: req.params.documentId,
      payload: req.body,
      meta: getMeta(req),
    });
    return sendSuccess(res, { document });
  } catch (error) {
    return next(error);
  }
}

export async function restoreVersion(req, res, next) {
  try {
    const document = await documentService.restoreDocumentVersion({
      ...getAccessCtx(req),
      documentId: req.params.documentId,
      versionNumber: req.params.versionNumber,
    });
    return sendSuccess(res, { document });
  } catch (error) {
    return next(error);
  }
}

export async function deleteDocument(req, res, next) {
  try {
    await documentService.deleteDocument({
      ...getAccessCtx(req),
      documentId: req.params.documentId,
    });
    return sendSuccess(res, { message: 'Document deleted' });
  } catch (error) {
    return next(error);
  }
}
