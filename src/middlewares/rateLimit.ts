import rateLimit from 'express-rate-limit';
import type { Request, Response } from 'express';

const limitHandler = (message: string) => (_req: Request, res: Response) => {
  res.status(429).json({
    success: false,
    message,
    error: { code: 'RATE_LIMITED' },
  });
};

export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limitHandler('Too many requests from this IP, please try again later'),
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limitHandler('Too many authentication attempts, please try again later'),
});

export const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limitHandler('Too many requests, please try again later'),
});

export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    res.setHeader('Retry-After', '60');
    if ((req.headers.accept ?? '').includes('text/event-stream')) {
      res.status(429).setHeader('Content-Type', 'text/event-stream');
      res.write(
        `event: error\ndata: ${JSON.stringify({
          code: 'RATE_LIMITED',
          message: 'Too many AI requests. Please wait a minute and try again.',
        })}\n\n`
      );
      res.end();
      return;
    }
    res.status(429).json({
      success: false,
      message: 'Too many AI requests. Please wait a minute and try again.',
      error: { code: 'RATE_LIMITED' },
    });
  },
});
