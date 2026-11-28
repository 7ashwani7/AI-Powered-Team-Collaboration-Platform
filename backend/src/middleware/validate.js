import { ValidationError } from '../utils/AppError.js';

/**
 * Validates request parts (body, query, params) against Zod schemas
 * and forwards structured 422 ValidationError details on mismatch.
 */
export function validateRequest(schemas = {}) {
  return (req, _res, next) => {
    const issues = [];

    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;

      const parsed = schema.safeParse(req[part]);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          issues.push({
            location: part,
            field: issue.path.join('.'),
            message: issue.message,
          });
        }
      } else {
        req[part] = parsed.data;
      }
    }

    if (issues.length > 0) {
      return next(new ValidationError('Request validation failed', issues));
    }

    return next();
  };
}
