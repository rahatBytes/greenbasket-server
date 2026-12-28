import type { NextFunction, Request, Response } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { getAuth } from '../config/auth.js';
import type { Role } from '../config/constants.js';
import { Store } from '../modules/store/store.model.js';
import { User } from '../modules/user/user.model.js';
import ApiError from '../utils/ApiError.js';
import catchAsync from '../utils/catchAsync.js';

export const requireSession = catchAsync(async (req, _res, next) => {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });

  if (!session?.user) {
    throw ApiError.unauthorized('Authentication required', 'UNAUTHENTICATED');
  }

  req.authUser = {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    image: session.user.image,
  };
  next();
});

export const optionalAuth = catchAsync(async (req, _res, next) => {
  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (session?.user) {
      const user = await User.findOne({ authUserId: session.user.id });
      if (user && user.accountStatus === 'active') {
        req.user = user;
        req.authUser = {
          id: session.user.id,
          email: session.user.email,
          name: session.user.name,
          image: session.user.image,
        };
      }
    }
  } catch {
    // Public endpoints keep working as guest when the session lookup fails.
  }
  next();
});

export const requireAuth = catchAsync(async (req, _res, next) => {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });

  if (!session?.user) {
    throw ApiError.unauthorized('Authentication required', 'UNAUTHENTICATED');
  }

  const user = await User.findOne({ authUserId: session.user.id });
  if (!user) {
    throw ApiError.unauthorized('Complete your registration first', 'PROFILE_NOT_FOUND');
  }
  if (user.accountStatus !== 'active') {
    throw ApiError.forbidden('Your account is suspended', 'ACCOUNT_SUSPENDED');
  }

  req.user = user;
  req.authUser = {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    image: session.user.image,
  };
  next();
});

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(ApiError.unauthorized());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(ApiError.forbidden('You do not have access to this resource'));
      return;
    }
    next();
  };

export const requireApprovedManager = (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const user = req.user;
  if (!user) {
    next(ApiError.unauthorized());
    return;
  }
  if (user.role !== 'manager') {
    next(ApiError.forbidden('Manager account required', 'FORBIDDEN'));
    return;
  }
  if (user.managerApprovalStatus === 'pending') {
    next(
      ApiError.forbidden(
        'Your manager account is waiting for admin approval',
        'MANAGER_PENDING_APPROVAL'
      )
    );
    return;
  }
  if (user.managerApprovalStatus === 'rejected') {
    next(
      ApiError.forbidden('Your manager account was rejected by admin', 'MANAGER_REJECTED')
    );
    return;
  }
  if (user.managerApprovalStatus !== 'approved') {
    next(ApiError.forbidden('Manager account is not approved', 'FORBIDDEN'));
    return;
  }
  next();
};

export const requireApprovedStore = catchAsync(async (req, _res, next) => {
  const authUserId = req.authUser?.id;
  if (!authUserId) throw ApiError.unauthorized();

  const store = await Store.findOne({ managerId: authUserId });
  if (!store) {
    throw ApiError.forbidden(
      'Set up your store and wait for admin approval first',
      'STORE_NOT_APPROVED'
    );
  }
  if (store.approvalStatus !== 'approved' || !store.isActive) {
    throw ApiError.forbidden(
      store.approvalStatus === 'rejected'
        ? 'Your store was rejected by admin. Update it and resubmit.'
        : 'Your store is waiting for admin approval',
      'STORE_NOT_APPROVED'
    );
  }

  req.store = store;
  next();
});
