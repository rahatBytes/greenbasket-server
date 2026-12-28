import ApiError from '../../utils/ApiError.js';
import catchAsync from '../../utils/catchAsync.js';
import sendResponse from '../../utils/sendResponse.js';
import * as analyticsService from './analytics.service.js';

export const getAdminAnalytics = catchAsync(async (_req, res) => {
  const data = await analyticsService.getAdminAnalytics();
  sendResponse(res, { message: 'Admin analytics loaded', data });
});

export const getManagerAnalytics = catchAsync(async (req, res) => {
  if (!req.authUser) throw ApiError.unauthorized();
  const data = await analyticsService.getManagerAnalytics(req.authUser.id);
  sendResponse(res, { message: 'Manager analytics loaded', data });
});

export const getCustomerAnalytics = catchAsync(async (req, res) => {
  if (!req.user) throw ApiError.unauthorized();
  const data = await analyticsService.getCustomerAnalytics(req.user._id);
  sendResponse(res, { message: 'Customer analytics loaded', data });
});
