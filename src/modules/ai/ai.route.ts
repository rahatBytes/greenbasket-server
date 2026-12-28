import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth';
import { aiLimiter } from '../../middlewares/rateLimit';
import validateRequest from '../../middlewares/validateRequest';
import * as aiController from './ai.controller';
import { aiSchema } from './ai.controller';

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
