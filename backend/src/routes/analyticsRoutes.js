import { Router } from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { requireWorkspaceContext } from '../middleware/workspace.js';
import * as analyticsController from '../controllers/analyticsController.js';

const router = Router();

router.use(authenticateJWT, requireWorkspaceContext);

router.get('/', analyticsController.getAnalytics);
router.get('/export', analyticsController.exportAnalytics);

export default router;
