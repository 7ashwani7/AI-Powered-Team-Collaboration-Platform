import { Router } from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { requireWorkspaceContext } from '../middleware/workspace.js';
import { getDashboard } from '../controllers/dashboardController.js';

const router = Router();

router.use(authenticateJWT, requireWorkspaceContext);
router.get('/', getDashboard);

export default router;
