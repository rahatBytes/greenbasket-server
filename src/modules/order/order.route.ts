import { Router } from 'express';
import { requireAuth, requireApprovedManager, requireApprovedStore, requireRole } from '../../middlewares/auth.js';
import validateRequest from '../../middlewares/validateRequest.js';
import * as orderController from './order.controller.js';
import {
  cancelOrderSchema,
  checkoutSchema,
  ordersQuerySchema,
  updateOrderStatusSchema,
} from './order.validation.js';

const router = Router();

router.post(
  '/checkout',
  requireAuth,
  requireRole('customer'),
  validateRequest({ body: checkoutSchema }),
  orderController.checkout
);

router.get('/my-orders', requireAuth, requireRole('customer'), validateRequest({ query: ordersQuerySchema }), orderController.getMyOrders);
router.get('/store-orders', requireAuth, requireApprovedManager, requireApprovedStore, validateRequest({ query: ordersQuerySchema }), orderController.getStoreOrders);

router.get('/:id', requireAuth, orderController.getOrderById);
router.patch('/:id/cancel', requireAuth, requireRole('customer'), validateRequest({ body: cancelOrderSchema }), orderController.cancelOrder);
router.patch('/:id/status', requireAuth, requireApprovedManager, requireApprovedStore, validateRequest({ body: updateOrderStatusSchema }), orderController.updateOrderStatus);

export default router;
