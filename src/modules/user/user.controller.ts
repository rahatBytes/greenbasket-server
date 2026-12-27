import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import ApiError from '../../utils/ApiError';
import * as userService from './user.service';
import type {
  CompleteRegistrationInput,
  ManagerApprovalInput,
  ManagersQuery,
  ManagerStatusInput,
  UpdateProfileInput,
} from './user.validation';

export const completeRegistration = catchAsync(async (req, res) => {
  if (!req.authUser || !req.user) throw ApiError.unauthorized();
  const data = await userService.completeRegistration(
    req.authUser,
    req.body as CompleteRegistrationInput
  );
  sendResponse(res, {
    statusCode: 201,
    message: 'Registration completed',
    data,
  });
});

export const getMe = catchAsync(async (req, res) => {
  if (!req.user) throw ApiError.unauthorized();
  const data = await userService.getUserProfile(req.user._id);
  sendResponse(res, { message: 'Profile loaded', data });
});

export const updateProfile = catchAsync(async (req, res) => {
  if (!req.user) throw ApiError.unauthorized();
  const data = await userService.updateProfile(req.user._id, req.body as UpdateProfileInput);
  sendResponse(res, { message: 'Profile updated', data });
});

export const listManagers = catchAsync(async (req, res) => {
  const { items, meta } = await userService.listManagers(req.query as unknown as ManagersQuery);
  sendResponse(res, { message: 'Managers loaded', data: items, meta });
});

export const updateManagerApproval = catchAsync(async (req, res) => {
  const data = await userService.updateManagerApproval(
    req.params.id as string,
    req.body as ManagerApprovalInput
  );
  sendResponse(res, { message: `Manager ${data.managerApprovalStatus}`, data });
});

export const updateManagerStatus = catchAsync(async (req, res) => {
  const data = await userService.updateManagerStatus(
    req.params.id as string,
    req.body as ManagerStatusInput
  );
  sendResponse(res, { message: `Manager account ${data.accountStatus}`, data });
});
