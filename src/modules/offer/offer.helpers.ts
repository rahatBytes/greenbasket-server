import Offer from './offer.model.js';

export type OfferStatus = 'upcoming' | 'active' | 'ended';

export const getOfferStatus = (
  offer: { startsAt: Date; endsAt: Date },
  now = new Date()
): OfferStatus => {
  if (now < offer.startsAt) return 'upcoming';
  return now >= offer.endsAt ? 'ended' : 'active';
};

export async function getCurrentOffer() {
  return Offer.findOne().sort({ updatedAt: -1 }).lean();
}

// Products of an ended offer cannot be bought anywhere until the admin extends,
// edits or deletes the offer.
export async function getExpiredOfferProductIds(now = new Date()): Promise<Set<string>> {
  const offer = await getCurrentOffer();
  if (!offer || getOfferStatus(offer, now) !== 'ended') return new Set();
  return new Set(offer.productIds.map((id) => id.toString()));
}
