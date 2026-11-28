import { randomUUID } from 'node:crypto';
import { logger } from '../config/logger.js';

/**
 * Attaches a correlation requestId and logs request completion latency safely.
 */
export function requestContext(req, res, next) {
  const requestId = req.get('x-request-id') || randomUUID();
  const startedAt = Date.now();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    logger.info('HTTP request completed', {
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - startedAt,
    });
  });

  next();
}
