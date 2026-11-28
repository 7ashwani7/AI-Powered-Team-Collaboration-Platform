import { Router } from 'express';
import { authenticateJWT, requireVerifiedEmail } from '../middleware/auth.js';
import { requireWorkspaceContext } from '../middleware/workspace.js';
import { validateRequest } from '../middleware/validate.js';
import { aiRateLimiter } from '../middleware/rateLimiter.js';
import * as aiController from '../controllers/aiController.js';
import {
  assistantQuerySchema,
  blockerAnalysisSchema,
  documentAnalysisSchema,
  meetingAnalysisSchema,
  projectIdParamSchema,
  recommendationReviewSchema,
} from '../validators/aiValidators.js';

const router = Router();

router.use(authenticateJWT, requireWorkspaceContext);

router.get('/status', aiController.getStatus);
router.get('/insights', aiController.listInsights);
router.get('/recommendations', aiController.listRecommendations);

router.post(
  '/assistant',
  requireVerifiedEmail,
  aiRateLimiter,
  validateRequest(assistantQuerySchema),
  aiController.askAssistant
);

router.post(
  '/projects/:projectId/health',
  requireVerifiedEmail,
  aiRateLimiter,
  validateRequest(projectIdParamSchema),
  aiController.analyzeProjectHealth
);

router.post(
  '/blockers',
  requireVerifiedEmail,
  aiRateLimiter,
  validateRequest(blockerAnalysisSchema),
  aiController.detectBlockers
);

router.post('/risks', requireVerifiedEmail, aiRateLimiter, aiController.detectRisks);

router.post(
  '/meetings/:meetingId/analyze',
  requireVerifiedEmail,
  aiRateLimiter,
  validateRequest(meetingAnalysisSchema),
  aiController.analyzeMeeting
);

router.post(
  '/documents/:documentId/analyze',
  requireVerifiedEmail,
  aiRateLimiter,
  validateRequest(documentAnalysisSchema),
  aiController.analyzeDocument
);

router.post(
  '/recommendations/:recommendationId/review',
  requireVerifiedEmail,
  validateRequest(recommendationReviewSchema),
  aiController.reviewRecommendation
);

export default router;
