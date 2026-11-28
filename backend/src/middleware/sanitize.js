/**
 * Recursively strips MongoDB query operator keys (`$` prefixes and `.` path injections)
 * in place so Express 4/5 request objects cannot smuggle NoSQL operators.
 */
function sanitizeObjectInPlace(target, depth = 0) {
  if (depth > 10 || target === null || typeof target !== 'object') {
    return;
  }

  if (Array.isArray(target)) {
    for (const item of target) {
      sanitizeObjectInPlace(item, depth + 1);
    }
    return;
  }

  for (const key of Object.keys(target)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete target[key];
      continue;
    }
    sanitizeObjectInPlace(target[key], depth + 1);
  }
}

export function sanitizeInputs(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    sanitizeObjectInPlace(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeObjectInPlace(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeObjectInPlace(req.params);
  }
  next();
}
