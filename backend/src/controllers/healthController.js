import { getDbStatus } from '../config/db.js';
import { env } from '../config/env.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function getHealth(_req, res) {
  return sendSuccess(res, {
    status: 'ok',
    service: 'collab-platform-backend',
    environment: env.NODE_ENV,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}

export function getReadiness(_req, res) {
  const db = getDbStatus();
  const statusCode = db.connected ? 200 : 503;

  return sendSuccess(
    res,
    {
      status: db.connected ? 'ready' : 'degraded',
      database: db,
      aiProvider: env.AI_PROVIDER,
      timestamp: new Date().toISOString(),
    },
    { statusCode }
  );
}
