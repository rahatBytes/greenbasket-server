import type { Types } from 'mongoose';
import { Product } from '../product/product.model.js';
import { Store } from '../store/store.model.js';
import { withPricing } from '../product/product.service.js';
import Offer from './offer.model.js';
import { getCurrentOffer, getOfferStatus } from './offer.helpers.js';
import type { SaveOfferInput } from './offer.validation.js';
import ApiError from '../../utils/ApiError.js';
import { parseObjectId } from '../../utils/helpers.js';

const DISCOUNT_FILTER = {
  isActive: true,
  discountedPrice: { $ne: null, $gt: 0 },
  $expr: { $lt: ['$discountedPrice', '$regularPrice'] },
};

const getActiveStoreIds = () =>
  Store.find({ approvalStatus: 'approved', isActive: true }).distinct('_id');

type OfferLike = {
  _id: Types.ObjectId;
  title: string;
  description?: string;
  badgeText?: string;
  startsAt: Date;
  endsAt: Date;
  productIds: Types.ObjectId[];
};

const toAdminOffer = (offer: OfferLike) => ({
  _id: offer._id.toString(),
  title: offer.title,
  ...(offer.description ? { description: offer.description } : {}),
  ...(offer.badgeText ? { badgeText: offer.badgeText } : {}),
  startsAt: offer.startsAt.toISOString(),
  endsAt: offer.endsAt.toISOString(),
  productIds: offer.productIds.map((id) => id.toString()),
  status: getOfferStatus(offer),
});

export async function getAdminOffer() {
  const offer = await getCurrentOffer();
  return offer ? toAdminOffer(offer) : null;
}

export async function getEligibleOfferProducts() {
  const storeIds = await getActiveStoreIds();
  const items = await Product.find({ ...DISCOUNT_FILTER, storeId: { $in: storeIds } })
    .sort({ name: 1 })
    .limit(200)
    .lean();
  const offer = await getCurrentOffer();
  const expiredIds =
    offer && getOfferStatus(offer) === 'ended'
      ? new Set(offer.productIds.map((id) => id.toString()))
      : new Set<string>();
  return items.map((item) => withPricing(item, expiredIds.has(item._id.toString())));
}

export async function getPublicOffer() {
  const offer = await getCurrentOffer();
  if (!offer) return null;

  const status = getOfferStatus(offer);
  const storeIds = await getActiveStoreIds();
  const products = await Product.find({
    ...DISCOUNT_FILTER,
    storeId: { $in: storeIds },
    _id: { $in: offer.productIds },
  })
    .sort({ createdAt: -1 })
    .lean();
  const offerEnded = status === 'ended';
  const priced = products.map((product) => withPricing(product, offerEnded));

  return {
    _id: offer._id.toString(),
    title: offer.title,
    ...(offer.description ? { description: offer.description } : {}),
    ...(offer.badgeText ? { badgeText: offer.badgeText } : {}),
    startsAt: offer.startsAt.toISOString(),
    endsAt: offer.endsAt.toISOString(),
    status,
    maxDiscountPercent: priced.reduce((max, product) => Math.max(max, product.discountPercent), 0),
    products: priced,
  };
}

export async function saveOffer(input: SaveOfferInput) {
  const productIds = input.productIds.map((id) => parseObjectId(id, 'product id'));
  const storeIds = await getActiveStoreIds();
  const eligible = await Product.find({
    ...DISCOUNT_FILTER,
    storeId: { $in: storeIds },
    _id: { $in: productIds },
  })
    .select('_id')
    .lean();
  const eligibleIds = new Set(eligible.map((product) => product._id.toString()));
  if (productIds.some((id) => !eligibleIds.has(id.toString()))) {
    throw ApiError.badRequest(
      'Selected products must be active and have a manager discount',
      'VALIDATION_ERROR',
      [
        {
          field: 'productIds',
          message: 'Selected products must be active and have a manager discount',
        },
      ]
    );
  }

  const unset: Record<string, 1> = {};
  if (!input.description) unset.description = 1;
  if (!input.badgeText) unset.badgeText = 1;

  const update = {
    $set: {
      title: input.title,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
      productIds,
      ...(input.description ? { description: input.description } : {}),
      ...(input.badgeText ? { badgeText: input.badgeText } : {}),
    },
    ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
  };
  const offer = await Offer.findOneAndUpdate({}, update, {
    upsert: true,
    new: true,
    setDefaultsOnInsert: true,
  }).lean();
  return toAdminOffer(offer!);
}

export async function deleteOffer() {
  const deleted = await Offer.findOneAndDelete({});
  if (!deleted) throw ApiError.notFound('No offer to delete', 'OFFER_NOT_FOUND');
  return { _id: deleted._id.toString(), title: deleted.title };
}
