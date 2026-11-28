import { Router } from 'express';
import { authenticateJWT, requireVerifiedEmail } from '../middleware/auth.js';
import { requireWorkspaceContext } from '../middleware/workspace.js';
import { validateRequest } from '../middleware/validate.js';
import * as githubController from '../controllers/githubController.js';
import {
  linkRepositorySchema,
  linkTaskActivitySchema,
  syncRepositorySchema,
  unlinkRepositorySchema,
} from '../validators/githubValidators.js';

const router = Router();

// Public webhook & OAuth callback routes (secured via HMAC signature and signed OAuth state)
router.post('/webhooks', githubController.receiveWebhook);
router.get('/callback', githubController.callback);

// Authenticated workspace-scoped GitHub endpoints
router.get('/status', authenticateJWT, requireWorkspaceContext, githubController.getStatus);
router.get(
  '/connect',
  authenticateJWT,
  requireVerifiedEmail,
  requireWorkspaceContext,
  githubController.connect
);
router.delete(
  '/disconnect',
  authenticateJWT,
  requireWorkspaceContext,
  githubController.disconnect
);
router.get(
  '/repositories',
  authenticateJWT,
  requireWorkspaceContext,
  githubController.listRepositories
);
router.post(
  '/repositories/link',
  authenticateJWT,
  requireWorkspaceContext,
  validateRequest(linkRepositorySchema),
  githubController.linkRepository
);
router.post(
  '/repositories/unlink',
  authenticateJWT,
  requireWorkspaceContext,
  validateRequest(unlinkRepositorySchema),
  githubController.unlinkRepository
);
router.post(
  '/sync',
  authenticateJWT,
  requireWorkspaceContext,
  validateRequest(syncRepositorySchema),
  githubController.syncRepository
);
router.get('/activities', authenticateJWT, requireWorkspaceContext, githubController.listActivities);
router.post(
  '/activities/:activityId/link-task',
  authenticateJWT,
  requireWorkspaceContext,
  validateRequest(linkTaskActivitySchema),
  githubController.linkActivityToTask
);

export default router;
