import type { PipelineStage, SortOrder, Types } from 'mongoose';
import { Product, type IProduct } from './product.model.js';
import { Store } from '../store/store.model.js';
import { getExpiredOfferProductIds } from '../offer/offer.helpers.js';
import type { CreateProductInput, ProductQuery, UpdateProductInput } from './product.validation.js';
import ApiError from '../../utils/ApiError.js';
import { buildMeta, escapeRegex, getPagination, parseObjectId } from '../../utils/helpers.js';

type ProductLike = Pick<IProduct, 'regularPrice' | 'discountedPrice'>;

export function withPricing<T extends ProductLike>(product: T, offerEnded = false) {
  const hasDiscount =
    product.discountedPrice != null && product.discountedPrice < product.regularPrice;
  const discountPercent =
    hasDiscount && product.regularPrice > 0
      ? Math.round(((product.regularPrice - (product.discountedPrice as number)) / product.regularPrice) * 100)
      : 0;
  return {
    ...product,
    unitPrice: hasDiscount ? (product.discountedPrice as number) : product.regularPrice,
    discountPercent,
    isSpecialOffer: hasDiscount,
    offerEnded,
  };
}

async function getActiveStoreIds(): Promise<Types.ObjectId[]> {
  return Store.find({ approvalStatus: 'approved', isActive: true }).distinct('_id');
}

const SORT_MAP: Record<NonNullable<ProductQuery['sort']>, Record<string, 1 | -1>> = {
  newest: { createdAt: -1 },
  price_asc: { effectivePrice: 1 },
  price_desc: { effectivePrice: -1 },
  name_asc: { name: 1 },
  name_desc: { name: -1 },
};

export async function listProducts(query: ProductQuery) {
  const { page, limit, skip } = getPagination(query.page, query.limit);
  const storeIds = await getActiveStoreIds();
  const emptyMeta = buildMeta(page, limit, 0);

  const match: Record<string, unknown> = {
    isActive: true,
    storeId: { $in: storeIds },
  };

  if (query.category) match.category = query.category;

  if (query.storeId) {
    if (!/^[a-f\d]{24}$/i.test(query.storeId)) {
      return { items: [], meta: emptyMeta };
    }
    const storeId = parseObjectId(query.storeId, 'storeId');
    if (!storeIds.some((id) => id.equals(storeId))) {
      return { items: [], meta: emptyMeta };
    }
    match.storeId = storeId;
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    match.$or = [{ name: regex }, { description: regex }, { storeName: regex }];
  }

  const priceConditions: Record<string, unknown> = {};
  if (query.minPrice !== undefined) priceConditions.$gte = query.minPrice;
  if (query.maxPrice !== undefined) priceConditions.$lte = query.maxPrice;

  const pipeline: PipelineStage[] = [
    { $match: match },
    { $addFields: { effectivePrice: { $ifNull: ['$discountedPrice', '$regularPrice'] } } },
  ];
  if (Object.keys(priceConditions).length > 0) {
    pipeline.push({ $match: { effectivePrice: priceConditions } });
  }
  pipeline.push(
    { $sort: SORT_MAP[query.sort ?? 'newest'] },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: limit }],
        total: [{ $count: 'count' }],
      },
    }
  );

  const result = await Product.aggregate<{
    items: Array<IProduct & { _id: Types.ObjectId; effectivePrice: number }>;
    total: Array<{ count: number }>;
  }>(pipeline);

  const expiredIds = await getExpiredOfferProductIds();
  const items = (result[0]?.items ?? []).map((item) =>
    withPricing(item, expiredIds.has(item._id.toString()))
  );
  const total = result[0]?.total?.[0]?.count ?? 0;
  return { items, meta: buildMeta(page, limit, total) };
}

export async function getFeaturedProducts() {
  const storeIds = await getActiveStoreIds();
  const expiredIds = await getExpiredOfferProductIds();
  const baseFilter = { isActive: true, storeId: { $in: storeIds } };
  let items = await Product.find({ ...baseFilter, isFeatured: true })
    .sort({ createdAt: -1 })
    .limit(8)
    .lean();
  if (items.length === 0) {
    items = await Product.find(baseFilter)
      .sort({ createdAt: -1 })
      .limit(8)
      .lean();
  }
  return items.map((item) => withPricing(item, expiredIds.has(item._id.toString())));
}

export async function getCategorySummary() {
  const storeIds = await getActiveStoreIds();
  const result = await Product.aggregate<{ category: string; count: number }>([
    { $match: { isActive: true, storeId: { $in: storeIds } } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
    { $project: { _id: 0, category: '$_id', count: 1 } },
    { $sort: { category: 1 } },
  ]);
  return result;
}

export async function getProductById(id: string) {
  const productId = parseObjectId(id, 'product id');
  const product = await Product.findOne({ _id: productId, isActive: true }).lean();
  if (!product) throw ApiError.notFound('Product not found', 'PRODUCT_NOT_FOUND');

  const store = await Store.findOne({
    _id: product.storeId,
    approvalStatus: 'approved',
    isActive: true,
  }).lean();
  if (!store) throw ApiError.notFound('Product not found', 'PRODUCT_NOT_FOUND');

  const expiredIds = await getExpiredOfferProductIds();
  return withPricing(
    { ...product, store: { _id: store._id, name: store.name } },
    expiredIds.has(product._id.toString())
  );
}

export async function createProduct(
  input: CreateProductInput,
  imageUrl: string,
  store: { _id: Types.ObjectId; name: string }
) {
  const product = await Product.create({
    name: input.name,
    description: input.description,
    category: input.category,
    unit: input.unit,
    regularPrice: input.regularPrice,
    discountedPrice: input.discountedPrice ?? null,
    stock: input.stock,
    isFeatured: input.isFeatured ?? false,
    image: imageUrl,
    storeId: store._id,
    storeName: store.name,
  });
  return product.toJSON();
}

export async function updateProduct(
  id: string,
  input: UpdateProductInput,
  store: { _id: Types.ObjectId; name: string }
) {
  const productId = parseObjectId(id, 'product id');
  const product = await Product.findOne({ _id: productId, storeId: store._id });
  if (!product) throw ApiError.notFound('Product not found', 'PRODUCT_NOT_FOUND');

  const nextRegular = input.regularPrice ?? product.regularPrice;
  const nextDiscounted =
    input.discountedPrice === null
      ? null
      : input.discountedPrice !== undefined
        ? input.discountedPrice
        : (product.discountedPrice ?? null);

  if (nextDiscounted != null && nextDiscounted >= nextRegular) {
    throw ApiError.badRequest(
      'Discounted price must be less than regular price',
      'VALIDATION_ERROR',
      [{ field: 'discountedPrice', message: 'Discounted price must be less than regular price' }]
    );
  }

  product.regularPrice = nextRegular;
  product.discountedPrice = nextDiscounted;
  if (input.name !== undefined) product.name = input.name;
  if (input.description !== undefined) product.description = input.description;
  if (input.category !== undefined) product.category = input.category;
  if (input.unit !== undefined) product.unit = input.unit;
  if (input.stock !== undefined) product.stock = input.stock;
  if (input.isFeatured !== undefined) product.isFeatured = input.isFeatured;
  product.storeName = store.name;

  await product.save();
  return product.toJSON();
}

export async function updateProductImage(
  product: { _id: Types.ObjectId; storeId: Types.ObjectId },
  imageUrl: string
) {
  await Product.updateOne(
    { _id: product._id, storeId: product.storeId },
    { $set: { image: imageUrl } }
  );
}

export async function deleteProduct(id: string, store: { _id: Types.ObjectId }) {
  const productId = parseObjectId(id, 'product id');
  const deleted = await Product.findOneAndDelete({ _id: productId, storeId: store._id });
  if (!deleted) throw ApiError.notFound('Product not found', 'PRODUCT_NOT_FOUND');
  return { _id: deleted._id, name: deleted.name };
}

export async function findOwnedProduct(id: string, store: { _id: Types.ObjectId }) {
  const productId = parseObjectId(id, 'product id');
  const product = await Product.findOne({ _id: productId, storeId: store._id });
  if (!product) throw ApiError.notFound('Product not found', 'PRODUCT_NOT_FOUND');
  return product;
}
