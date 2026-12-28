import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import validateRequest from '../../middlewares/validateRequest.js';
import * as offerController from './offer.controller.js';
import { saveOfferSchema } from './offer.validation.js';

const router = Router();

router.get('/current', offerController.getCurrentOffer);

router.get('/admin/current', requireAuth, requireRole('admin'), offerController.getAdminOffer);
router.get(
  '/admin/eligible-products',
  requireAuth,
  requireRole('admin'),
  offerController.getEligibleProducts
);
router.put(
  '/admin/current',
  requireAuth,
  requireRole('admin'),
  validateRequest({ body: saveOfferSchema }),
  offerController.saveOffer
);
router.delete('/admin/current', requireAuth, requireRole('admin'), offerController.deleteOffer);

export default router;
