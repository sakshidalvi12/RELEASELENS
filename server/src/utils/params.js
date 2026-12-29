import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';

const idSchema = /^[0-9a-fA-F]{24}$/;

export function parseObjectId(value, name = 'id') {
  if (typeof value !== 'string' || !idSchema.test(value)) {
    throw ApiError.badRequest(`${name} is not a valid identifier.`);
  }
  return new mongoose.Types.ObjectId(value);
}

export function isObjectId(value) {
  return typeof value === 'string' && idSchema.test(value);
}

export function parsePagination(query) {
  const page = Number.parseInt(query.page, 10);
  const limit = Number.parseInt(query.limit, 10);

  if (query.page !== undefined && (!Number.isInteger(page) || page < 1)) {
    throw ApiError.badRequest('page must be a positive integer.');
  }
  if (query.limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 100)) {
    throw ApiError.badRequest('limit must be an integer between 1 and 100.');
  }

  return {
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    limit: Number.isInteger(limit) && limit >= 1 && limit <= 100 ? limit : 20
  };
}

export function paginationMeta(page, limit, total) {
  return {
    page,
    limit,
    total,
    hasMore: page * limit < total
  };
}

export function searchRegex(value) {
  if (typeof value !== 'string' || value.length === 0) return null;
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escaped, 'i');
}

export function normalizeKey(value) {
  return String(value).trim().toLowerCase();
}
