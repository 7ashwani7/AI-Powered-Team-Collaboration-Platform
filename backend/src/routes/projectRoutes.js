import { Router } from 'express';
import { authenticateJWT, requireVerifiedEmail } from '../middleware/auth.js';
import { requireWorkspaceContext } from '../middleware/workspace.js';
import { validateRequest } from '../middleware/validate.js';
import * as projectController from '../controllers/projectController.js';
import {
  assignTeamsSchema,
  createProjectSchema,
  projectIdParamSchema,
  updateProjectSchema,
} from '../validators/projectValidators.js';

const router = Router();

router.use(authenticateJWT, requireWorkspaceContext);

router.get('/', projectController.listProjects);
router.post(
  '/',
  requireVerifiedEmail,
  validateRequest(createProjectSchema),
  projectController.createProject
);
router.get('/:projectId', validateRequest(projectIdParamSchema), projectController.getProject);
router.patch('/:projectId', validateRequest(updateProjectSchema), projectController.updateProject);
router.put(
  '/:projectId/teams',
  validateRequest(assignTeamsSchema),
  projectController.assignTeams
);
router.post(
  '/:projectId/archive',
  validateRequest(projectIdParamSchema),
  projectController.archiveProject
);
router.post(
  '/:projectId/restore',
  validateRequest(projectIdParamSchema),
  projectController.restoreProject
);
router.get(
  '/:projectId/activity',
  validateRequest(projectIdParamSchema),
  projectController.getProjectActivity
);

export default router;
