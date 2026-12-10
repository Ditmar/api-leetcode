import { z } from 'zod';
import {
  idParamsSchema,
  paginationSchema,
  uuidSchema,
} from '../../../share/infrastructure/middleware/request.schemas';

export const coursesQuerySchema = paginationSchema.extend({
  search: z.string().optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform(value => value === 'true')
    .optional(),
  orderBy: z.enum(['title', 'createdAt', 'numberOfLessons']).optional(),
});

export const lessonParamsSchema = idParamsSchema.extend({
  lessonId: uuidSchema,
});

export type CoursesQuery = z.output<typeof coursesQuerySchema>;
