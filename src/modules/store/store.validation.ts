import { z } from 'zod';

const storeFields = {
  name: z.string().trim().min(2, 'Store name must be at least 2 characters').max(120),
  description: z.string().trim().max(1000).optional(),
  address: z.string().trim().max(300).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{6,20}$/, 'Enter a valid phone number')
    .optional(),
  coverImage: z.union([z.string().trim().url().max(1000), z.literal(''), z.undefined()]),
};

export const createStoreSchema = z.object(storeFields);

export const updateStoreSchema = z
  .object({
    name: storeFields.name.optional(),
    description: z.string().trim().max(1000).optional(),
    address: z.string().trim().max(300).optional(),
    phone: z.string().trim().max(20).optional(),
    coverImage: storeFields.coverImage,
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field is required',
  });

export const adminCreateStoreSchema = z.object({
  ...storeFields,
  managerId: z.string().min(1, 'managerId is required'),
});

export const adminUpdateStoreSchema = z
  .object({
    name: storeFields.name.optional(),
    description: z.string().trim().max(1000).optional(),
    address: z.string().trim().max(300).optional(),
    phone: z.string().trim().max(20).optional(),
    coverImage: storeFields.coverImage,
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field is required',
  });

export const storeApprovalSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    reason: z.string().trim().max(300).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'rejected' && !data.reason) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'A reason is required when rejecting a store',
      });
    }
  });

export const adminStoresQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'all']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export type CreateStoreInput = z.infer<typeof createStoreSchema>;
export type UpdateStoreInput = z.infer<typeof updateStoreSchema>;
export type AdminCreateStoreInput = z.infer<typeof adminCreateStoreSchema>;
export type AdminUpdateStoreInput = z.infer<typeof adminUpdateStoreSchema>;
export type StoreApprovalInput = z.infer<typeof storeApprovalSchema>;
export type AdminStoresQuery = z.infer<typeof adminStoresQuerySchema>;
