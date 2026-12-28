import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth.js';
import { aiLimiter } from '../../middlewares/rateLimit.js';
import validateRequest from '../../middlewares/validateRequest.js';
import * as aiController from './ai.controller.js';
import { aiSchema } from './ai.controller.js';

const router = Router();

router.post(
  '/',
  aiLimiter,
  optionalAuth,
  validateRequest({ body: aiSchema }),
  aiController.generate
);
router.post(
  '/stream',
  aiLimiter,
  optionalAuth,
  validateRequest({ body: aiSchema }),
  aiController.stream
);

export default router;
