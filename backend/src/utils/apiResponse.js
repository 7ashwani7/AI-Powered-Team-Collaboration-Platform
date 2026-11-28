/**
 * Emits standardized REST success payload matching ARCHITECTURE.md envelope.
 */
export function sendSuccess(res, data, { statusCode = 200, meta = null } = {}) {
  const payload = {
    success: true,
    data,
  };

  if (meta) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}

/**
 * Emits standardized REST error payload matching ARCHITECTURE.md envelope.
 */
export function sendError(
  res,
  { statusCode = 500, code = 'INTERNAL_ERROR', message = 'An error occurred', details = null, requestId = null }
) {
  const errorBody = {
    code,
    message,
  };

  if (details !== null && details !== undefined) {
    errorBody.details = details;
  }

  if (requestId) {
    errorBody.requestId = requestId;
  }

  return res.status(statusCode).json({
    success: false,
    error: errorBody,
  });
}
