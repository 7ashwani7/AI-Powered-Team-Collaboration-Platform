import { Router } from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { requireWorkspaceContext } from '../middleware/workspace.js';
import { validateRequest } from '../middleware/validate.js';
import * as documentController from '../controllers/documentController.js';
import {
  createDocumentSchema,
  createFolderSchema,
  documentIdParamSchema,
  folderIdParamSchema,
  restoreVersionSchema,
  updateDocumentPermissionsSchema,
  updateDocumentSchema,
  updateFolderSchema,
} from '../validators/documentValidators.js';

const router = Router();

router.use('/folders', authenticateJWT, requireWorkspaceContext);
router.use('/documents', authenticateJWT, requireWorkspaceContext);

// Folders
router.get('/folders', documentController.listFolders);
router.post('/folders', validateRequest(createFolderSchema), documentController.createFolder);
router.patch(
  '/folders/:folderId',
  validateRequest(updateFolderSchema),
  documentController.updateFolder
);
router.delete(
  '/folders/:folderId',
  validateRequest(folderIdParamSchema),
  documentController.deleteFolder
);

// Documents
router.get('/documents', documentController.listDocuments);
router.post('/documents', validateRequest(createDocumentSchema), documentController.createDocument);
router.get(
  '/documents/:documentId',
  validateRequest(documentIdParamSchema),
  documentController.getDocument
);
router.patch(
  '/documents/:documentId',
  validateRequest(updateDocumentSchema),
  documentController.updateDocument
);
router.put(
  '/documents/:documentId/permissions',
  validateRequest(updateDocumentPermissionsSchema),
  documentController.updatePermissions
);
router.post(
  '/documents/:documentId/versions/:versionNumber/restore',
  validateRequest(restoreVersionSchema),
  documentController.restoreVersion
);
router.delete(
  '/documents/:documentId',
  validateRequest(documentIdParamSchema),
  documentController.deleteDocument
);

export default router;
