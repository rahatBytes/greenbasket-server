import { uploadImageBuffer } from '../../config/cloudinary.js';
import ApiError from '../../utils/ApiError.js';
import catchAsync from '../../utils/catchAsync.js';
import sendResponse from '../../utils/sendResponse.js';
import * as productService from './product.service.js';
import type { CreateProductInput, ProductQuery, UpdateProductInput } from './product.validation.js';

const uploadProductImage = async (file: Express.Multer.File | undefined): Promise<string> => {
  if (!file) throw ApiError.badRequest('Product image is required', 'IMAGE_REQUIRED');
  try {
    const uploaded = await uploadImageBuffer(file.buffer, 'greenbasket/products');
    return uploaded.url;
  } catch (error) {
    throw ApiError.badGateway(
      error instanceof Error ? error.message : 'Image upload failed',
      'IMAGE_UPLOAD_FAILED'
    );
  }
};

export const listProducts = catchAsync(async (req, res) => {
  const { items, meta } = await productService.listProducts(
    req.query as unknown as ProductQuery
  );
  sendResponse(res, { message: 'Products loaded', data: items, meta });
});

export const getFeaturedProducts = catchAsync(async (_req, res) => {
  const data = await productService.getFeaturedProducts();
  sendResponse(res, { message: 'Featured products loaded', data });
});

export const getSpecialOffers = catchAsync(async (_req, res) => {
  const data = await productService.getSpecialOffers();
  sendResponse(res, { message: 'Special offers loaded', data });
});

export const getCategorySummary = catchAsync(async (_req, res) => {
  const data = await productService.getCategorySummary();
  sendResponse(res, { message: 'Categories loaded', data });
});

export const getProductById = catchAsync(async (req, res) => {
  const data = await productService.getProductById(req.params.id as string);
  sendResponse(res, { message: 'Product loaded', data });
});

export const createProduct = catchAsync(async (req, res) => {
  if (!req.store) throw ApiError.forbidden('Approved store required', 'STORE_NOT_APPROVED');
  const imageUrl = await uploadProductImage(req.file);
  const data = await productService.createProduct(
    req.body as CreateProductInput,
    imageUrl,
    { _id: req.store._id, name: req.store.name }
  );
  sendResponse(res, { statusCode: 201, message: 'Product created', data });
});

export const updateProduct = catchAsync(async (req, res) => {
  if (!req.store) throw ApiError.forbidden('Approved store required', 'STORE_NOT_APPROVED');
  const store = { _id: req.store._id, name: req.store.name };
  const existing = await productService.findOwnedProduct(req.params.id as string, store);

  if (req.file) {
    const imageUrl = await uploadProductImage(req.file);
    await productService.updateProductImage(existing, imageUrl);
  }
  const data = await productService.updateProduct(
    req.params.id as string,
    req.body as UpdateProductInput,
    store
  );
  sendResponse(res, { message: 'Product updated', data });
});

export const deleteProduct = catchAsync(async (req, res) => {
  if (!req.store) throw ApiError.forbidden('Approved store required', 'STORE_NOT_APPROVED');
  const data = await productService.deleteProduct(req.params.id as string, {
    _id: req.store._id,
  });
  sendResponse(res, { message: 'Product deleted', data });
});
