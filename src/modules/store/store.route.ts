import { Router } from 'express';
import {
  requireApprovedManager,
  requireAuth,
  requireRole,
} from '../../middlewares/auth.js';
import { uploadSingleImage } from '../../middlewares/upload.js';
import validateRequest from '../../middlewares/validateRequest.js';
import * as storeController from './store.controller.js';
import {
  adminCreateStoreSchema,
  adminStoresQuerySchema,
  adminUpdateStoreSchema,
  createStoreSchema,
  storeApprovalSchema,
  updateStoreSchema,
} from './store.validation.js';

const router = Router();

router.get('/', storeController.listPublicStores);

router.get('/my-store', requireAuth, requireApprovedManager, storeController.getMyStore);
router.post(
  '/my-store',
  requireAuth,
  requireApprovedManager,
  uploadSingleImage,
  validateRequest({ body: createStoreSchema }),
  storeController.createMyStore
);
router.patch(
  '/my-store',
  requireAuth,
  requireApprovedManager,
  uploadSingleImage,
  validateRequest({ body: updateStoreSchema }),
  storeController.updateMyStore
);

router.get(
  '/admin',
  requireAuth,
  requireRole('admin'),
  validateRequest({ query: adminStoresQuerySchema }),
  storeController.listStoresAdmin
);
router.post(
  '/',
  requireAuth,
  requireRole('admin'),
  validateRequest({ body: adminCreateStoreSchema }),
  storeController.createStoreAdmin
);
router.patch(
  '/:id/approval',
  requireAuth,
  requireRole('admin'),
  validateRequest({ body: storeApprovalSchema }),
  storeController.updateStoreApproval
);
router.patch(
  '/:id',
  requireAuth,
  requireRole('admin'),
  validateRequest({ body: adminUpdateStoreSchema }),
  storeController.updateStoreAdmin
);

export default router;
