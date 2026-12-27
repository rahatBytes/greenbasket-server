export const ROLES = ['admin', 'manager', 'customer'] as const;
export type Role = (typeof ROLES)[number];

export const ACCOUNT_STATUSES = ['active', 'suspended'] as const;
export const MANAGER_APPROVAL_STATUSES = ['not_applicable', 'pending', 'approved', 'rejected'] as const;
export const STORE_APPROVAL_STATUSES = ['pending', 'approved', 'rejected'] as const;

export const CATEGORIES = [
  'Vegetables',
  'Fruits',
  'Dairy & Eggs',
  'Meat & Fish',
  'Rice & Grains',
  'Snacks',
  'Beverages',
  'Spices',
  'Bakery',
  'Others',
] as const;

export const ORDER_STATUS = [
  'pending',
  'confirmed',
  'processing',
  'ready_for_delivery',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUS)[number];

export const ACTIVE_ORDER_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'ready_for_delivery',
  'out_for_delivery',
] as const satisfies readonly OrderStatus[];

export const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['ready_for_delivery'],
  ready_for_delivery: ['out_for_delivery'],
  out_for_delivery: ['delivered'],
  delivered: [],
  cancelled: [],
};

export const ORDER_PAYMENT_STATUSES = ['Unpaid', 'Paid', 'Failed', 'Cancelled'] as const;
export const TRANSACTION_STATUSES = ['pending', 'paid', 'failed', 'cancelled'] as const;
export const REFUND_STATUSES = ['none', 'manual_refund_pending'] as const;

export const DELIVERY_CHARGE = 60;
export const LOW_STOCK_MAX = 5;

export const PAYMENT_METHODS = [
  {
    code: 'SSLCOMMERZ',
    name: 'SSLCommerz',
    description: 'Pay securely with SSLCommerz (cards, mobile banking and internet banking).',
  },
] as const;
