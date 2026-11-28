import { Router } from 'express';
import { env } from '../config/env.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validate.js';
import { authenticateJWT, requireVerifiedEmail } from '../middleware/auth.js';
import * as authController from '../controllers/authController.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  sessionIdParamSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from '../validators/authValidators.js';

const router = Router();
const applyAuthLimit = env.NODE_ENV === 'test' ? (_req, _res, next) => next() : authRateLimiter;

router.post('/register', applyAuthLimit, validateRequest(registerSchema), authController.register);
router.post('/login', applyAuthLimit, validateRequest(loginSchema), authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authenticateJWT, authController.logout);

router.post(
  '/verify-email',
  applyAuthLimit,
  validateRequest(verifyEmailSchema),
  authController.verifyEmail
);
router.post(
  '/resend-verification',
  authenticateJWT,
  applyAuthLimit,
  authController.resendVerification
);

router.post(
  '/forgot-password',
  applyAuthLimit,
  validateRequest(forgotPasswordSchema),
  authController.forgotPassword
);
router.post(
  '/reset-password',
  applyAuthLimit,
  validateRequest(resetPasswordSchema),
  authController.resetPassword
);

router.get('/me', authenticateJWT, authController.getMe);
router.patch('/me', authenticateJWT, validateRequest(updateProfileSchema), authController.updateMe);
router.post(
  '/change-password',
  authenticateJWT,
  validateRequest(changePasswordSchema),
  authController.changePassword
);

router.get('/sessions', authenticateJWT, authController.getSessions);
router.delete('/sessions', authenticateJWT, authController.revokeOtherSessions);
router.delete(
  '/sessions/:sessionId',
  authenticateJWT,
  validateRequest(sessionIdParamSchema),
  authController.revokeSession
);

router.get(
  '/verified-status',
  authenticateJWT,
  requireVerifiedEmail,
  authController.getVerifiedAccessStatus
);

export default router;
