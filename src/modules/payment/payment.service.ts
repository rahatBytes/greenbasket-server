import SSLCommerzPayment from 'sslcommerz-lts';
import type { Types } from 'mongoose';
import { Transaction } from './payment.model.js';
import { Order } from '../order/order.model.js';
import { User } from '../user/user.model.js';
import { Cart } from '../cart/cart.model.js';
import config from '../../config/index.js';
import ApiError from '../../utils/ApiError.js';
import { buildMeta, escapeRegex, getPagination } from '../../utils/helpers.js';
import { restockOrderItems } from '../../utils/inventory.js';
import { sendOrderEmail } from '../../config/mailer.js';

type DeliveryInfo = { customerName: string; contactNumber: string; deliveryAddress: string };

const LOCAL_HOST_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

// SSLCommerz calls back the public server origin. If SERVER_URL is missing or
// points to localhost (e.g. a stale Vercel env), use the origin this request
// actually reached instead so the gateway callback can never target localhost.
export function resolveCallbackBaseUrl(requestOrigin?: string): string {
  const configured = config.serverUrl;
  if (configured && !LOCAL_HOST_RE.test(configured)) return configured;
  const origin = requestOrigin?.trim().replace(/\/+$/, '');
  if (origin && !LOCAL_HOST_RE.test(origin)) return origin;
  return origin || configured;
}

export async function initPayment(params: {
  transactionId: string;
  amount: number;
  customer: { name: string; email: string; phone?: string };
  deliveryInfo: DeliveryInfo;
  requestOrigin?: string;
}) {
  const ssl = new SSLCommerzPayment(config.sslStoreId, config.sslStorePass, config.sslIsLive);
  const callbackBaseUrl = resolveCallbackBaseUrl(params.requestOrigin);
  const payload = {
    total_amount: params.amount,
    currency: 'BDT',
    tran_id: params.transactionId,
    success_url: `${callbackBaseUrl}/api/v1/payments/ssl/success`,
    fail_url: `${callbackBaseUrl}/api/v1/payments/ssl/fail`,
    cancel_url: `${callbackBaseUrl}/api/v1/payments/ssl/cancel`,
    ipn_url: `${callbackBaseUrl}/api/v1/payments/ssl/ipn`,
    product_name: 'GreenBasket Order',
    product_category: 'grocery',
    product_profile: 'general',
    cus_name: params.customer.name,
    cus_email: params.customer.email,
    cus_phone: params.customer.phone || '01700000000',
    cus_add1: params.deliveryInfo.deliveryAddress,
    cus_city: 'Dhaka',
    cus_country: 'Bangladesh',
    shipping_method: 'NO',
  };

  const response = await ssl.init(payload);
  if (!response?.GatewayPageURL) {
    throw new Error(response?.failedreason || 'SSLCommerz initialization failed');
  }
  return response.GatewayPageURL;
}

async function markTerminal(
  transactionId: string,
  result: 'failed' | 'cancelled',
  note: string,
  metadata?: unknown
) {
  const tx = await Transaction.findOne({ transactionId });
  if (!tx) throw ApiError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');
  if (tx.status !== 'pending') return tx;

  const claimed = await Transaction.findOneAndUpdate(
    { _id: tx._id, status: 'pending' },
    { $set: { status: result, rawGatewayMetadata: metadata } },
    { new: true }
  );
  if (!claimed) {
    const latest = await Transaction.findById(tx._id);
    return latest ?? tx;
  }

  const orders = await Order.find({ _id: { $in: tx.orderIds } });
  for (const order of orders) {
    if (order.orderStatus !== 'cancelled') await restockOrderItems(order.items);
  }
  await Order.updateMany(
    { _id: { $in: tx.orderIds }, orderStatus: { $ne: 'cancelled' } },
    {
      $set: {
        orderStatus: 'cancelled',
        paymentStatus: result === 'failed' ? 'Failed' : 'Cancelled',
      },
      $push: {
        statusHistory: {
          status: 'cancelled',
          changedBy: tx.customerId,
          note,
          changedAt: new Date(),
        },
      },
    }
  );

  return claimed;
}

export async function syncPaymentResult(params: {
  tranId: string;
  outcome: 'success' | 'fail' | 'cancel';
  valId?: string;
  metadata?: unknown;
}) {
  const tx = await Transaction.findOne({ transactionId: params.tranId });
  if (!tx) throw ApiError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');

  // Terminal states are immutable.
  if (tx.status === 'paid' || tx.status === 'failed' || tx.status === 'cancelled') {
    return tx;
  }

  if (params.outcome === 'fail') {
    return markTerminal(params.tranId, 'failed', 'Payment failed at gateway', params.metadata);
  }
  if (params.outcome === 'cancel') {
    return markTerminal(
      params.tranId,
      'cancelled',
      'Payment cancelled by customer',
      params.metadata
    );
  }

  // Success path: SSLCommerz validation with val_id is mandatory.
  let isValid = Boolean(params.valId);
  if (params.valId) {
    try {
      const ssl = new SSLCommerzPayment(config.sslStoreId, config.sslStorePass, config.sslIsLive);
      const validation = await ssl.validate({ val_id: params.valId });
      const gatewayStatus = (validation.status ?? '').toUpperCase();
      isValid =
        gatewayStatus === 'VALID' || gatewayStatus === 'VALIDATED';
      if (isValid) {
        const amount = Number(validation.amount);
        if (!Number.isNaN(amount) && amount !== tx.amount) isValid = false;
        if (validation.currency && validation.currency !== 'BDT') isValid = false;
        if (validation.tran_id && validation.tran_id !== tx.transactionId) isValid = false;
      }
    } catch {
      isValid = false;
    }
  }

  if (!isValid) {
    return markTerminal(params.tranId, 'failed', 'Payment validation failed', params.metadata);
  }

  const claimed = await Transaction.findOneAndUpdate(
    { _id: tx._id, status: 'pending' },
    {
      $set: {
        status: 'paid',
        gatewayReference: params.valId,
        paidAt: new Date(),
        rawGatewayMetadata: params.metadata,
      },
    },
    { new: true }
  );
  if (!claimed) {
    const latest = await Transaction.findById(tx._id);
    return latest ?? tx;
  }

  await Order.updateMany(
    { _id: { $in: tx.orderIds } },
    {
      $set: { paymentStatus: 'Paid' },
      $push: {
        statusHistory: {
          status: 'pending',
          changedBy: tx.customerId,
          note: 'Payment confirmed by gateway',
          changedAt: new Date(),
        },
      },
    }
  );

  const customer = await User.findById(tx.customerId);
  if (customer) {
    await Cart.deleteOne({ userId: customer.authUserId });
  }

  try {
    const paidOrders = await Order.find({ _id: { $in: tx.orderIds } })
      .select('orderNumber totalAmount items')
      .lean();
    if (customer?.email) {
      for (const order of paidOrders) {
        await sendOrderEmail({
          event: 'payment_success',
          to: customer.email,
          customerName: customer.name,
          order: {
            orderNumber: order.orderNumber,
            totalAmount: order.totalAmount,
            items: order.items,
          },
          ordersUrl: `${config.clientUrl}/dashboard/customer/orders`,
        });
      }
    }
  } catch (error) {
    console.error(
      `[payments] Could not send payment success email for ${tx.transactionId}:`,
      error instanceof Error ? error.message : error
    );
  }

  return claimed;
}

export async function getTransactionById(transactionId: string) {
  const transaction = await Transaction.findOne({ transactionId });
  if (!transaction) throw ApiError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');
  return transaction;
}

export async function listTransactions(query: {
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const { page, limit, skip } = getPagination(query.page, query.limit);

  const filter: Record<string, unknown> = {};
  if (query.status && query.status !== 'all') filter.status = query.status;
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ transactionId: regex }, { checkoutGroupId: regex }, { orderNumbers: regex }];
  }

  const [items, total] = await Promise.all([
    Transaction.find(filter)
      .populate('customerId', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Transaction.countDocuments(filter),
  ]);

  return { items, meta: buildMeta(page, limit, total) };
}
