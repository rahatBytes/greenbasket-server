import { Router } from 'express';
import { requireAuth, requireApprovedManager, requireApprovedStore, requireRole } from '../../middlewares/auth.js';
import * as analyticsController from './analytics.controller.js';

const router = Router();

router.get('/admin', requireAuth, requireRole('admin'), analyticsController.getAdminAnalytics);
router.get(
  '/manager',
  requireAuth,
  requireApprovedManager,
  requireApprovedStore,
  analyticsController.getManagerAnalytics
);
router.get('/customer', requireAuth, requireRole('customer'), analyticsController.getCustomerAnalytics);

export default router;
