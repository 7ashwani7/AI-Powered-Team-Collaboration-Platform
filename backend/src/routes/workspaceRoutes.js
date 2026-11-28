import { Router } from 'express';
import { authenticateJWT, requireRoles, requireVerifiedEmail } from '../middleware/auth.js';
import { requireNonGuestMember, requireWorkspaceContext } from '../middleware/workspace.js';
import { validateRequest } from '../middleware/validate.js';
import * as workspaceController from '../controllers/workspaceController.js';
import {
  acceptInvitationSchema,
  createInvitationSchema,
  createWorkspaceSchema,
  invitationIdParamSchema,
  switchWorkspaceSchema,
  updateWorkspaceMemberSchema,
  updateWorkspaceSettingsSchema,
  userIdParamSchema,
} from '../validators/workspaceValidators.js';

const router = Router();

router.use(authenticateJWT);

// User-scoped workspace discovery, creation, switching, and invitation acceptance
router.get('/', workspaceController.listWorkspaces);
router.post(
  '/',
  requireVerifiedEmail,
  validateRequest(createWorkspaceSchema),
  workspaceController.createWorkspace
);
router.post(
  '/invitations/accept',
  validateRequest(acceptInvitationSchema),
  workspaceController.acceptInvite
);
router.post(
  '/:workspaceId/switch',
  validateRequest(switchWorkspaceSchema),
  workspaceController.switchWorkspace
);

// Active workspace context routes (via X-Workspace-Id)
router.get('/current', requireWorkspaceContext, workspaceController.getCurrentWorkspace);
router.patch(
  '/current',
  requireWorkspaceContext,
  requireRoles('owner', 'admin'),
  validateRequest(updateWorkspaceSettingsSchema),
  workspaceController.updateCurrentWorkspace
);

router.get(
  '/current/members',
  requireWorkspaceContext,
  requireNonGuestMember,
  workspaceController.listMembers
);
router.patch(
  '/current/members/:userId',
  requireWorkspaceContext,
  requireRoles('owner', 'admin'),
  validateRequest(updateWorkspaceMemberSchema),
  workspaceController.updateMember
);
router.delete(
  '/current/members/:userId',
  requireWorkspaceContext,
  requireRoles('owner', 'admin'),
  validateRequest(userIdParamSchema),
  workspaceController.removeMember
);

router.get(
  '/current/invitations',
  requireWorkspaceContext,
  requireRoles('owner', 'admin'),
  workspaceController.getInvitations
);
router.post(
  '/current/invitations',
  requireWorkspaceContext,
  requireVerifiedEmail,
  requireRoles('owner', 'admin'),
  validateRequest(createInvitationSchema),
  workspaceController.inviteMember
);
router.delete(
  '/current/invitations/:invitationId',
  requireWorkspaceContext,
  requireRoles('owner', 'admin'),
  validateRequest(invitationIdParamSchema),
  workspaceController.revokeInvite
);

export default router;
