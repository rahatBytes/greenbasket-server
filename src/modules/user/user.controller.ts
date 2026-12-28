import { uploadImageBuffer } from '../../config/cloudinary.js';
import catchAsync from '../../utils/catchAsync.js';
import sendResponse from '../../utils/sendResponse.js';
import ApiError from '../../utils/ApiError.js';
import * as userService from './user.service.js';
import type {
  CompleteRegistrationInput,
  ManagerApprovalInput,
  ManagersQuery,
  ManagerStatusInput,
  UpdateProfileInput,
} from './user.validation.js';

export const completeRegistration = catchAsync(async (req, res) => {
  if (!req.authUser) throw ApiError.unauthorized();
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
  const input: UpdateProfileInput = { ...(req.body as UpdateProfileInput) };

  if (req.file) {
    try {
      const uploaded = await uploadImageBuffer(req.file.buffer, 'greenbasket/avatars');
      input.photoURL = uploaded.url;
    } catch (error) {
      throw ApiError.badGateway(
        error instanceof Error ? error.message : 'Image upload failed',
        'IMAGE_UPLOAD_FAILED'
      );
    }
  }

  const hasUpdate = Object.values(input).some((value) => value !== undefined);
  if (!hasUpdate) {
    throw ApiError.badRequest('At least one field is required', 'VALIDATION_ERROR');
  }

  const data = await userService.updateProfile(req.user._id, input);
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
