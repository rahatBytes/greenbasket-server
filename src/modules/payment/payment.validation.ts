import { z } from 'zod';
import { TRANSACTION_STATUSES } from '../../config/constants.js';

export const transactionsQuerySchema = z.object({
  status: z.enum(TRANSACTION_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export type TransactionsQuery = z.infer<typeof transactionsQuerySchema>;
