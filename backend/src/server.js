import http from 'node:http';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';
import { initSocketServer } from './sockets/socketServer.js';

async function bootstrap() {
  const app = createApp();
  const server = http.createServer(app);
  const io = initSocketServer(server);

  if (env.MONGODB_URI) {
    try {
      await connectDB(env.MONGODB_URI);
    } catch (error) {
      if (env.NODE_ENV === 'production') {
        process.exit(1);
      }
      logger.warn('Starting server without active MongoDB connection in development mode', {
        reason: error.message,
      });
    }
  }

  server.listen(env.PORT, () => {
    logger.info('Backend server listening', {
      port: env.PORT,
      environment: env.NODE_ENV,
    });
  });

  async function shutdown(signal) {
    logger.info('Graceful shutdown initiated', { signal });
    io.close();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap();
