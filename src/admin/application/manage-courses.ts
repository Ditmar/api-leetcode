import type {
  AdminCourse,
  CourseAdminRepository,
  CourseInput,
  Page,
  PageQuery,
} from '../domain/admin-content';
import { CourseNotFoundError } from '../domain/admin-errors';

/**
 * Courses are never deleted for real: users have enrollments and lesson progress.
 * DELETE is a soft delete (`isActive = false`); PATCH `{ isActive: true }` restores it.
 */
export class ManageCourses {
  constructor(private readonly courses: CourseAdminRepository) {}

  list(query: PageQuery): Promise<Page<AdminCourse>> {
    return this.courses.list(query);
  }

  async get(id: string): Promise<AdminCourse> {
    const course = await this.courses.findById(id);
    if (!course) throw new CourseNotFoundError(id);
    return course;
  }

  create(input: CourseInput): Promise<AdminCourse> {
    return this.courses.create(input);
  }

  async update(id: string, input: Partial<CourseInput>): Promise<AdminCourse> {
    await this.get(id);
    return this.courses.update(id, input);
  }

  async delete(id: string): Promise<void> {
    await this.get(id);
    await this.courses.update(id, { isActive: false });
  }
}
