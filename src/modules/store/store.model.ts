import mongoose, { Schema, model, type Model } from 'mongoose';
import { STORE_APPROVAL_STATUSES } from '../../config/constants.js';

export type StoreApprovalStatus = (typeof STORE_APPROVAL_STATUSES)[number];

export interface IStore {
  name: string;
  description?: string;
  address?: string;
  phone?: string;
  coverImage?: string;
  managerId: string;
  createdByAdminId?: string;
  approvalStatus: StoreApprovalStatus;
  rejectionReason?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const storeSchema = new Schema<IStore>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000 },
    address: { type: String, trim: true, maxlength: 300 },
    phone: { type: String, trim: true, maxlength: 20 },
    coverImage: { type: String, trim: true },
    managerId: { type: String, required: true, unique: true },
    createdByAdminId: { type: String },
    approvalStatus: { type: String, enum: STORE_APPROVAL_STATUSES, default: 'pending' },
    rejectionReason: { type: String, trim: true, maxlength: 300 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

storeSchema.index({ approvalStatus: 1, isActive: 1 });

export const Store: Model<IStore> =
  (mongoose.models.Store as Model<IStore> | undefined) ?? model<IStore>('Store', storeSchema);

export default Store;
