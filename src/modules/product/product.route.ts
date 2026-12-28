import { Router } from 'express';
import {
  requireApprovedManager,
  requireApprovedStore,
  requireAuth,
} from '../../middlewares/auth.js';
import { uploadSingleImage } from '../../middlewares/upload.js';
import validateRequest from '../../middlewares/validateRequest.js';
import * as productController from './product.controller.js';
import {
  createProductSchema,
  productQuerySchema,
  updateProductSchema,
} from './product.validation.js';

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
