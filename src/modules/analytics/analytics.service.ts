import { Order } from '../order/order.model.js';
import { Product } from '../product/product.model.js';
import { Store } from '../store/store.model.js';
import { Transaction } from '../payment/payment.model.js';
import { User } from '../user/user.model.js';
import type { Types } from 'mongoose';
import { ACTIVE_ORDER_STATUSES, LOW_STOCK_MAX } from '../../config/constants.js';
import ApiError from '../../utils/ApiError.js';

const sixMonthsAgo = () => {
  const date = new Date();
  date.setMonth(date.getMonth() - 5);
  date.setDate(1);
  date.setHours(0, 0, 0, 0);
  return date;
};

export async function getAdminAnalytics() {
  const [
    totalRevenueAgg,
    totalOrders,
    totalCustomers,
    totalManagers,
    pendingManagerRequests,
    totalStores,
    pendingStores,
    totalProducts,
    lowStockCount,
  ] = await Promise.all([
    Transaction.aggregate<{ total: number }>([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    Order.countDocuments({ orderStatus: { $ne: 'cancelled' } }),
    User.countDocuments({ role: 'customer' }),
    User.countDocuments({ role: 'manager', managerApprovalStatus: 'approved' }),
    User.countDocuments({ role: 'manager', managerApprovalStatus: 'pending' }),
    Store.countDocuments({ approvalStatus: 'approved' }),
    Store.countDocuments({ approvalStatus: 'pending' }),
    Product.countDocuments({ isActive: true }),
    Product.countDocuments({ isActive: true, stock: { $lte: LOW_STOCK_MAX } }),
  ]);

  const [monthlyRevenue, orderStatusBreakdown, recentTransactions, lowStockProducts] = await Promise.all([
    Transaction.aggregate<{ month: string; revenue: number }>([
      { $match: { status: 'paid', createdAt: { $gte: sixMonthsAgo() } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, revenue: { $sum: '$amount' } } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, month: '$_id', revenue: 1 } },
    ]),
    Order.aggregate<{ status: string; count: number }>([
      { $group: { _id: '$orderStatus', count: { $sum: 1 } } },
      { $project: { _id: 0, status: '$_id', count: 1 } },
      { $sort: { count: -1 } },
    ]),
    Transaction.find({})
      .populate('customerId', 'name email')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    Product.find({ isActive: true, stock: { $lte: LOW_STOCK_MAX } })
      .select('name storeName unit stock category')
      .sort({ stock: 1, name: 1 })
      .limit(10)
      .lean(),
  ]);

  return {
    kpis: {
      totalRevenue: totalRevenueAgg[0]?.total ?? 0,
      totalOrders,
      totalCustomers,
      totalManagers,
      pendingManagerRequests,
      totalStores,
      pendingStores,
      totalProducts,
      lowStockProducts: lowStockCount,
    },
    charts: {
      monthlyRevenue,
      orderStatusBreakdown,
      recentTransactions,
      lowStockProducts,
    },
  };
}

export async function getManagerAnalytics(authUserId: string) {
  const store = await Store.findOne({ managerId: authUserId });
  if (!store) {
    throw ApiError.forbidden('Approved store required', 'STORE_NOT_APPROVED');
  }

  const storeId = store._id;

  const [
    totalSalesAgg,
    totalOrders,
    pendingOrders,
    processingOrders,
    deliveredOrders,
    cancelledOrders,
    totalProducts,
    lowStockProducts,
  ] = await Promise.all([
    Order.aggregate<{ total: number }>([
      { $match: { storeId, orderStatus: 'delivered' } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } },
    ]),
    Order.countDocuments({ storeId, orderStatus: { $ne: 'cancelled' } }),
    Order.countDocuments({ storeId, orderStatus: 'pending', paymentStatus: 'Paid' }),
    Order.countDocuments({ storeId, orderStatus: { $in: ['confirmed', 'processing'] } }),
    Order.countDocuments({ storeId, orderStatus: 'delivered' }),
    Order.countDocuments({ storeId, orderStatus: 'cancelled' }),
    Product.countDocuments({ storeId, isActive: true }),
    Product.countDocuments({ storeId, isActive: true, stock: { $gte: 1, $lte: LOW_STOCK_MAX } }),
  ]);

  const [monthlySales, topProducts] = await Promise.all([
    Order.aggregate<{ month: string; sales: number }>([
      { $match: { storeId, orderStatus: 'delivered', createdAt: { $gte: sixMonthsAgo() } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, sales: { $sum: '$totalAmount' } } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, month: '$_id', sales: 1 } },
    ]),
    Order.aggregate<{
      productId: unknown;
      name: string;
      unitsSold: number;
      revenue: number;
    }>([
      { $match: { storeId, orderStatus: 'delivered' } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.productId',
          name: { $first: '$items.name' },
          unitsSold: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.lineTotal' },
        },
      },
      { $sort: { unitsSold: -1 } },
      { $limit: 5 },
      { $project: { _id: 0, productId: '$_id', name: 1, unitsSold: 1, revenue: 1 } },
    ]),
  ]);

  return {
    kpis: {
      totalSales: totalSalesAgg[0]?.total ?? 0,
      totalOrders,
      pendingOrders,
      processingOrders,
      deliveredOrders,
      cancelledOrders,
      totalProducts,
      lowStockProducts,
    },
    charts: {
      monthlySales,
      topProducts,
    },
  };
}

export async function getCustomerAnalytics(customerId: Types.ObjectId) {
  const [totalOrders, activeOrders, deliveredOrders, cancelledOrders, totalSpentAgg, recentOrders] =
    await Promise.all([
      Order.countDocuments({ customerId }),
      Order.countDocuments({ customerId, orderStatus: { $in: ACTIVE_ORDER_STATUSES } }),
      Order.countDocuments({ customerId, orderStatus: 'delivered' }),
      Order.countDocuments({ customerId, orderStatus: 'cancelled' }),
      Order.aggregate<{ total: number }>([
        { $match: { customerId, paymentStatus: 'Paid' } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
      Order.find({ customerId }).sort({ createdAt: -1 }).limit(5).lean(),
    ]);

  return {
    kpis: {
      totalOrders,
      activeOrders,
      deliveredOrders,
      cancelledOrders,
      totalSpent: totalSpentAgg[0]?.total ?? 0,
    },
    recentOrders,
  };
}
