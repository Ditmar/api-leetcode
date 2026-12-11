import { z } from 'zod';

const positiveInteger = z.string().regex(/^\d+$/).transform(Number);

export const paginationSchema = z.object({
  page: positiveInteger.pipe(z.number().int().min(1)).optional(),
  pageSize: positiveInteger.pipe(z.number().int().min(1).max(100)).optional(),
});

export function parsePagination(
  query: { page?: unknown; pageSize?: unknown; limit?: unknown },
  defaultPageSize = 10
) {
  const result = paginationSchema.safeParse({
    page: query.page,
    pageSize: query.pageSize ?? query.limit,
  });

  if (!result.success) {
    return {
      success: false as const,
      fields: result.error.issues.map(issue => String(issue.path[0])),
    };
  }

  const page = result.data.page ?? 1;
  const pageSize = result.data.pageSize ?? defaultPageSize;
  const offset = (page - 1) * pageSize;

  if (!Number.isSafeInteger(offset)) {
    return { success: false as const, fields: ['page'] };
  }

  return { success: true as const, data: { page, pageSize, offset } };
}

export const paginationError =
  'page must be a positive integer and pageSize must be between 1 and 100';
