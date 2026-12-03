import { z } from 'zod';

export const uuidSchema = z.guid();
export const idParamsSchema = z.object({ id: uuidSchema });

const integerQuery = z
  .string()
  .regex(/^\d+$/, 'Expected a positive integer')
  .transform(Number);

export const paginationSchema = z.object({
  page: integerQuery.pipe(z.number().int().min(1)).default(1),
  limit: integerQuery.pipe(z.number().int().min(1).max(100)).default(10),
});
