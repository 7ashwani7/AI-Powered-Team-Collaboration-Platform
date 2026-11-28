import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';
import { sendError } from '../utils/apiResponse.js';

/**
 * Centralized Express error boundary translating domain, Mongoose, and unexpected errors
 * into normalized JSON error envelopes without leaking stack traces in production.
 */
export function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'An unexpected error occurred';
  let details = err.details || null;

  if (err.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_IDENTIFIER';
    message = `Invalid identifier format for field '${err.path}'`;
    details = null;
  } else if (err.name === 'ValidationError' && !(err instanceof AppError)) {
    statusCode = 422;
    code = 'DATABASE_VALIDATION_ERROR';
    message = 'Database validation failed';
    details = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
  } else if (err.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_RESOURCE';
    const fields = Object.keys(err.keyPattern || {});
    message = fields.length > 0 ? `Duplicate value for ${fields.join(', ')}` : 'Resource already exists';
    details = fields;
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    code = err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
    message = err.name === 'TokenExpiredError' ? 'Authentication token expired' : 'Invalid authentication token';
  }

  if (statusCode >= 500) {
    logger.error('Unhandled server error', {
      requestId: req.requestId || null,
      method: req.method,
      path: req.originalUrl,
      error: err.message,
      stack: process.env.NODE_ENV === 'production' ? undefined : err.stack,
    });
    if (process.env.NODE_ENV === 'production') {
      message = 'Internal server error';
      details = null;
    }
  }

  return sendError(res, {
    statusCode,
    code,
    message,
    details,
    requestId: req.requestId || null,
  });
}
