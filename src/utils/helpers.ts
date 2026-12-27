import { Types } from 'mongoose';
import ApiError from './ApiError';

export const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const parseObjectId = (value: string, label = 'id'): Types.ObjectId => {
  if (!Types.ObjectId.isValid(value)) {
    throw ApiError.badRequest(`Invalid ${label}`, 'INVALID_ID', { id: value });
  }
  return new Types.ObjectId(value);
};

export type Pagination = { page: number; limit: number; skip: number };

export const getPagination = (rawPage: unknown, rawLimit: unknown, maxLimit = 50): Pagination => {
  const page = Math.max(1, Number(rawPage) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number(rawLimit) || 10));
  return { page, limit, skip: (page - 1) * limit };
};

export const buildMeta = (page: number, limit: number, total: number) => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});

export const round2 = (value: number): number => Math.round(value * 100) / 100;

export const toOptionalString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};
