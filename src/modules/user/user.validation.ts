import { z } from 'zod';

const optionalPhotoUrl = z.union([z.string().trim().url().max(500), z.literal(''), z.undefined()]);

export const completeRegistrationSchema = z.object({
  role: z.enum(['customer', 'manager']),
  name: z.string().trim().min(1, 'Name cannot be empty').max(80).optional(),
  photoURL: optionalPhotoUrl,
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{6,20}$/, 'Enter a valid phone number')
    .optional(),
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1, 'Name cannot be empty').max(80).optional(),
    phone: z.string().trim().max(20).optional(),
    address: z.string().trim().max(300).optional(),
    photoURL: optionalPhotoUrl,
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field is required',
  });

export const managersQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'all']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export const managerApprovalSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    reason: z.string().trim().max(300).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'rejected' && !data.reason) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'A reason is required when rejecting a manager',
      });
    }
  });

export const managerStatusSchema = z.object({
  accountStatus: z.enum(['active', 'suspended']),
});

export type CompleteRegistrationInput = z.infer<typeof completeRegistrationSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ManagersQuery = z.infer<typeof managersQuerySchema>;
export type ManagerApprovalInput = z.infer<typeof managerApprovalSchema>;
export type ManagerStatusInput = z.infer<typeof managerStatusSchema>;
