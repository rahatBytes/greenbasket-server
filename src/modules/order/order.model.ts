import mongoose, { Schema, model, type Model, type Types } from 'mongoose';
import { ORDER_PAYMENT_STATUSES, ORDER_STATUS } from '../../config/constants';

export type OrderStatus = (typeof ORDER_STATUS)[number];
export type OrderPaymentStatus = (typeof ORDER_PAYMENT_STATUSES)[number];

export interface IOrderItem {
  productId: Types.ObjectId;
  name: string;
  image: string;
  unit: string;
  unitPrice: number;
  regularPriceAtPurchase: number;
  quantity: number;
  lineTotal: number;
}

export interface IDeliveryInfo {
  customerName: string;
  contactNumber: string;
  deliveryAddress: string;
}

export interface IStatusHistoryEntry {
  status: OrderStatus;
  changedBy: Types.ObjectId;
  note?: string;
  changedAt: Date;
}

export interface IOrder {
  orderNumber: string;
  checkoutGroupId: string;
  customerId: Types.ObjectId;
  storeId: Types.ObjectId;
  items: IOrderItem[];
  deliveryInfo: IDeliveryInfo;
  subtotal: number;
  discount: number;
  deliveryCharge: number;
  totalAmount: number;
  paymentMethod: 'SSLCOMMERZ';
  paymentStatus: OrderPaymentStatus;
  transactionId: string;
  orderStatus: OrderStatus;
  statusHistory: IStatusHistoryEntry[];
  cancelReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    image: { type: String, required: true },
    unit: { type: String, required: true },
    unitPrice: { type: Number, required: true, min: 0 },
    regularPriceAtPurchase: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const statusHistorySchema = new Schema<IStatusHistoryEntry>(
  {
    status: { type: String, enum: ORDER_STATUS, required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, trim: true, maxlength: 300 },
    changedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true },
    checkoutGroupId: { type: String, required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true },
    items: { type: [orderItemSchema], required: true },
    deliveryInfo: {
      customerName: { type: String, required: true, trim: true },
      contactNumber: { type: String, required: true, trim: true },
      deliveryAddress: { type: String, required: true, trim: true },
    },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    deliveryCharge: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, enum: ['SSLCOMMERZ'], default: 'SSLCOMMERZ' },
    paymentStatus: { type: String, enum: ORDER_PAYMENT_STATUSES, default: 'Unpaid' },
    transactionId: { type: String, required: true },
    orderStatus: { type: String, enum: ORDER_STATUS, default: 'pending' },
    statusHistory: { type: [statusHistorySchema], default: [] },
    cancelReason: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

orderSchema.index({ customerId: 1, createdAt: -1 });
orderSchema.index({ storeId: 1, orderStatus: 1, createdAt: -1 });
orderSchema.index({ checkoutGroupId: 1 });

export const Order: Model<IOrder> =
  (mongoose.models.Order as Model<IOrder> | undefined) ?? model<IOrder>('Order', orderSchema);

export default Order;
