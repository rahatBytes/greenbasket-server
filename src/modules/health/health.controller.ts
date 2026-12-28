import type { Request, Response } from 'express';
import { pingDb } from '../../config/db.js';
import catchAsync from '../../utils/catchAsync.js';
import sendResponse from '../../utils/sendResponse.js';

export const getHealth = (_req: Request, res: Response) => {
  sendResponse(res, {
    message: 'GreenBasket API is running',
    data: {
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    },
  });
};

export const getReadiness = catchAsync(async (_req: Request, res: Response) => {
  await pingDb();
  sendResponse(res, {
    message: 'Service is ready',
    data: { status: 'ready', database: 'connected' },
  });
});
