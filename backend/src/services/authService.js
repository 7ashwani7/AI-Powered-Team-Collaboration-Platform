import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { env } from '../config/env.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/AppError.js';
import { generateRandomToken, parseDurationMs, sha256Hash } from '../utils/crypto.js';
import { signAccessToken } from '../utils/jwt.js';
import {
  sendPasswordResetEmail,
  sendVerificationEmail,
} from '../integrations/email/emailService.js';
import { recordAuditLog } from './auditService.js';

const BCRYPT_ROUNDS = env.NODE_ENV === 'test' ? 8 : 12;
const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

async function createSessionAndTokens(user, meta = {}) {
  const refreshToken = generateRandomToken(40);
  const refreshTokenHash = sha256Hash(refreshToken);
  const refreshTtlMs = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000);

  const session = await Session.create({
    userId: user._id,
    refreshTokenHash,
    userAgent: String(meta.userAgent || 'Unknown device').slice(0, 300),
    ipAddress: String(meta.ipAddress || '').slice(0, 64),
    expiresAt: new Date(Date.now() + refreshTtlMs),
    lastUsedAt: new Date(),
  });

  const accessToken = signAccessToken({
    userId: user._id,
    sessionId: session._id,
    tokenVersion: user.tokenVersion,
  });

  return {
    accessToken,
    refreshToken,
    sessionId: session._id.toString(),
    expiresAt: session.expiresAt,
  };
}

export async function registerUser({ name, email, password, jobTitle = '' }, meta = {}) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new ConflictError('An account with this email address already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const verificationToken = generateRandomToken(32);

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    jobTitle: jobTitle.trim(),
    isEmailVerified: false,
    emailVerificationTokenHash: sha256Hash(verificationToken),
    emailVerificationExpiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
    lastLoginAt: new Date(),
  });

  await sendVerificationEmail({
    to: user.email,
    name: user.name,
    token: verificationToken,
  });

  const tokens = await createSessionAndTokens(user, meta);

  await recordAuditLog({
    actorId: user._id,
    category: 'auth',
    action: 'user.registered',
    outcome: 'success',
    targetType: 'user',
    targetId: user._id,
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });

  return {
    user: user.toSafeJSON(),
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    sessionId: tokens.sessionId,
  };
}

export async function loginUser({ email, password }, meta = {}) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    await recordAuditLog({
      category: 'auth',
      action: 'user.login_failed',
      outcome: 'failure',
      details: { reason: 'unknown_email', email: normalizedEmail },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (user.accountStatus !== 'active') {
    await recordAuditLog({
      actorId: user._id,
      category: 'auth',
      action: 'user.login_blocked',
      outcome: 'denied',
      details: { accountStatus: user.accountStatus },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });
    throw new ForbiddenError('This account is suspended or inactive', 'ACCOUNT_INACTIVE');
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash);
  if (!passwordValid) {
    await recordAuditLog({
      actorId: user._id,
      category: 'auth',
      action: 'user.login_failed',
      outcome: 'failure',
      details: { reason: 'wrong_password' },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await createSessionAndTokens(user, meta);

  await recordAuditLog({
    actorId: user._id,
    category: 'auth',
    action: 'user.login_succeeded',
    outcome: 'success',
    targetType: 'session',
    targetId: tokens.sessionId,
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });

  return {
    user: user.toSafeJSON(),
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    sessionId: tokens.sessionId,
  };
}

export async function refreshUserSession(refreshToken, meta = {}) {
  if (!refreshToken) {
    throw new UnauthorizedError('Refresh token is missing', 'MISSING_REFRESH_TOKEN');
  }

  const tokenHash = sha256Hash(refreshToken);
  const session = await Session.findOne({ refreshTokenHash: tokenHash }).select('+refreshTokenHash');

  if (!session || session.isRevoked || session.expiresAt <= new Date()) {
    throw new UnauthorizedError('Session is invalid or expired', 'INVALID_SESSION');
  }

  const user = await User.findById(session.userId);
  if (!user || user.accountStatus !== 'active') {
    session.isRevoked = true;
    await session.save();
    throw new UnauthorizedError('Account is unavailable', 'ACCOUNT_INACTIVE');
  }

  // Rotate refresh token on every use to prevent replay attacks
  const nextRefreshToken = generateRandomToken(40);
  const refreshTtlMs = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000);
  session.refreshTokenHash = sha256Hash(nextRefreshToken);
  session.lastUsedAt = new Date();
  session.expiresAt = new Date(Date.now() + refreshTtlMs);
  if (meta.userAgent) session.userAgent = String(meta.userAgent).slice(0, 300);
  if (meta.ipAddress) session.ipAddress = String(meta.ipAddress).slice(0, 64);
  await session.save();

  const accessToken = signAccessToken({
    userId: user._id,
    sessionId: session._id,
    tokenVersion: user.tokenVersion,
  });

  return {
    user: user.toSafeJSON(),
    accessToken,
    refreshToken: nextRefreshToken,
    sessionId: session._id.toString(),
  };
}

export async function logoutUser({ userId = null, sessionId = null, refreshToken = null }, meta = {}) {
  if (sessionId) {
    await Session.updateOne({ _id: sessionId, ...(userId ? { userId } : {}) }, { isRevoked: true });
  } else if (refreshToken) {
    await Session.updateOne({ refreshTokenHash: sha256Hash(refreshToken) }, { isRevoked: true });
  }

  if (userId) {
    await recordAuditLog({
      actorId: userId,
      category: 'auth',
      action: 'user.logout',
      outcome: 'success',
      targetType: 'session',
      targetId: sessionId || null,
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });
  }
}

export async function verifyEmailToken(token, meta = {}) {
  const tokenHash = sha256Hash(token);
  const user = await User.findOne({
    emailVerificationTokenHash: tokenHash,
    emailVerificationExpiresAt: { $gt: new Date() },
  }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');

  if (!user) {
    throw new BadRequestError('Email verification link is invalid or has expired', null, 'INVALID_VERIFICATION_TOKEN');
  }

  user.isEmailVerified = true;
  user.emailVerificationTokenHash = null;
  user.emailVerificationExpiresAt = null;
  await user.save();

  await recordAuditLog({
    actorId: user._id,
    category: 'auth',
    action: 'user.email_verified',
    outcome: 'success',
    targetType: 'user',
    targetId: user._id,
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });

  return user.toSafeJSON();
}

export async function resendVerification(userId, meta = {}) {
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }
  if (user.isEmailVerified) {
    throw new BadRequestError('Email address is already verified', null, 'ALREADY_VERIFIED');
  }

  const verificationToken = generateRandomToken(32);
  user.emailVerificationTokenHash = sha256Hash(verificationToken);
  user.emailVerificationExpiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);
  await user.save();

  await sendVerificationEmail({
    to: user.email,
    name: user.name,
    token: verificationToken,
  });

  await recordAuditLog({
    actorId: user._id,
    category: 'auth',
    action: 'user.verification_resent',
    outcome: 'success',
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });
}

export async function requestPasswordReset(email, meta = {}) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail, accountStatus: 'active' });

  if (!user) {
    // Non-enumerating response prevents revealing whether email is registered
    return;
  }

  const resetToken = generateRandomToken(32);
  user.passwordResetTokenHash = sha256Hash(resetToken);
  user.passwordResetExpiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
  await user.save();

  await sendPasswordResetEmail({
    to: user.email,
    name: user.name,
    token: resetToken,
  });

  await recordAuditLog({
    actorId: user._id,
    category: 'auth',
    action: 'user.password_reset_requested',
    outcome: 'success',
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });
}

export async function resetPasswordWithToken({ token, newPassword }, meta = {}) {
  const tokenHash = sha256Hash(token);
  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
    accountStatus: 'active',
  }).select('+passwordResetTokenHash +passwordResetExpiresAt');

  if (!user) {
    throw new BadRequestError('Password reset link is invalid or has expired', null, 'INVALID_RESET_TOKEN');
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  user.tokenVersion += 1;
  await user.save();

  await Session.updateMany({ userId: user._id, isRevoked: false }, { isRevoked: true });

  await recordAuditLog({
    actorId: user._id,
    category: 'auth',
    action: 'user.password_reset_completed',
    outcome: 'success',
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });
}

export async function updateCurrentUserProfile(userId, updates) {
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  if (updates.name !== undefined) user.name = updates.name.trim();
  if (updates.jobTitle !== undefined) user.jobTitle = updates.jobTitle.trim();
  if (updates.themePreference !== undefined) {
    user.preferences.theme = updates.themePreference;
  }

  await user.save();
  return user.toSafeJSON();
}

export async function changeCurrentUserPassword(
  userId,
  currentSessionId,
  { currentPassword, newPassword },
  meta = {}
) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new NotFoundError('User not found');
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new BadRequestError('Current password is incorrect', null, 'INVALID_CURRENT_PASSWORD');
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.tokenVersion += 1;
  await user.save();

  // Revoke all other sessions; rotate or reissue current session cleanly by keeping caller informed
  await Session.updateMany(
    { userId: user._id, _id: { $ne: currentSessionId }, isRevoked: false },
    { isRevoked: true }
  );

  const accessToken = signAccessToken({
    userId: user._id,
    sessionId: currentSessionId,
    tokenVersion: user.tokenVersion,
  });

  await recordAuditLog({
    actorId: user._id,
    category: 'auth',
    action: 'user.password_changed',
    outcome: 'success',
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });

  return { accessToken };
}

export async function listUserSessions(userId, currentSessionId) {
  const sessions = await Session.find({
    userId,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  })
    .sort({ lastUsedAt: -1 })
    .lean();

  return sessions.map((s) => ({
    id: s._id.toString(),
    userAgent: s.userAgent,
    ipAddress: s.ipAddress,
    lastUsedAt: s.lastUsedAt,
    createdAt: s.createdAt,
    expiresAt: s.expiresAt,
    isCurrent: s._id.toString() === String(currentSessionId),
  }));
}

export async function revokeUserSession(userId, sessionId, meta = {}) {
  const session = await Session.findOne({ _id: sessionId, userId });
  if (!session) {
    throw new NotFoundError('Session not found');
  }
  session.isRevoked = true;
  await session.save();

  await recordAuditLog({
    actorId: userId,
    category: 'auth',
    action: 'session.revoked',
    outcome: 'success',
    targetType: 'session',
    targetId: session._id,
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });
}

export async function revokeAllOtherUserSessions(userId, currentSessionId, meta = {}) {
  const result = await Session.updateMany(
    { userId, _id: { $ne: currentSessionId }, isRevoked: false },
    { isRevoked: true }
  );

  await recordAuditLog({
    actorId: userId,
    category: 'auth',
    action: 'session.revoked_all_others',
    outcome: 'success',
    details: { revokedCount: result.modifiedCount },
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });

  return { revokedCount: result.modifiedCount };
}
