import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import * as cartController from './cart.controller';
import { cartAddSchema, cartUpdateSchema } from './cart.validation';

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
