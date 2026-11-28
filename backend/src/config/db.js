import mongoose from 'mongoose';
import { logger } from './logger.js';

const STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Establishes MongoDB connection through Mongoose with clean pool and timeout settings.
 */
export async function connectDB(uri) {
  if (!uri) {
    logger.warn('MONGODB_URI is not configured; skipping database connection');
    return null;
  }

  mongoose.set('strictQuery', true);

  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 25,
    });
    logger.info('MongoDB connected', {
      host: conn.connection.host,
      database: conn.connection.name,
    });
    return conn;
  } catch (error) {
    logger.error('MongoDB connection failed', { error: error.message });
    throw error;
  }
}

/**
 * Closes active Mongoose connections cleanly during shutdown or test teardown.
 */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

/**
 * Returns live database readiness state without guessing or caching stale status.
 */
export function getDbStatus() {
  const readyState = mongoose.connection.readyState;
  return {
    readyState,
    status: STATE_LABELS[readyState] || 'unknown',
    connected: readyState === 1,
    database: readyState === 1 ? mongoose.connection.name : null,
  };
}
