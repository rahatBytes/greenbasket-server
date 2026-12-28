import { Cart } from './cart.model.js';
import { Product } from '../product/product.model.js';
import { Store } from '../store/store.model.js';
import type { CartAddInput, CartUpdateInput } from './cart.validation.js';
import ApiError from '../../utils/ApiError.js';
import config from '../../config/index.js';
import { round2 } from '../../utils/helpers.js';
import { getExpiredOfferProductIds } from '../offer/offer.helpers.js';

type CartItemView = {
  productId: string;
  storeId: string;
  storeName: string;
  name: string;
  image: string;
  unit: string;
  regularPrice: number;
  discountedPrice: number | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  stock: number;
  available: boolean;
  offerEnded: boolean;
};

type StoreGroup = {
  storeId: string;
  storeName: string;
  items: CartItemView[];
  subtotal: number;
};

type CartView = {
  groups: StoreGroup[];
  summary: {
    subtotal: number;
    deliveryCharge: number;
    totalAmount: number;
    storeCount: number;
  };
};

export async function buildCartView(userId: string): Promise<CartView> {
  const cart = await Cart.findOne({ userId }).lean();
  if (!cart || !cart.items.length) {
    return {
      groups: [],
      summary: { subtotal: 0, deliveryCharge: 0, totalAmount: 0, storeCount: 0 },
    };
  }

  const productIds = cart.items.map((item) => item.productId);
  const products = await Product.find({ _id: { $in: productIds }, isActive: true }).lean();
  const productMap = new Map(products.map((product) => [product._id.toString(), product]));
  const expiredIds = await getExpiredOfferProductIds();

  const storeIds = [...new Set(products.map((product) => product.storeId.toString()))];
  const stores = await Store.find({
    _id: { $in: storeIds },
    approvalStatus: 'approved',
    isActive: true,
  }).lean();
  const storeMap = new Map(stores.map((store) => [store._id.toString(), store]));

  const groupsMap = new Map<string, StoreGroup>();

  for (const item of cart.items) {
    const product = productMap.get(item.productId.toString());
    if (!product) continue;
    const store = storeMap.get(product.storeId.toString());
    if (!store) continue;

    const hasDiscount =
      product.discountedPrice != null && product.discountedPrice < product.regularPrice;
    const unitPrice = hasDiscount ? (product.discountedPrice as number) : product.regularPrice;
    const view: CartItemView = {
      productId: product._id.toString(),
      storeId: store._id.toString(),
      storeName: store.name,
      name: product.name,
      image: product.image,
      unit: product.unit,
      regularPrice: product.regularPrice,
      discountedPrice: product.discountedPrice ?? null,
      unitPrice,
      quantity: item.quantity,
      lineTotal: round2(unitPrice * item.quantity),
      stock: product.stock,
      available: product.stock >= item.quantity,
      offerEnded: expiredIds.has(product._id.toString()),
    };

    const group = groupsMap.get(store._id.toString()) ?? {
      storeId: store._id.toString(),
      storeName: store.name,
      items: [],
      subtotal: 0,
    };
    group.items.push(view);
    group.subtotal = round2(group.subtotal + view.lineTotal);
    groupsMap.set(store._id.toString(), group);
  }

  const groups = [...groupsMap.values()];
  const subtotal = round2(groups.reduce((sum, group) => sum + group.subtotal, 0));
  const deliveryCharge = groups.length > 0 ? config.deliveryCharge : 0;

  return {
    groups,
    summary: {
      subtotal,
      deliveryCharge,
      totalAmount: round2(subtotal + deliveryCharge),
      storeCount: groups.length,
    },
  };
}

export async function addToCart(userId: string, input: CartAddInput) {
  const product = await Product.findOne({ _id: input.productId, isActive: true }).lean();
  if (!product) throw ApiError.notFound('Product not found', 'PRODUCT_NOT_FOUND');

  const store = await Store.findOne({
    _id: product.storeId,
    approvalStatus: 'approved',
    isActive: true,
  }).lean();
  if (!store) {
    throw ApiError.badRequest(
      'This product is not available right now',
      'PRODUCT_UNAVAILABLE'
    );
  }

  const expiredIds = await getExpiredOfferProductIds();
  if (expiredIds.has(product._id.toString())) {
    throw ApiError.conflict(
      'This offer has ended. This product cannot be added to the cart.',
      'OFFER_ENDED'
    );
  }

  const cart = await Cart.findOne({ userId });

  const existingQuantity =
    cart?.items.find((item) => item.productId.toString() === input.productId)?.quantity ?? 0;
  const requestedQuantity = existingQuantity + input.quantity;

  if (requestedQuantity > product.stock) {
    throw ApiError.conflict(
      product.stock === 0 ? 'This product is out of stock' : 'Not enough stock available',
      'INSUFFICIENT_STOCK',
      { stock: product.stock, requested: requestedQuantity }
    );
  }

  if (!cart) {
    await Cart.create({
      userId,
      items: [{ productId: product._id, storeId: product.storeId, quantity: input.quantity }],
    });
  } else {
    const index = cart.items.findIndex(
      (item) => item.productId.toString() === input.productId
    );
    if (index >= 0) {
      cart.items[index].quantity = requestedQuantity;
    } else {
      cart.items.push({
        productId: product._id,
        storeId: product.storeId,
        quantity: input.quantity,
      });
    }
    await cart.save();
  }

  return buildCartView(userId);
}

export async function updateCartItem(userId: string, productId: string, quantity: number) {
  const cart = await Cart.findOne({ userId });
  if (!cart) throw ApiError.notFound('Cart not found', 'CART_NOT_FOUND');

  const index = cart.items.findIndex((item) => item.productId.toString() === productId);
  if (index < 0) throw ApiError.notFound('Cart item not found', 'CART_ITEM_NOT_FOUND');

  const product = await Product.findOne({ _id: productId, isActive: true }).lean();
  if (!product) throw ApiError.notFound('Product not found', 'PRODUCT_NOT_FOUND');
  const expiredIds = await getExpiredOfferProductIds();
  if (expiredIds.has(product._id.toString())) {
    throw ApiError.conflict(
      'This offer has ended. This product cannot be changed in the cart.',
      'OFFER_ENDED'
    );
  }
  if (quantity > product.stock) {
    throw ApiError.conflict('Not enough stock available', 'INSUFFICIENT_STOCK', {
      stock: product.stock,
      requested: quantity,
    });
  }

  cart.items[index].quantity = quantity;
  await cart.save();
  return buildCartView(userId);
}

export async function removeCartItem(userId: string, productId: string) {
  await Cart.updateOne({ userId }, { $pull: { items: { productId } } });
  return buildCartView(userId);
}
