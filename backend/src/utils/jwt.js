import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signAccessToken({ userId, sessionId, tokenVersion }) {
  return jwt.sign(
    {
      sub: String(userId),
      sid: String(sessionId),
      tv: tokenVersion,
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      issuer: 'unifiedops-api',
    }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'unifiedops-api',
  });
}
