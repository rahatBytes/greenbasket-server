import { Router } from 'express';
import {
  requireApprovedManager,
  requireApprovedStore,
  requireAuth,
} from '../../middlewares/auth';
import { uploadSingleImage } from '../../middlewares/upload';
import validateRequest from '../../middlewares/validateRequest';
import * as productController from './product.controller';
import {
  createProductSchema,
  productQuerySchema,
  updateProductSchema,
} from './product.validation';

const router = Router();

router.get(
  '/',
  validateRequest({ query: productQuerySchema }),
  productController.listProducts
);
router.get('/featured', productController.getFeaturedProducts);
router.get('/special-offers', productController.getSpecialOffers);
router.get('/categories', productController.getCategorySummary);
router.get('/:id', productController.getProductById);

router.post(
  '/',
  requireAuth,
  requireApprovedManager,
  requireApprovedStore,
  uploadSingleImage,
  validateRequest({ body: createProductSchema }),
  productController.createProduct
);
router.patch(
  '/:id',
  requireAuth,
  requireApprovedManager,
  requireApprovedStore,
  uploadSingleImage,
  validateRequest({ body: updateProductSchema }),
  productController.updateProduct
);
router.delete(
  '/:id',
  requireAuth,
  requireApprovedManager,
  requireApprovedStore,
  productController.deleteProduct
);

export default router;
