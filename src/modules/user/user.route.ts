import { Router } from 'express';
import { requireAuth, requireRole, requireSession } from '../../middlewares/auth.js';
import { uploadSingleImage } from '../../middlewares/upload.js';
import validateRequest from '../../middlewares/validateRequest.js';
import * as userController from './user.controller.js';
import {
  completeRegistrationSchema,
  managerApprovalSchema,
  managersQuerySchema,
  managerStatusSchema,
  updateProfileSchema,
} from './user.validation.js';

const router = Router();

router.post(
  '/registration/complete',
  requireSession,
  validateRequest({ body: completeRegistrationSchema }),
  userController.completeRegistration
);
router.get('/me', requireAuth, userController.getMe);
router.patch(
  '/profile',
  requireAuth,
  uploadSingleImage,
  validateRequest({ body: updateProfileSchema }),
  userController.updateProfile
);

router.get(
  '/managers',
  requireAuth,
  requireRole('admin'),
  validateRequest({ query: managersQuerySchema }),
  userController.listManagers
);
router.patch(
  '/managers/:id/approval',
  requireAuth,
  requireRole('admin'),
  validateRequest({ body: managerApprovalSchema }),
  userController.updateManagerApproval
);
router.patch(
  '/managers/:id/status',
  requireAuth,
  requireRole('admin'),
  validateRequest({ body: managerStatusSchema }),
  userController.updateManagerStatus
);

export default router;
