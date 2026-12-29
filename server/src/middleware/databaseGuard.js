import { isDatabaseAvailable } from '../config/database.js';
import { ApiError } from '../utils/ApiError.js';

const ALWAYS_AVAILABLE = new Set(['/api/health', '/api/health/database']);

export function databaseGuard(req, _res, next) {
  if (ALWAYS_AVAILABLE.has(req.path)) {
    return next();
  }
  if (!req.path.startsWith('/api')) {
    return next();
  }
  if (!isDatabaseAvailable()) {
    return next(ApiError.databaseUnavailable());
  }
  return next();
}
