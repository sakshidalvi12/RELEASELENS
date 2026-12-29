import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';
import { parseBody } from '../validators/index.js';
import { registerSchema, loginSchema, updateProfileSchema } from '../validators/index.js';
import { setAuthCookie, clearAuthCookie, signToken } from '../middleware/auth.js';

async function logActivity(user, action, description) {
  await ActivityLog.create({
    user: user._id,
    project: null,
    action,
    entityType: 'user',
    entityId: user._id,
    description,
    timestamp: new Date()
  });
}

export async function register(req, res) {
  const data = parseBody(registerSchema, req.body);

  const existing = await User.findOne({ email: data.email }).select('_id');
  if (existing) {
    throw ApiError.conflict('An account with that email already exists.', 'DUPLICATE_EMAIL');
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  const user = await User.create({
    name: data.name,
    email: data.email,
    passwordHash,
    role: 'user'
  });

  await logActivity(user, 'user.registered', `${user.name} created an account.`);

  setAuthCookie(res, signToken(user));
  return res.status(201).json({ data: user.toSafeObject() });
}

export async function login(req, res) {
  const data = parseBody(loginSchema, req.body);

  const user = await User.findOne({ email: data.email }).select('+passwordHash');
  if (!user) {
    throw ApiError.unauthorized('Email or password is incorrect.');
  }

  const valid = await bcrypt.compare(data.password, user.passwordHash);
  if (!valid) {
    throw ApiError.unauthorized('Email or password is incorrect.');
  }

  await logActivity(user, 'user.signed_in', `${user.name} signed in.`);
  setAuthCookie(res, signToken(user));
  return res.json({ data: user.toSafeObject() });
}

export async function logout(req, res) {
  if (req.user) {
    await logActivity(req.user, 'user.signed_out', `${req.user.name} signed out.`);
  }
  clearAuthCookie(res);
  return res.json({ data: { message: 'Signed out.' } });
}

export async function me(req, res) {
  if (!req.user) {
    throw ApiError.unauthorized('Sign in to continue.');
  }
  return res.json({ data: req.user.toSafeObject() });
}

export async function updateProfile(req, res) {
  if (!req.user) throw ApiError.unauthorized('Sign in to continue.');

  const data = parseBody(updateProfileSchema, req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');

  if (!user) throw ApiError.notFound('Account not found.');

  if (data.newPassword) {
    if (!data.currentPassword) {
      throw ApiError.badRequest('currentPassword is required to change the password.');
    }
    const valid = await bcrypt.compare(data.currentPassword, user.passwordHash);
    if (!valid) {
      throw ApiError.unauthorized('The current password is incorrect.');
    }
    user.passwordHash = await bcrypt.hash(data.newPassword, 10);
  }

  if (data.name) {
    user.name = data.name;
  }

  await user.save();
  await logActivity(user, 'user.profile_updated', `${user.name} updated their profile.`);

  setAuthCookie(res, signToken(user));
  return res.json({ data: user.toSafeObject() });
}

export const authController = { register, login, logout, me, updateProfile };
