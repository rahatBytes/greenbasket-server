import catchAsync from '../../utils/catchAsync.js';
import sendResponse from '../../utils/sendResponse.js';
import * as offerService from './offer.service.js';
import type { SaveOfferInput } from './offer.validation.js';

export const getCurrentOffer = catchAsync(async (_req, res) => {
  const data = await offerService.getPublicOffer();
  sendResponse(res, { message: 'Offer loaded', data });
});

export const getAdminOffer = catchAsync(async (_req, res) => {
  const data = await offerService.getAdminOffer();
  sendResponse(res, { message: 'Offer loaded', data });
});

export const getEligibleProducts = catchAsync(async (_req, res) => {
  const data = await offerService.getEligibleOfferProducts();
  sendResponse(res, { message: 'Eligible products loaded', data });
});

export const saveOffer = catchAsync(async (req, res) => {
  const data = await offerService.saveOffer(req.body as SaveOfferInput);
  sendResponse(res, { message: 'Offer saved', data });
});

export const deleteOffer = catchAsync(async (_req, res) => {
  const data = await offerService.deleteOffer();
  sendResponse(res, { message: 'Offer deleted', data });
});
