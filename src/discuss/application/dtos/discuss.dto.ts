import { z } from 'zod';

export const idSchema = z.string().uuid();

const titleSchema = z.string().trim().min(1).max(200);
const bodySchema = z.string().trim().min(1).max(10000);

export const createPostSchema = z
  .object({
    title: titleSchema,
    body: bodySchema,
    problemId: idSchema.optional(),
  })
  .strict();

export const updatePostSchema = z
  .object({
    title: titleSchema.optional(),
    body: bodySchema.optional(),
  })
  .strict()
  .refine(data => data.title !== undefined || data.body !== undefined, {
    message: 'At least one field must be provided',
  });

export const createCommentSchema = z
  .object({
    body: z.string().trim().min(1).max(2000),
  })
  .strict();

export const voteSchema = z
  .object({
    value: z.union([z.literal(-1), z.literal(1)]),
  })
  .strict();

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const postFiltersSchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(200).optional(),
    problemId: idSchema.optional(),
    authorId: idSchema.optional(),
    sort: z.enum(['new', 'top']).default('new'),
  })
  .strict();

export type CreatePostInput = z.infer<typeof createPostSchema>;
export type UpdatePostInput = z.infer<typeof updatePostSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type VoteInput = z.infer<typeof voteSchema>;
