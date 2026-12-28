import { z } from 'zod';
import { CATEGORIES } from '../../config/constants.js';

const boolFromForm = z.preprocess((value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'on', 'yes'].includes(normalized)) return true;
    if (['false', '0', 'off', 'no', ''].includes(normalized)) return false;
  }
  return value;
}, z.boolean());

const priceFromForm = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
  z.number().min(0, 'Price cannot be negative').max(1_000_000)
);

const optionalPriceFromForm = z.preprocess(
  (value) => {
    if (value === undefined || value === null) return undefined;
    if (typeof value === 'string' && value.trim() === '') return undefined;
    if (typeof value === 'string') return Number(value);
    return value;
  },
  z.number().min(0, 'Price cannot be negative').max(1_000_000).optional()
);

const optionalDiscountFromForm = z.preprocess(
  (value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (typeof value === 'string') {
      const normalized = value.trim();
      if (normalized === '' || normalized.toLowerCase() === 'null') return null;
      return Number(normalized);
    }
    return value;
  },
  z.number().min(0, 'Discount price cannot be negative').max(1_000_000).nullable().optional()
);

const stockFromForm = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
  z.number().int('Stock must be a whole number').min(0, 'Stock cannot be negative').max(1_000_000)
);

export const productCategories = CATEGORIES;

export const createProductSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
    description: z.string().trim().max(2000).optional(),
    category: z.enum(CATEGORIES),
    unit: z.string().trim().min(1, 'Unit is required').max(20),
    regularPrice: priceFromForm,
    discountedPrice: optionalDiscountFromForm,
    stock: stockFromForm,
    isFeatured: boolFromForm.optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.discountedPrice != null &&
      data.discountedPrice >= data.regularPrice
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['discountedPrice'],
        message: 'Discounted price must be less than regular price',
      });
    }
  });

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120).optional(),
    description: z.string().trim().max(2000).optional(),
    category: z.enum(CATEGORIES).optional(),
    unit: z.string().trim().min(1, 'Unit is required').max(20).optional(),
    regularPrice: optionalPriceFromForm,
    discountedPrice: optionalDiscountFromForm,
    stock: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
      z.number().int('Stock must be a whole number').min(0).max(1_000_000).optional()
    ),
    isFeatured: boolFromForm.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field is required',
  });

export const productQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.enum(CATEGORIES).optional(),
  storeId: z.string().trim().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'name_asc', 'name_desc']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ProductQuery = z.infer<typeof productQuerySchema>;
