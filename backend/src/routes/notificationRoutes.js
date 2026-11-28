import { Router } from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { requireWorkspaceContext } from '../middleware/workspace.js';
import { validateRequest } from '../middleware/validate.js';
import * as notificationController from '../controllers/notificationController.js';
import {
  notificationIdParamSchema,
  updatePreferencesSchema,
} from '../validators/notificationValidators.js';

const router = Router();

router.use(authenticateJWT, requireWorkspaceContext);

router.get('/', notificationController.listNotifications);
router.post('/mark-all-read', notificationController.markAllRead);
router.post(
  '/:notificationId/read',
  validateRequest(notificationIdParamSchema),
  notificationController.markRead
);
router.get('/preferences', notificationController.getPreferences);
router.put(
  '/preferences',
  validateRequest(updatePreferencesSchema),
  notificationController.updatePreferences
);
router.post('/check-reminders', notificationController.checkReminders);

export default router;
