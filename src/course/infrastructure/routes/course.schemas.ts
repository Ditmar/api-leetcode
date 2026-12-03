import { z } from 'zod';
import { paginationSchema } from '../../../share/infrastructure/middleware/request.schemas';

export const coursesQuerySchema = paginationSchema.extend({
  search: z.string().optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform(value => value === 'true')
    .optional(),
  orderBy: z.enum(['title', 'createdAt', 'numberOfLessons']).optional(),
});

export type CoursesQuery = z.output<typeof coursesQuerySchema>;
