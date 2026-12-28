import { Router } from 'express';
import { requireAuth, requireRole, requireSession } from '../../middlewares/auth';
import { uploadSingleImage } from '../../middlewares/upload';
import validateRequest from '../../middlewares/validateRequest';
import * as userController from './user.controller';
import {
  completeRegistrationSchema,
  managerApprovalSchema,
  managersQuerySchema,
  managerStatusSchema,
  updateProfileSchema,
} from './user.validation';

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
