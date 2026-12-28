import mongoose, { Schema, model, type Model, type Types } from 'mongoose';
import { REFUND_STATUSES, TRANSACTION_STATUSES } from '../../config/constants.js';

export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export interface ITransaction {
  transactionId: string;
  checkoutGroupId: string;
  orderIds: Types.ObjectId[];
  orderNumbers: string[];
  customerId: Types.ObjectId;
  amount: number;
  currency: string;
  method: 'SSLCOMMERZ';
  status: TransactionStatus;
  gatewayReference?: string;
  paidAt?: Date;
  refundStatus: RefundStatus;
  rawGatewayMetadata?: unknown;
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const transactionSchema = new Schema<ITransaction>(
  {
    transactionId: { type: String, required: true, unique: true },
    checkoutGroupId: { type: String, required: true, index: true },
    orderIds: { type: [Schema.Types.ObjectId], ref: 'Order', default: [] },
    orderNumbers: { type: [String], default: [] },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'BDT' },
    method: { type: String, enum: ['SSLCOMMERZ'], default: 'SSLCOMMERZ' },
    status: { type: String, enum: TRANSACTION_STATUSES, default: 'pending' },
    gatewayReference: { type: String, trim: true },
    paidAt: { type: Date },
    refundStatus: { type: String, enum: REFUND_STATUSES, default: 'none' },
    rawGatewayMetadata: { type: Schema.Types.Mixed },
    idempotencyKey: { type: String, trim: true, sparse: true },
  },
  { timestamps: true }
);

transactionSchema.index({ status: 1, createdAt: -1 });

export const Transaction: Model<ITransaction> =
  (mongoose.models.Transaction as Model<ITransaction> | undefined) ??
  model<ITransaction>('Transaction', transactionSchema);

export default Transaction;
