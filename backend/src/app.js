import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { requestContext } from './middleware/requestContext.js';
import { sanitizeInputs } from './middleware/sanitize.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { notFoundHandler } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import apiRouter from './routes/index.js';

/**
 * Builds and configures the Express application instance without binding a port,
 * enabling deterministic Supertest integration tests and clean server startup.
 */
export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(requestContext);
  app.use(
    helmet({
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'", ...env.CLIENT_ORIGINS, 'ws:', 'wss:'],
          frameAncestors: ["'none'"],
        },
      },
    })
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.CLIENT_ORIGINS.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );
  app.use(compression());

  // Preserve raw bytes specifically on GitHub webhook endpoint for HMAC signature verification (Phase 13)
  app.use(
    '/api/v1/integrations/github/webhooks',
    express.raw({ type: 'application/json', limit: '2mb' })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  app.use(sanitizeInputs);

  if (env.NODE_ENV !== 'test') {
    app.use('/api/v1', apiRateLimiter);
  }

  app.use('/api/v1', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp();
