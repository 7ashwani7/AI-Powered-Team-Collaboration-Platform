import { env } from '../config/env.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseDurationMs } from '../utils/crypto.js';
import * as authService from '../services/authService.js';

const REFRESH_COOKIE_NAME = 'unifiedops_rt';

function getRequestMeta(req) {
  return {
    userAgent: req.get('user-agent') || 'Unknown device',
    ipAddress: req.ip || '',
    requestId: req.requestId || '',
  };
}

function setRefreshCookie(res, refreshToken) {
  const maxAge = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000);
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/v1/auth',
  });
}

export async function register(req, res, next) {
  try {
    const result = await authService.registerUser(req.body, getRequestMeta(req));
    setRefreshCookie(res, result.refreshToken);

    return sendSuccess(
      res,
      {
        user: result.user,
        accessToken: result.accessToken,
        sessionId: result.sessionId,
      },
      { statusCode: 201 }
    );
  } catch (error) {
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    const result = await authService.loginUser(req.body, getRequestMeta(req));
    setRefreshCookie(res, result.refreshToken);

    return sendSuccess(res, {
      user: result.user,
      accessToken: result.accessToken,
      sessionId: result.sessionId,
    });
  } catch (error) {
    return next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] || null;
    const result = await authService.refreshUserSession(refreshToken, getRequestMeta(req));
    setRefreshCookie(res, result.refreshToken);

    return sendSuccess(res, {
      user: result.user,
      accessToken: result.accessToken,
      sessionId: result.sessionId,
    });
  } catch (error) {
    clearRefreshCookie(res);
    return next(error);
  }
}

export async function logout(req, res, next) {
  try {
    const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] || null;
    await authService.logoutUser(
      {
        userId: req.user?._id || null,
        sessionId: req.sessionId || null,
        refreshToken,
      },
      getRequestMeta(req)
    );
    clearRefreshCookie(res);
    return sendSuccess(res, { message: 'Logged out successfully' });
  } catch (error) {
    return next(error);
  }
}

export async function verifyEmail(req, res, next) {
  try {
    const user = await authService.verifyEmailToken(req.body.token, getRequestMeta(req));
    return sendSuccess(res, { user, message: 'Email verified successfully' });
  } catch (error) {
    return next(error);
  }
}

export async function resendVerification(req, res, next) {
  try {
    await authService.resendVerification(req.user._id, getRequestMeta(req));
    return sendSuccess(res, { message: 'Verification email sent' });
  } catch (error) {
    return next(error);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    await authService.requestPasswordReset(req.body.email, getRequestMeta(req));
    return sendSuccess(res, {
      message: 'If an active account matches that email, password reset instructions have been sent.',
    });
  } catch (error) {
    return next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    await authService.resetPasswordWithToken(req.body, getRequestMeta(req));
    clearRefreshCookie(res);
    return sendSuccess(res, {
      message: 'Password has been reset successfully. Please sign in with your new password.',
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMe(req, res) {
  return sendSuccess(res, {
    user: req.user.toSafeJSON(),
    sessionId: req.sessionId,
  });
}

export async function updateMe(req, res, next) {
  try {
    const user = await authService.updateCurrentUserProfile(req.user._id, req.body);
    return sendSuccess(res, { user });
  } catch (error) {
    return next(error);
  }
}

export async function changePassword(req, res, next) {
  try {
    const result = await authService.changeCurrentUserPassword(
      req.user._id,
      req.sessionId,
      req.body,
      getRequestMeta(req)
    );
    return sendSuccess(res, {
      accessToken: result.accessToken,
      message: 'Password updated and other sessions revoked.',
    });
  } catch (error) {
    return next(error);
  }
}

export async function getSessions(req, res, next) {
  try {
    const sessions = await authService.listUserSessions(req.user._id, req.sessionId);
    return sendSuccess(res, { sessions });
  } catch (error) {
    return next(error);
  }
}

export async function revokeSession(req, res, next) {
  try {
    await authService.revokeUserSession(req.user._id, req.params.sessionId, getRequestMeta(req));
    return sendSuccess(res, { message: 'Session revoked' });
  } catch (error) {
    return next(error);
  }
}

export async function revokeOtherSessions(req, res, next) {
  try {
    const result = await authService.revokeAllOtherUserSessions(
      req.user._id,
      req.sessionId,
      getRequestMeta(req)
    );
    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function getVerifiedAccessStatus(req, res) {
  return sendSuccess(res, {
    verified: true,
    userId: req.user._id.toString(),
  });
}
