import { z } from 'zod';
import { ORDER_STATUS } from '../../config/constants.js';

export const checkoutSchema = z.object({
  deliveryInfo: z.object({
    customerName: z.string().trim().min(2, 'Customer name is required').max(80),
    contactNumber: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s]{6,20}$/, 'Enter a valid contact number'),
    deliveryAddress: z
      .string()
      .trim()
      .min(5, 'Delivery address must be at least 5 characters')
      .max(300),
  }),
  idempotencyKey: z.string().trim().max(100).optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUS),
  note: z.string().trim().max(300).optional(),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export const ordersQuerySchema = z.object({
  status: z.enum(ORDER_STATUS).optional(),
  needsConfirmation: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;
export type OrdersQuery = z.infer<typeof ordersQuerySchema>;
export type OrderEmailPayload = {
  orderNumber: string;
  totalAmount: number;
  items: { name: string; quantity: number; unitPrice: number }[];
  cancelReason?: string;
};
