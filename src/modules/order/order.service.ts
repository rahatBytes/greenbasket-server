import type { Types } from 'mongoose';
import mongoose from 'mongoose';
import { Order } from './order.model.js';
import { Product } from '../product/product.model.js';
import { Store } from '../store/store.model.js';
import { User } from '../user/user.model.js';
import { Cart } from '../cart/cart.model.js';
import { Transaction } from '../payment/payment.model.js';
import { initPayment } from '../payment/payment.service.js';
import type { CheckoutInput, OrdersQuery, UpdateOrderStatusInput } from './order.validation.js';
import { ALLOWED_TRANSITIONS, type OrderStatus } from '../../config/constants.js';
import config from '../../config/index.js';
import ApiError from '../../utils/ApiError.js';
import { buildMeta, getPagination, parseObjectId, round2 } from '../../utils/helpers.js';
import { restockOrderItems } from '../../utils/inventory.js';
import { getExpiredOfferProductIds } from '../offer/offer.helpers.js';
import { sendOrderEmail, type OrderEmailEvent } from '../../config/mailer.js';

function generateOrderNumber(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `GB-${yy}${mm}${dd}-${suffix}`;
}

export async function checkout(
  authUserId: string,
  customer: { _id: Types.ObjectId; name: string; email: string; phone?: string },
  input: CheckoutInput,
  requestOrigin?: string
) {
  const cart = await Cart.findOne({ userId: authUserId }).lean();
  if (!cart || !cart.items.length) {
    throw ApiError.badRequest('Your cart is empty', 'CART_EMPTY');
  }

  const expiredIds = await getExpiredOfferProductIds();

  if (input.idempotencyKey) {
    const existing = await Transaction.findOne({
      customerId: customer._id,
      idempotencyKey: input.idempotencyKey,
    }).lean();
    if (existing) {
      throw ApiError.conflict('This checkout was already processed', 'CHECKOUT_DUPLICATE', {
        transactionId: existing.transactionId,
      });
    }
  }

  const session = await mongoose.startSession();
  let checkoutGroupId = '';
  let transactionId = '';
  const orderIds: Types.ObjectId[] = [];
  const orderNumbers: string[] = [];
  const ordersSummary: { orderId: string; orderNumber: string; storeName: string; totalAmount: number }[] = [];

  try {
    await session.withTransaction(async () => {
      const productIds = cart.items.map((item) => item.productId);
      const products = await Product.find({ _id: { $in: productIds } }).session(session);
      const productMap = new Map(products.map((product) => [product._id.toString(), product]));

      // Validate cart items and cache their stores.
      const stores = new Map<string, { _id: Types.ObjectId; name: string }>();
      for (const item of cart.items) {
        const product = productMap.get(item.productId.toString());
        if (!product || !product.isActive) {
          throw ApiError.badRequest(
            'A product in your cart is no longer available',
            'PRODUCT_UNAVAILABLE'
          );
        }
        if (expiredIds.has(product._id.toString())) {
          throw ApiError.conflict(
            'An item in your cart is from an offer that has ended. Remove it to continue.',
            'OFFER_ENDED'
          );
        }
        const store = await Store.findOne({
          _id: product.storeId,
          approvalStatus: 'approved',
          isActive: true,
        }).session(session);
        if (!store) {
          throw ApiError.badRequest(
            'A store in your cart is not available',
            'STORE_UNAVAILABLE'
          );
        }
        stores.set(store._id.toString(), { _id: store._id, name: store.name });
        if (item.quantity > product.stock) {
          throw ApiError.conflict(
            `Not enough stock for ${product.name}`,
            'INSUFFICIENT_STOCK',
            { productId: product._id, stock: product.stock, requested: item.quantity }
          );
        }
      }

      // Group items by store.
      const groups = new Map<
        string,
        {
          store: { _id: Types.ObjectId; name: string };
          items: {
            productId: Types.ObjectId;
            name: string;
            image: string;
            unit: string;
            unitPrice: number;
            regularPriceAtPurchase: number;
            quantity: number;
            lineTotal: number;
          }[];
          subtotal: number;
        }
      >();

      for (const item of cart.items) {
        const product = productMap.get(item.productId.toString())!;
        const store = stores.get(product.storeId.toString())!;
        const hasDiscount =
          product.discountedPrice != null && product.discountedPrice < product.regularPrice;
        const unitPrice = hasDiscount ? (product.discountedPrice as number) : product.regularPrice;
        const lineTotal = round2(unitPrice * item.quantity);

        const existing = groups.get(store._id.toString()) ?? {
          store,
          items: [],
          subtotal: 0,
        };
        existing.items.push({
          productId: product._id,
          name: product.name,
          image: product.image,
          unit: product.unit,
          unitPrice,
          regularPriceAtPurchase: product.regularPrice,
          quantity: item.quantity,
          lineTotal,
        });
        existing.subtotal = round2(existing.subtotal + lineTotal);
        groups.set(store._id.toString(), existing);
      }

      // Conditional stock decrement.
      for (const item of cart.items) {
        const updated = await Product.findOneAndUpdate(
          { _id: item.productId, isActive: true, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } },
          { session, new: true }
        );
        if (!updated) {
          throw ApiError.conflict(
            'Stock changed while checking out. Please review your cart.',
            'INSUFFICIENT_STOCK'
          );
        }
      }

      checkoutGroupId = `CG-${Date.now().toString(36).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;
      transactionId = `GB${Date.now().toString(36).toUpperCase()}${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`.slice(0, 30);

      let storeIndex = 0;
      for (const group of groups.values()) {
        const orderNumber = generateOrderNumber();
        const deliveryCharge = storeIndex === 0 ? config.deliveryCharge : 0;
        storeIndex += 1;
        const totalAmount = round2(group.subtotal + deliveryCharge);

        const createdOrders = await Order.create(
          [
            {
              orderNumber,
              checkoutGroupId,
              customerId: customer._id,
              storeId: group.store._id,
              items: group.items,
              deliveryInfo: input.deliveryInfo,
              subtotal: group.subtotal,
              discount: 0,
              deliveryCharge,
              totalAmount,
              paymentMethod: 'SSLCOMMERZ',
              paymentStatus: 'Unpaid',
              transactionId,
              orderStatus: 'pending',
              statusHistory: [
                {
                  status: 'pending',
                  changedBy: customer._id,
                  note: 'Order created',
                  changedAt: new Date(),
                },
              ],
            },
          ],
          { session }
        );

        const created = createdOrders[0];
        orderIds.push(created._id);
        orderNumbers.push(orderNumber);
        ordersSummary.push({
          orderId: created._id.toString(),
          orderNumber,
          storeName: group.store.name,
          totalAmount,
        });
      }

      const totalAmount = round2(ordersSummary.reduce((sum, order) => sum + order.totalAmount, 0));

      await Transaction.create(
        [
          {
            transactionId,
            checkoutGroupId,
            orderIds,
            orderNumbers,
            customerId: customer._id,
            amount: totalAmount,
            currency: 'BDT',
            method: 'SSLCOMMERZ',
            status: 'pending',
            refundStatus: 'none',
            idempotencyKey: input.idempotencyKey,
          },
        ],
        { session }
      );
    });
  } catch (error) {
    session.endSession();
    throw error;
  }
  session.endSession();

  let redirectUrl = '';
  try {
    redirectUrl = await initPayment({
      transactionId,
      amount: ordersSummary.reduce((sum, order) => sum + order.totalAmount, 0),
      customer,
      deliveryInfo: input.deliveryInfo,
      requestOrigin,
    });
  } catch (error) {
    await rollbackFailedCheckout({ transactionId, orderIds });
    throw ApiError.badGateway(
      'Payment gateway initialization failed. Please try again.',
      'PAYMENT_INIT_FAILED'
    );
  }

  return {
    checkoutGroupId,
    transactionId,
    redirectUrl,
    orders: ordersSummary,
  };
}

async function rollbackFailedCheckout(params: {
  transactionId: string;
  orderIds: Types.ObjectId[];
}) {
  const orders = await Order.find({ _id: { $in: params.orderIds } });
  for (const order of orders) {
    await restockOrderItems(order.items);
  }
  await Order.updateMany(
    { _id: { $in: params.orderIds } },
    {
      $set: { orderStatus: 'cancelled', paymentStatus: 'Failed' },
      $push: {
        statusHistory: {
          status: 'cancelled',
          changedBy: orders[0]?.customerId,
          note: 'Payment initialization failed',
          changedAt: new Date(),
        },
      },
    }
  );
  await Transaction.updateOne(
    { transactionId: params.transactionId },
    { $set: { status: 'failed' } }
  );
}

async function notifyOrderEmail(
  order: { customerId: Types.ObjectId; orderNumber: string; totalAmount: number; items: { name: string; quantity: number; unitPrice: number }[]; cancelReason?: string },
  event: OrderEmailEvent,
  options: { cancelReason?: string; refundPending?: boolean } = {}
) {
  try {
    const customer = await User.findById(order.customerId).select('name email').lean();
    if (!customer?.email) return;
    await sendOrderEmail({
      event,
      to: customer.email,
      customerName: customer.name,
      order: {
        orderNumber: order.orderNumber,
        totalAmount: order.totalAmount,
        items: order.items,
        cancelReason: options.cancelReason ?? order.cancelReason,
      },
      refundPending: options.refundPending,
      ordersUrl: `${config.clientUrl}/dashboard/customer/orders`,
    });
  } catch (error) {
    console.error(
      `[orders] Could not send ${event} email for ${order.orderNumber}:`,
      error instanceof Error ? error.message : error
    );
  }
}

const STATUS_EMAIL_EVENTS: Partial<Record<OrderStatus, OrderEmailEvent>> = {
  confirmed: 'confirmed',
  out_for_delivery: 'out_for_delivery',
  delivered: 'delivered',
  cancelled: 'cancelled',
};

export async function getMyOrders(customerId: Types.ObjectId, query: OrdersQuery) {
  const { page, limit, skip } = getPagination(query.page, query.limit);
  const filter: Record<string, unknown> = { customerId };
  if (query.status) filter.orderStatus = query.status;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('storeId', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
  ]);

  return { items: orders, meta: buildMeta(page, limit, total) };
}

export async function getOrderById(
  id: string,
  requester: { _id: Types.ObjectId; role: string; authUserId: string }
) {
  const orderId = parseObjectId(id, 'order id');
  const order = await Order.findById(orderId).populate('storeId', 'name').lean();
  if (!order) throw ApiError.notFound('Order not found', 'ORDER_NOT_FOUND');

  if (requester.role === 'admin') return order;
  if (requester.role === 'customer' && order.customerId.toString() === requester._id.toString()) {
    return order;
  }
  if (requester.role === 'manager') {
    const store = await Store.findOne({ managerId: requester.authUserId }).lean();
    if (store && order.storeId.toString() === store._id.toString()) return order;
  }

  throw ApiError.notFound('Order not found', 'ORDER_NOT_FOUND');
}

export async function cancelOrder(
  id: string,
  customer: { _id: Types.ObjectId },
  reason?: string
) {
  const orderId = parseObjectId(id, 'order id');
  const order = await Order.findById(orderId);
  if (!order) throw ApiError.notFound('Order not found', 'ORDER_NOT_FOUND');
  if (order.customerId.toString() !== customer._id.toString()) {
    throw ApiError.notFound('Order not found', 'ORDER_NOT_FOUND');
  }
  if (order.orderStatus !== 'pending') {
    throw ApiError.badRequest(
      'Only pending orders can be cancelled',
      'ORDER_NOT_CANCELLABLE'
    );
  }

  const wasPaid = order.paymentStatus === 'Paid';
  order.orderStatus = 'cancelled';
  order.cancelReason = reason;
  order.paymentStatus = wasPaid ? 'Paid' : 'Cancelled';
  order.statusHistory.push({
    status: 'cancelled',
    changedBy: customer._id,
    note: reason ? `Cancelled by customer: ${reason}` : 'Cancelled by customer',
    changedAt: new Date(),
  });
  await order.save();

  await restockOrderItems(order.items);

  if (wasPaid) {
    await Transaction.updateOne(
      { transactionId: order.transactionId },
      { $set: { refundStatus: 'manual_refund_pending' } }
    );
  }

  await notifyOrderEmail(order, 'cancelled', { cancelReason: reason });
  if (wasPaid) await notifyOrderEmail(order, 'refund_pending', { cancelReason: reason });

  return order;
}

export async function getStoreOrders(storeId: Types.ObjectId, query: OrdersQuery) {
  const { page, limit, skip } = getPagination(query.page, query.limit);
  const filter: Record<string, unknown> = { storeId };
  if (query.needsConfirmation === 'true') {
    filter.orderStatus = 'pending';
    filter.paymentStatus = 'Paid';
  } else if (query.status) {
    filter.orderStatus = query.status;
  }

  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Order.countDocuments(filter),
  ]);

  return { items: orders, meta: buildMeta(page, limit, total) };
}

export async function updateOrderStatus(
  id: string,
  store: { _id: Types.ObjectId; managerId?: string },
  actorId: Types.ObjectId,
  input: UpdateOrderStatusInput
) {
  const orderId = parseObjectId(id, 'order id');
  const order = await Order.findOne({ _id: orderId, storeId: store._id });
  if (!order) throw ApiError.notFound('Order not found', 'ORDER_NOT_FOUND');

  const allowed = ALLOWED_TRANSITIONS[order.orderStatus as OrderStatus];
  if (!allowed.includes(input.status as OrderStatus)) {
    throw ApiError.badRequest(
      `Cannot move order from ${order.orderStatus} to ${input.status}`,
      'INVALID_STATUS_TRANSITION'
    );
  }

  if (input.status === 'confirmed' && order.paymentStatus !== 'Paid') {
    throw ApiError.conflict(
      'Order payment must be completed before confirmation',
      'PAYMENT_REQUIRED'
    );
  }

  const previousStatus = order.orderStatus;
  order.orderStatus = input.status as OrderStatus;
  order.statusHistory.push({
    status: input.status as OrderStatus,
    changedBy: actorId,
    note: input.note,
    changedAt: new Date(),
  });

  if (input.status === 'cancelled') {
    order.cancelReason = input.note;
    await restockOrderItems(order.items);
    if (order.paymentStatus === 'Paid') {
      order.paymentStatus = 'Paid';
      await Transaction.updateOne(
        { transactionId: order.transactionId },
        { $set: { refundStatus: 'manual_refund_pending' } }
      );
    } else {
      order.paymentStatus = 'Cancelled';
    }
  }

  await order.save();

  const emailEvent = STATUS_EMAIL_EVENTS[order.orderStatus];
  if (emailEvent) {
    const cancelReason = order.orderStatus === 'cancelled' ? (input.note ?? order.cancelReason) : undefined;
    await notifyOrderEmail(order, emailEvent, { cancelReason });
    if (order.orderStatus === 'cancelled' && order.paymentStatus === 'Paid') {
      await notifyOrderEmail(order, 'refund_pending', { cancelReason, refundPending: true });
    }
  }

  return { order, previousStatus };
}
