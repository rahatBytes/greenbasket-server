import type { Request, Response } from 'express';
import config from '../../config/index.js';
import ApiError from '../../utils/ApiError.js';
import catchAsync from '../../utils/catchAsync.js';
import sendResponse from '../../utils/sendResponse.js';
import { PAYMENT_METHODS } from '../../config/constants.js';
import { Order } from '../order/order.model.js';
import * as paymentService from './payment.service.js';
import type { TransactionsQuery } from './payment.validation.js';

const redirectResult = (res: Response, status: 'success' | 'failed' | 'cancelled', tranId: string) => {
  const url = `${config.clientUrl}/payment/result?status=${status}&tranId=${encodeURIComponent(tranId)}`;
  res.redirect(303, url);
};

export const listPaymentMethods = (_req: Request, res: Response) => {
  sendResponse(res, { message: 'Payment methods loaded', data: PAYMENT_METHODS });
};

export const sslSuccess = catchAsync(async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const tranId = String(body.tran_id ?? '');
  const valId = body.val_id ? String(body.val_id) : undefined;

  if (!tranId) {
    res.redirect(303, `${config.clientUrl}/payment/result?status=failed`);
    return;
  }

  const transaction = await paymentService.syncPaymentResult({
    tranId,
    outcome: 'success',
    valId,
    metadata: body,
  });

  redirectResult(res, transaction.status === 'paid' ? 'success' : 'failed', tranId);
});

export const sslFail = catchAsync(async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const tranId = String(body.tran_id ?? '');
  if (tranId) {
    await paymentService.syncPaymentResult({
      tranId,
      outcome: 'fail',
      metadata: body,
    });
  }
  redirectResult(res, 'failed', tranId || '');
});

export const sslCancel = catchAsync(async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const tranId = String(body.tran_id ?? '');
  if (tranId) {
    await paymentService.syncPaymentResult({
      tranId,
      outcome: 'cancel',
      metadata: body,
    });
  }
  redirectResult(res, 'cancelled', tranId || '');
});

export const sslIpn = catchAsync(async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const tranId = String(body.tran_id ?? '');
  const valId = body.val_id ? String(body.val_id) : undefined;
  const status = String(body.status ?? '').toUpperCase();

  if (tranId) {
    const outcome =
      status === 'VALID' || status === 'VALIDATED'
        ? 'success'
        : status === 'FAILED'
          ? 'fail'
          : status === 'CANCELLED'
            ? 'cancel'
            : valId
              ? 'success'
              : 'fail';
    await paymentService.syncPaymentResult({
      tranId,
      outcome,
      valId,
      metadata: body,
    });
  }

  res.status(200).json({ success: true, message: 'IPN processed' });
});

export const getTransactionStatus = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const transactionId = req.params.transactionId as string;
  const transaction = await paymentService.getTransactionById(transactionId);

  if (req.user.role === 'customer' && transaction.customerId.toString() !== req.user._id.toString()) {
    throw ApiError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');
  }

  const orders = await Order.find({
    _id: { $in: transaction.orderIds },
  })
    .select('orderNumber storeId totalAmount orderStatus paymentStatus')
    .lean();

  sendResponse(res, {
    message: 'Transaction loaded',
    data: {
      transactionId: transaction.transactionId,
      checkoutGroupId: transaction.checkoutGroupId,
      status: transaction.status,
      amount: transaction.amount,
      currency: transaction.currency,
      paidAt: transaction.paidAt,
      refundStatus: transaction.refundStatus,
      createdAt: transaction.createdAt,
      orders,
    },
  });
});

export const listTransactions = catchAsync(async (req: Request, res: Response) => {
  const { items, meta } = await paymentService.listTransactions(
    req.query as unknown as TransactionsQuery
  );
  sendResponse(res, { message: 'Transactions loaded', data: items, meta });
});
