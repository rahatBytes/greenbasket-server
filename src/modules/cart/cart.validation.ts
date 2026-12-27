import { z } from 'zod';

export const cartAddSchema = z.object({
  productId: z.string().min(1, 'productId is required'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1').max(999),
});

export const cartUpdateSchema = z.object({
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1').max(999),
});

export type CartAddInput = z.infer<typeof cartAddSchema>;
export type CartUpdateInput = z.infer<typeof cartUpdateSchema>;
