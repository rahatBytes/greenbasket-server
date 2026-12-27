import { Router } from 'express';
import { aiLimiter } from '../../middlewares/rateLimit';
import validateRequest from '../../middlewares/validateRequest';
import * as aiController from './ai.controller';
import { aiSchema } from './ai.controller';

const router = Router();

router.post(
  '/',
  aiLimiter,
  validateRequest({ body: aiSchema }),
  aiController.generate
);
router.post(
  '/stream',
  aiLimiter,
  validateRequest({ body: aiSchema }),
  aiController.stream
);

export default router;
