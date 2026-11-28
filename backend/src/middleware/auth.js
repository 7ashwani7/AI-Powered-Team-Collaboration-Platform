import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { ForbiddenError, UnauthorizedError } from '../utils/AppError.js';
import { verifyAccessToken } from '../utils/jwt.js';

/**
 * Verifies Bearer access JWT, checks active user status, tokenVersion, and non-revoked Session.
 */
export async function authenticateJWT(req, _res, next) {
  try {
    const authHeader = req.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next(new UnauthorizedError('Missing or invalid authorization header'));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new UnauthorizedError('Authentication token is missing'));
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (err) {
      const code = err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
      return next(new UnauthorizedError('Invalid or expired access token', code));
    }

    if (decoded.type !== 'access' || !decoded.sub || !decoded.sid) {
      return next(new UnauthorizedError('Invalid token payload', 'INVALID_TOKEN'));
    }

    const [user, session] = await Promise.all([
      User.findById(decoded.sub),
      Session.findOne({
        _id: decoded.sid,
        userId: decoded.sub,
        isRevoked: false,
        expiresAt: { $gt: new Date() },
      }).lean(),
    ]);

    if (!user || user.accountStatus !== 'active') {
      return next(new UnauthorizedError('Account not found or inactive', 'ACCOUNT_INACTIVE'));
    }

    if (user.tokenVersion !== decoded.tv || !session) {
      return next(new UnauthorizedError('Session has been revoked or invalidated', 'SESSION_REVOKED'));
    }

    req.user = user;
    req.sessionId = session._id.toString();
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Enforces verified email before sensitive workspace, integration, or AI actions.
 */
export function requireVerifiedEmail(req, _res, next) {
  if (!req.user?.isEmailVerified) {
    return next(
      new ForbiddenError(
        'Please verify your email address before performing this action',
        'EMAIL_NOT_VERIFIED'
      )
    );
  }
  return next();
}

/**
 * Enforces RBAC role membership against active workspaceRole (set in Phase 07) or explicit role resolver.
 */
export function requireRoles(...allowedRoles) {
  return (req, _res, next) => {
    const effectiveRole = req.workspaceRole || req.userRole || null;
    if (!effectiveRole || !allowedRoles.includes(effectiveRole)) {
      return next(
        new ForbiddenError(
          'Insufficient role permissions to access this resource',
          'INSUFFICIENT_ROLE'
        )
      );
    }
    return next();
  };
}
