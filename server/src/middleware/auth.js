import jwt from 'jsonwebtoken';
import { ApiError } from '../utils/ApiError.js';
import { User } from '../models/User.js';
import { env } from '../config/env.js';

export const COOKIE_NAME = 'releaselens_token';

const isProduction = env.NODE_ENV === 'production';

export const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: isProduction,
  path: '/',
  maxAge: 12 * 60 * 60 * 1000
};

export function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, env.JWT_SECRET, {
    expiresIn: '12h'
  });
}

export function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, cookieOptions);
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: undefined });
}

export function requireAuth(req, _res, next) {
  const token = req.cookies?.[COOKIE_NAME];

  if (!token) {
    return next(ApiError.unauthorized('Sign in to continue.'));
  }

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch {
    return next(ApiError.unauthorized('Your session is invalid or has expired. Sign in again.'));
  }

  User.findById(payload.sub)
    .select('+passwordHash')
    .then((user) => {
      if (!user) {
        return next(ApiError.unauthorized('Your session is no longer valid. Sign in again.'));
      }
      req.user = user;
      next();
    })
    .catch(() => next(ApiError.databaseUnavailable()));
}

export function optionalAuth(req, _res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    req.user = null;
    return next();
  }
  return requireAuth(req, _res, next);
}
