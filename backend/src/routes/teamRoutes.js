import { Router } from 'express';
import { authenticateJWT, requireVerifiedEmail } from '../middleware/auth.js';
import { requireWorkspaceContext } from '../middleware/workspace.js';
import { validateRequest } from '../middleware/validate.js';
import * as teamController from '../controllers/teamController.js';
import {
  addTeamMemberSchema,
  createTeamSchema,
  removeTeamMemberSchema,
  teamIdParamSchema,
  updateTeamMemberRoleSchema,
  updateTeamSchema,
} from '../validators/teamValidators.js';

const router = Router();

router.use(authenticateJWT, requireWorkspaceContext);

router.get('/', teamController.listTeams);
router.post(
  '/',
  requireVerifiedEmail,
  validateRequest(createTeamSchema),
  teamController.createTeam
);
router.get('/:teamId', validateRequest(teamIdParamSchema), teamController.getTeamOverview);
router.patch('/:teamId', validateRequest(updateTeamSchema), teamController.updateTeam);
router.post(
  '/:teamId/members',
  validateRequest(addTeamMemberSchema),
  teamController.addTeamMember
);
router.patch(
  '/:teamId/members/:userId',
  validateRequest(updateTeamMemberRoleSchema),
  teamController.updateTeamMemberRole
);
router.delete(
  '/:teamId/members/:userId',
  validateRequest(removeTeamMemberSchema),
  teamController.removeTeamMember
);

export default router;
