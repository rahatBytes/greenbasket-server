import ApiError from '../../utils/ApiError.js';
import catchAsync from '../../utils/catchAsync.js';
import sendResponse from '../../utils/sendResponse.js';
import * as cartService from './cart.service.js';
import type { CartAddInput, CartUpdateInput } from './cart.validation.js';

export const getCart = catchAsync(async (req, res) => {
  if (!req.authUser) throw ApiError.unauthorized();
  const data = await cartService.buildCartView(req.authUser.id);
  sendResponse(res, { message: 'Cart loaded', data });
});

export const addToCart = catchAsync(async (req, res) => {
  if (!req.authUser) throw ApiError.unauthorized();
  const data = await cartService.addToCart(
    req.authUser.id,
    req.body as CartAddInput
  );
  sendResponse(res, { statusCode: 201, message: 'Added to cart', data });
});

export const updateCartItem = catchAsync(async (req, res) => {
  if (!req.authUser) throw ApiError.unauthorized();
  const data = await cartService.updateCartItem(
    req.authUser.id,
    req.params.productId as string,
    (req.body as CartUpdateInput).quantity
  );
  sendResponse(res, { message: 'Cart item updated', data });
});

export const removeCartItem = catchAsync(async (req, res) => {
  if (!req.authUser) throw ApiError.unauthorized();
  const data = await cartService.removeCartItem(
    req.authUser.id,
    req.params.productId as string
  );
  sendResponse(res, { message: 'Cart item removed', data });
});
