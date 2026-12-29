import type { Types } from 'mongoose';
import { User } from './user.model.js';
import type {
  CompleteRegistrationInput,
  ManagerApprovalInput,
  ManagersQuery,
  ManagerStatusInput,
  UpdateProfileInput,
} from './user.validation.js';
import { buildMeta, escapeRegex, getPagination, parseObjectId } from '../../utils/helpers.js';
import ApiError from '../../utils/ApiError.js';

type AuthUser = {
  id: string;
  email: string;
  name: string;
  image?: string | null | undefined;
};

const USER_PUBLIC_FIELDS =
  'name email photoURL phone address role accountStatus managerApprovalStatus rejectionReason storeId createdAt updatedAt';

export async function getUserProfile(userId: string | Types.ObjectId) {
  const profile = await User.findById(userId).populate(
    'storeId',
    'name approvalStatus isActive rejectionReason'
  );
  if (!profile) throw ApiError.notFound('User profile not found');
  return profile;
}

export async function completeRegistration(authUser: AuthUser, input: CompleteRegistrationInput) {
  const existing = await User.findOne({ authUserId: authUser.id });
  if (existing) return getUserProfile(existing._id);

  try {
    const created = await User.create({
      authUserId: authUser.id,
      email: authUser.email.toLowerCase(),
      name: input.name ?? authUser.name,
      photoURL: input.photoURL || authUser.image || undefined,
      phone: input.phone,
      address: input.address || undefined,
      role: input.role,
      managerApprovalStatus: input.role === 'manager' ? 'pending' : 'not_applicable',
    });
    return getUserProfile(created._id);
  } catch (error) {
    const code = (error as { code?: number }).code;
    if (code === 11000) {
      const raced = await User.findOne({ authUserId: authUser.id });
      if (raced) return getUserProfile(raced._id);
    }
    throw error;
  }
}

export async function updateProfile(userId: string | Types.ObjectId, input: UpdateProfileInput) {
  const update: Record<string, unknown> = {};
  const unset: Record<string, ''> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.phone !== undefined) update.phone = input.phone;
  if (input.address !== undefined) update.address = input.address;
  if (input.photoURL !== undefined) {
    if (input.photoURL) update.photoURL = input.photoURL;
    else unset.photoURL = '';
  }

  const operation: Record<string, unknown> = {};
  if (Object.keys(update).length > 0) operation.$set = update;
  if (Object.keys(unset).length > 0) operation.$unset = unset;

  const updated = await User.findByIdAndUpdate(userId, operation, {
    new: true,
    runValidators: true,
  });
  if (!updated) throw ApiError.notFound('User profile not found');
  return getUserProfile(updated._id);
}

export async function listManagers(query: ManagersQuery) {
  const { page, limit, skip } = getPagination(query.page, query.limit);
  const filter: Record<string, unknown> = { role: 'manager' };

  if (query.status && query.status !== 'all') {
    filter.managerApprovalStatus = query.status;
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }

  const [items, total] = await Promise.all([
    User.find(filter)
      .select(USER_PUBLIC_FIELDS)
      .populate('storeId', 'name approvalStatus isActive')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return { items, meta: buildMeta(page, limit, total) };
}

export async function updateManagerApproval(id: string, input: ManagerApprovalInput) {
  const managerId = parseObjectId(id, 'manager id');
  const manager = await User.findOne({ _id: managerId, role: 'manager' });
  if (!manager) throw ApiError.notFound('Manager not found');

  manager.managerApprovalStatus = input.decision;
  manager.rejectionReason = input.decision === 'rejected' ? input.reason : undefined;
  await manager.save();

  return manager.populate('storeId', 'name approvalStatus isActive');
}

export async function updateManagerStatus(id: string, input: ManagerStatusInput) {
  const managerId = parseObjectId(id, 'manager id');
  const manager = await User.findOneAndUpdate(
    { _id: managerId, role: 'manager' },
    { $set: { accountStatus: input.accountStatus } },
    { new: true }
  ).populate('storeId', 'name approvalStatus isActive');
  if (!manager) throw ApiError.notFound('Manager not found');
  return manager;
}
