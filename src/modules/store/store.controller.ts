import ApiError from '../../utils/ApiError';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import * as storeService from './store.service';
import type {
  AdminCreateStoreInput,
  AdminStoresQuery,
  AdminUpdateStoreInput,
  CreateStoreInput,
  StoreApprovalInput,
  UpdateStoreInput,
} from './store.validation';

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
  const data = await storeService.createMyStore(req.authUser.id, req.body as CreateStoreInput);
  sendResponse(res, {
    statusCode: 201,
    message: 'Store submitted for admin approval',
    data,
  });
});

export const updateMyStore = catchAsync(async (req, res) => {
  if (!req.authUser) throw ApiError.unauthorized();
  const data = await storeService.updateMyStore(req.authUser.id, req.body as UpdateStoreInput);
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
