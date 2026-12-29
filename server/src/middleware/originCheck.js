import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function checkOrigin(req, _res, next) {
  if (!STATE_CHANGING.has(req.method)) {
    return next();
  }

  if (env.NODE_ENV === 'test') {
    return next();
  }

  const origin = req.headers.origin;
  if (!origin) {
    return next();
  }

  const allowed = [env.CLIENT_URL];
  const host = req.headers.host ? `http://${req.headers.host}` : null;
  if (host) allowed.push(host);

  if (!allowed.includes(origin)) {
    return next(ApiError.forbidden('This origin is not allowed to change data.'));
  }

  return next();
}
