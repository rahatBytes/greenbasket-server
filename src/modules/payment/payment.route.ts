import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import validateRequest from '../../middlewares/validateRequest.js';
import * as paymentController from './payment.controller.js';
import { transactionsQuerySchema } from './payment.validation.js';

const router = Router();

router.get('/methods', paymentController.listPaymentMethods);

router.get(
  '/transactions',
  requireAuth,
  requireRole('admin'),
  validateRequest({ query: transactionsQuerySchema }),
  paymentController.listTransactions
);

router.post('/ssl/ipn', paymentController.sslIpn);
router.post('/ssl/success', paymentController.sslSuccess);
router.post('/ssl/fail', paymentController.sslFail);
router.post('/ssl/cancel', paymentController.sslCancel);

router.get(
  '/:transactionId/status',
  requireAuth,
  paymentController.getTransactionStatus
);

export default router;
