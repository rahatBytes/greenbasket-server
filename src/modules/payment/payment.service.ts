import SSLCommerzPayment from 'sslcommerz-lts';
import type { Types } from 'mongoose';
import { Transaction } from './payment.model';
import { Order } from '../order/order.model';
import { Product } from '../product/product.model';
import { User } from '../user/user.model';
import { Cart } from '../cart/cart.model';
import config from '../../config';
import ApiError from '../../utils/ApiError';

type DeliveryInfo = { customerName: string; contactNumber: string; deliveryAddress: string };

export async function initPayment(params: {
  transactionId: string;
  amount: number;
  customer: { name: string; email: string; phone?: string };
  deliveryInfo: DeliveryInfo;
}) {
  const ssl = new SSLCommerzPayment(config.sslStoreId, config.sslStorePass, config.sslIsLive);
  const payload = {
    total_amount: params.amount,
    currency: 'BDT',
    tran_id: params.transactionId,
    success_url: `${config.serverUrl}/api/v1/payments/ssl/success`,
    fail_url: `${config.serverUrl}/api/v1/payments/ssl/fail`,
    cancel_url: `${config.serverUrl}/api/v1/payments/ssl/cancel`,
    ipn_url: `${config.serverUrl}/api/v1/payments/ssl/ipn`,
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

async function restockOrderItems(items: { productId: Types.ObjectId; quantity: number }[]) {
  const bulk = items.map((item) => ({
    updateOne: { filter: { _id: item.productId }, update: { $inc: { stock: item.quantity } } },
  }));
  if (bulk.length > 0) await Product.bulkWrite(bulk);
}

async function markFailed(transactionId: string, note: string, metadata?: unknown) {
  const tx = await Transaction.findOne({ transactionId });
  if (!tx) throw ApiError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');
  if (tx.status !== 'pending') return tx;

  const claimed = await Transaction.findOneAndUpdate(
    { _id: tx._id, status: 'pending' },
    { $set: { status: 'failed', rawGatewayMetadata: metadata } },
    { new: true }
  );
  if (!claimed) {
    const latest = await Transaction.findById(tx._id);
    return latest ?? tx;
  }

  const orders = await Order.find({ _id: { $in: tx.orderIds } });
  for (const order of orders) await restockOrderItems(order.items);
  await Order.updateMany(
    { _id: { $in: tx.orderIds } },
    {
      $set: { orderStatus: 'cancelled', paymentStatus: 'Failed' },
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

async function markCancelled(transactionId: string, note: string, metadata?: unknown) {
  const tx = await Transaction.findOne({ transactionId });
  if (!tx) throw ApiError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');
  if (tx.status !== 'pending') return tx;

  const claimed = await Transaction.findOneAndUpdate(
    { _id: tx._id, status: 'pending' },
    { $set: { status: 'cancelled', rawGatewayMetadata: metadata } },
    { new: true }
  );
  if (!claimed) {
    const latest = await Transaction.findById(tx._id);
    return latest ?? tx;
  }

  const orders = await Order.find({ _id: { $in: tx.orderIds } });
  for (const order of orders) await restockOrderItems(order.items);
  await Order.updateMany(
    { _id: { $in: tx.orderIds } },
    {
      $set: { orderStatus: 'cancelled', paymentStatus: 'Cancelled' },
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
    return markFailed(params.tranId, 'Payment failed at gateway', params.metadata);
  }
  if (params.outcome === 'cancel') {
    return markCancelled(params.tranId, 'Payment cancelled by customer', params.metadata);
  }

  // Success path: validate with SSLCommerz when val_id is available.
  let isValid = true;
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
    return markFailed(params.tranId, 'Payment validation failed', params.metadata);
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
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(50, Math.max(1, query.limit ?? 10));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};
  if (query.status && query.status !== 'all') filter.status = query.status;
  if (query.search) {
    const regex = new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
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

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
