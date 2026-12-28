import { Store } from './store.model.js';
import { User } from '../user/user.model.js';
import type {
  AdminCreateStoreInput,
  AdminStoresQuery,
  AdminUpdateStoreInput,
  CreateStoreInput,
  StoreApprovalInput,
  UpdateStoreInput,
} from './store.validation.js';
import ApiError from '../../utils/ApiError.js';
import { buildMeta, escapeRegex, getPagination, parseObjectId } from '../../utils/helpers.js';

export async function listPublicStores() {
  return Store.find({ approvalStatus: 'approved', isActive: true })
    .select('name description address phone coverImage createdAt')
    .sort({ createdAt: -1 })
    .lean();
}

export async function getMyStore(authUserId: string) {
  const store = await Store.findOne({ managerId: authUserId });
  if (!store) throw ApiError.notFound('You have not created a store yet', 'STORE_NOT_FOUND');
  return store;
}

export async function createMyStore(authUserId: string, input: CreateStoreInput) {
  const existing = await Store.findOne({ managerId: authUserId });
  if (existing) {
    throw ApiError.conflict('You already have a store', 'STORE_ALREADY_EXISTS');
  }

  const store = await Store.create({
    name: input.name,
    description: input.description,
    address: input.address,
    phone: input.phone,
    coverImage: input.coverImage || undefined,
    managerId: authUserId,
    approvalStatus: 'pending',
    isActive: true,
  });

  await User.updateOne({ authUserId }, { $set: { storeId: store._id } });
  return store;
}

export async function updateMyStore(authUserId: string, input: UpdateStoreInput) {
  const store = await Store.findOne({ managerId: authUserId });
  if (!store) throw ApiError.notFound('You have not created a store yet', 'STORE_NOT_FOUND');

  const update: Record<string, unknown> = {};
  const unset: Record<string, ''> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.description !== undefined) update.description = input.description;
  if (input.address !== undefined) update.address = input.address;
  if (input.phone !== undefined) update.phone = input.phone;
  if (input.coverImage !== undefined) {
    if (input.coverImage) update.coverImage = input.coverImage;
    else unset.coverImage = '';
  }

  // A rejected store goes back to review after the manager edits it.
  if (store.approvalStatus === 'rejected') {
    update.approvalStatus = 'pending';
    unset.rejectionReason = '';
  }

  const operation: Record<string, unknown> = {};
  if (Object.keys(update).length > 0) operation.$set = update;
  if (Object.keys(unset).length > 0) operation.$unset = unset;

  const updated = await Store.findOneAndUpdate({ _id: store._id }, operation, {
    new: true,
    runValidators: true,
  });
  return updated;
}

export async function listStoresAdmin(query: AdminStoresQuery) {
  const { page, limit, skip } = getPagination(query.page, query.limit);
  const filter: Record<string, unknown> = {};

  if (query.status && query.status !== 'all') filter.approvalStatus = query.status;
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: regex }, { address: regex }, { phone: regex }];
  }

  const [stores, total] = await Promise.all([
    Store.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Store.countDocuments(filter),
  ]);

  const managerIds = stores.map((store) => store.managerId);
  const managers = await User.find({ authUserId: { $in: managerIds } })
    .select('authUserId name email phone accountStatus managerApprovalStatus storeId')
    .lean();
  const managerMap = new Map(managers.map((manager) => [manager.authUserId, manager]));

  const items = stores.map((store) => ({
    ...store,
    manager: managerMap.get(store.managerId) ?? null,
  }));

  return { items, meta: buildMeta(page, limit, total) };
}

export async function createStoreAdmin(adminAuthId: string, input: AdminCreateStoreInput) {
  const managerUserId = parseObjectId(input.managerId, 'managerId');
  const manager = await User.findOne({ _id: managerUserId, role: 'manager' });
  if (!manager) throw ApiError.notFound('Manager not found');

  const existing = await Store.findOne({ managerId: manager.authUserId });
  if (existing) {
    throw ApiError.conflict('This manager already has a store', 'STORE_ALREADY_EXISTS');
  }

  const store = await Store.create({
    name: input.name,
    description: input.description,
    address: input.address,
    phone: input.phone,
    coverImage: input.coverImage || undefined,
    managerId: manager.authUserId,
    createdByAdminId: adminAuthId,
    approvalStatus: 'approved',
    isActive: true,
  });

  manager.storeId = store._id;
  if (manager.managerApprovalStatus !== 'approved') {
    manager.managerApprovalStatus = 'approved';
    manager.rejectionReason = undefined;
  }
  await manager.save();

  return store;
}

export async function updateStoreAdmin(id: string, input: AdminUpdateStoreInput) {
  const storeId = parseObjectId(id, 'store id');
  const update: Record<string, unknown> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.description !== undefined) update.description = input.description;
  if (input.address !== undefined) update.address = input.address;
  if (input.phone !== undefined) update.phone = input.phone;
  if (input.coverImage !== undefined) update.coverImage = input.coverImage || undefined;
  if (input.isActive !== undefined) update.isActive = input.isActive;

  const updated = await Store.findByIdAndUpdate(
    storeId,
    { $set: update },
    { new: true, runValidators: true }
  );
  if (!updated) throw ApiError.notFound('Store not found');
  return updated;
}

export async function updateStoreApproval(id: string, input: StoreApprovalInput) {
  const storeId = parseObjectId(id, 'store id');
  const store = await Store.findById(storeId);
  if (!store) throw ApiError.notFound('Store not found');

  store.approvalStatus = input.decision;
  store.rejectionReason = input.decision === 'rejected' ? input.reason : undefined;
  await store.save();

  if (input.decision === 'approved') {
    await User.updateOne({ authUserId: store.managerId }, { $set: { storeId: store._id } });
  }

  return store;
}
