import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import validateRequest from '../../middlewares/validateRequest.js';
import * as cartController from './cart.controller.js';
import { cartAddSchema, cartUpdateSchema } from './cart.validation.js';

const router = Router();

router.get('/', requireAuth, requireRole('customer'), cartController.getCart);
router.post(
  '/add',
  requireAuth,
  requireRole('customer'),
  validateRequest({ body: cartAddSchema }),
  cartController.addToCart
);
router.patch(
  '/item/:productId',
  requireAuth,
  requireRole('customer'),
  validateRequest({ body: cartUpdateSchema }),
  cartController.updateCartItem
);
router.delete('/item/:productId', requireAuth, requireRole('customer'), cartController.removeCartItem);

export default router;
