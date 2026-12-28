import { uploadImageBuffer } from '../../config/cloudinary.js';
import ApiError from '../../utils/ApiError.js';
import catchAsync from '../../utils/catchAsync.js';
import sendResponse from '../../utils/sendResponse.js';
import * as storeService from './store.service.js';
import type {
  AdminCreateStoreInput,
  AdminStoresQuery,
  AdminUpdateStoreInput,
  CreateStoreInput,
  StoreApprovalInput,
  UpdateStoreInput,
} from './store.validation.js';

const uploadStoreCover = async (file: Express.Multer.File | undefined): Promise<string> => {
  if (!file) throw ApiError.badRequest('Cover image is required', 'IMAGE_REQUIRED');
  try {
    const uploaded = await uploadImageBuffer(file.buffer, 'greenbasket/stores');
    return uploaded.url;
  } catch (error) {
    throw ApiError.badGateway(
      error instanceof Error ? error.message : 'Image upload failed',
      'IMAGE_UPLOAD_FAILED'
    );
  }
};

export const listPublicStores = catchAsync(async (_req, res) => {
  const data = await storeService.listPublicStores();
  sendResponse(res, { message: 'Stores loaded', data });
});

export const getMyStore = catchAsync(async (req, res) => {
  if (!req.authUser) throw ApiError.unauthorized();
  const data = await storeService.getMyStore(req.authUser.id);
  sendResponse(res, { message: 'Store loaded', data });
});

export const createMyStore = catchAsync(async (req, res) => {
  if (!req.authUser) throw ApiError.unauthorized();
  const input: CreateStoreInput = { ...(req.body as CreateStoreInput) };
  if (req.file) {
    input.coverImage = await uploadStoreCover(req.file);
  }
  const data = await storeService.createMyStore(req.authUser.id, input);
  sendResponse(res, {
    statusCode: 201,
    message: 'Store submitted for admin approval',
    data,
  });
});

export const updateMyStore = catchAsync(async (req, res) => {
  if (!req.authUser) throw ApiError.unauthorized();
  const input: UpdateStoreInput = { ...(req.body as UpdateStoreInput) };
  if (req.file) {
    input.coverImage = await uploadStoreCover(req.file);
  }
  const hasUpdate = Boolean(req.file) || Object.values(input).some((value) => value !== undefined);
  if (!hasUpdate) {
    throw ApiError.badRequest('At least one field is required', 'VALIDATION_ERROR');
  }
  const data = await storeService.updateMyStore(req.authUser.id, input);
  sendResponse(res, { message: 'Store updated', data });
});

export const listStoresAdmin = catchAsync(async (req, res) => {
  const { items, meta } = await storeService.listStoresAdmin(
    req.query as unknown as AdminStoresQuery
  );
  sendResponse(res, { message: 'Stores loaded', data: items, meta });
});

export const createStoreAdmin = catchAsync(async (req, res) => {
  if (!req.authUser) throw ApiError.unauthorized();
  const data = await storeService.createStoreAdmin(
    req.authUser.id,
    req.body as AdminCreateStoreInput
  );
  sendResponse(res, { statusCode: 201, message: 'Store created', data });
});

export const updateStoreAdmin = catchAsync(async (req, res) => {
  const data = await storeService.updateStoreAdmin(
    req.params.id as string,
    req.body as AdminUpdateStoreInput
  );
  sendResponse(res, { message: 'Store updated', data });
});

export const updateStoreApproval = catchAsync(async (req, res) => {
  const data = await storeService.updateStoreApproval(
    req.params.id as string,
    req.body as StoreApprovalInput
  );
  sendResponse(res, { message: `Store ${data.approvalStatus}`, data });
});
