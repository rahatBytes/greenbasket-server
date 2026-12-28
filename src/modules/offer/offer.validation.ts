import { z } from 'zod';

const isoDate = z.string().datetime({ offset: true, message: 'Enter a valid date and time' });

export const saveOfferSchema = z
  .object({
    title: z.string().trim().min(2, 'Title must be at least 2 characters').max(80, 'Title is too long'),
    description: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z.string().trim().max(300, 'Description is too long').optional()
    ),
    badgeText: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z.string().trim().max(60, 'Badge text is too long').optional()
    ),
    startsAt: isoDate,
    endsAt: isoDate,
    productIds: z
      .array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid product id'))
      .min(1, 'Select at least one product')
      .max(6, 'Select up to 6 products')
      .refine((ids) => new Set(ids).size === ids.length, 'Duplicate products are not allowed'),
  })
  .refine((data) => new Date(data.endsAt) > new Date(data.startsAt), {
    path: ['endsAt'],
    message: 'End time must be after start time',
  });

export type SaveOfferInput = z.infer<typeof saveOfferSchema>;
