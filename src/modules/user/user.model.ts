import mongoose, { Schema, model, type Model, type Types } from 'mongoose';
import { ACCOUNT_STATUSES, MANAGER_APPROVAL_STATUSES, ROLES } from '../../config/constants.js';

export type UserRole = (typeof ROLES)[number];
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
export type ManagerApprovalStatus = (typeof MANAGER_APPROVAL_STATUSES)[number];

export interface IUser {
  authUserId: string;
  name: string;
  email: string;
  photoURL?: string;
  phone?: string;
  address?: string;
  role: UserRole;
  accountStatus: AccountStatus;
  managerApprovalStatus: ManagerApprovalStatus;
  rejectionReason?: string;
  storeId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    authUserId: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    photoURL: { type: String, trim: true },
    phone: { type: String, trim: true, maxlength: 20 },
    address: { type: String, trim: true, maxlength: 300 },
    role: { type: String, enum: ROLES, default: 'customer' },
    accountStatus: { type: String, enum: ACCOUNT_STATUSES, default: 'active' },
    managerApprovalStatus: {
      type: String,
      enum: MANAGER_APPROVAL_STATUSES,
      default: 'not_applicable',
    },
    rejectionReason: { type: String, trim: true, maxlength: 300 },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', default: null },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, managerApprovalStatus: 1 });

export const User: Model<IUser> =
  (mongoose.models.User as Model<IUser> | undefined) ?? model<IUser>('User', userSchema);

export default User;
