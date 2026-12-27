import type { NextFunction, Request, Response } from 'express';

const sanitizeValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sanitizeValue);
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.')) continue;
      result[key] = sanitizeValue(nested);
    }
    return result;
  }
  return value;
};

export const sanitize = (_req: Request, _res: Response, next: NextFunction) => {
  const req = _req;
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    Object.defineProperty(req, 'query', {
      value: sanitizeValue(req.query),
      writable: true,
      configurable: true,
    });
  }
  if (req.params && typeof req.params === 'object') {
    Object.defineProperty(req, 'params', {
      value: sanitizeValue(req.params),
      writable: true,
      configurable: true,
    });
  }
  next();
};

export default sanitize;
