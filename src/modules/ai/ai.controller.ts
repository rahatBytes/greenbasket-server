import { z } from 'zod';
import type { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync.js';
import sendResponse from '../../utils/sendResponse.js';
import * as aiService from './ai.service.js';

const aiSchema = z.object({
  message: z.string().trim().min(1, 'Message is required').max(500),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant', 'model']),
        content: z.string().trim().min(1).max(1000),
      })
    )
    .max(6)
    .optional(),
});

type AiBody = {
  message: string;
  history?: { role: 'user' | 'assistant' | 'model'; content: string }[];
};

const writeEvent = (res: Response, event: string, data: unknown) => {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
};

export const generate = catchAsync(async (req: Request, res: Response) => {
  const { message, history } = req.body as AiBody;
  const data = await aiService.generateReply(message, history, req.user);
  sendResponse(res, { message: 'AI reply generated', data });
});

export const stream = catchAsync(async (req: Request, res: Response) => {
  const { message, history } = req.body as AiBody;

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  res.on('close', onAbort);
  const timeout = setTimeout(() => controller.abort(), 25000);

  try {
    await aiService.streamReply(message, history, req.user, {
      onStatus: (status) => writeEvent(res, 'status', { status }),
      onProducts: (items) => writeEvent(res, 'products', { items }),
      onActions: (actions) => {
        if (actions.length > 0) writeEvent(res, 'actions', { actions });
      },
      onCartUpdated: () => writeEvent(res, 'cart_updated', { updated: true }),
      onDelta: (text) => writeEvent(res, 'delta', { text }),
      onDone: (conversationId) => writeEvent(res, 'done', { conversationId }),
      onError: (code, message) => writeEvent(res, 'error', { code, message }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
    res.off('close', onAbort);
    if (!res.writableEnded) res.end();
  }
});

export { aiSchema };
