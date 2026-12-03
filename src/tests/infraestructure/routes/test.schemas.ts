import { z } from 'zod';
import {
  paginationSchema,
  uuidSchema,
} from '../../../share/infrastructure/middleware/request.schemas';

export const testsQuerySchema = paginationSchema.extend({
  search: z.string().optional(),
  companyId: uuidSchema.optional(),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional(),
  orderBy: z.string().optional(),
});

export const questionsQuerySchema = z.object({ sessionId: uuidSchema });

export const submitTestBodySchema = z.object({
  sessionId: uuidSchema,
  answers: z
    .array(
      z.object({
        questionId: uuidSchema,
        selectedOption: z
          .string()
          .max(500)
          .nullish()
          .transform(value => value ?? undefined),
        code: z
          .string()
          .max(50000)
          .nullish()
          .transform(value => value ?? undefined),
        language: z
          .string()
          .max(50)
          .nullish()
          .transform(value => value ?? undefined),
      })
    )
    .min(1)
    .max(100),
});

export type TestsQuery = z.output<typeof testsQuerySchema>;
