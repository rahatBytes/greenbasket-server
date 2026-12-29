import ApiError from '../../utils/ApiError.js';
import catchAsync from '../../utils/catchAsync.js';
import sendResponse from '../../utils/sendResponse.js';
import * as orderService from './order.service.js';
import type {
  CancelOrderInput,
  CheckoutInput,
  OrdersQuery,
  UpdateOrderStatusInput,
} from './order.validation.js';

export const checkout = catchAsync(async (req, res) => {
  if (!req.authUser || !req.user) throw ApiError.unauthorized();
  const requestOrigin = `${req.protocol}://${req.get('host')}`;
  const data = await orderService.checkout(
    req.authUser.id,
    req.user,
    req.body as CheckoutInput,
    requestOrigin
  );
  sendResponse(res, { statusCode: 201, message: 'Checkout created', data });
});

export const getMyOrders = catchAsync(async (req, res) => {
  if (!req.user) throw ApiError.unauthorized();
  const { items, meta } = await orderService.getMyOrders(
    req.user._id,
    req.query as unknown as OrdersQuery
  );
  sendResponse(res, { message: 'Orders loaded', data: items, meta });
});

export const getOrderById = catchAsync(async (req, res) => {
  if (!req.user || !req.authUser) throw ApiError.unauthorized();
  const data = await orderService.getOrderById(req.params.id as string, {
    _id: req.user._id,
    role: req.user.role,
    authUserId: req.authUser.id,
  });
  sendResponse(res, { message: 'Order loaded', data });
});

export const cancelOrder = catchAsync(async (req, res) => {
  if (!req.user) throw ApiError.unauthorized();
  const data = await orderService.cancelOrder(
    req.params.id as string,
    { _id: req.user._id },
    (req.body as CancelOrderInput | undefined)?.reason
  );
  sendResponse(res, { message: 'Order cancelled', data });
});

export const getStoreOrders = catchAsync(async (req, res) => {
  if (!req.store || !req.user) throw ApiError.forbidden('Approved store required', 'STORE_NOT_APPROVED');
  const { items, meta } = await orderService.getStoreOrders(
    req.store._id,
    req.query as unknown as OrdersQuery
  );
  sendResponse(res, { message: 'Store orders loaded', data: items, meta });
});

export const updateOrderStatus = catchAsync(async (req, res) => {
  if (!req.store || !req.user || !req.authUser) {
    throw ApiError.forbidden('Approved store required', 'STORE_NOT_APPROVED');
  }
  const data = await orderService.updateOrderStatus(
    req.params.id as string,
    { _id: req.store._id },
    req.user._id,
    req.body as UpdateOrderStatusInput
  );
  sendResponse(res, { message: 'Order status updated', data: data.order });
});
