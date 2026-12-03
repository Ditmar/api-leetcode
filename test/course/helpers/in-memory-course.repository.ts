
import { Course } from '../../../src/course/domain/course';
import type {
  CourseRepository,
  GetCoursesParams,
  GetCoursesResult,
} from '../../../src/course/domain/repository/course-repository';

export class InMemoryCourseRepository implements CourseRepository {
  lastParams: GetCoursesParams | undefined;

  private courses: Course[] = [];

  addCourse(course: Course): void {
    this.courses.push(course);
  }

  async create(course: Course): Promise<Course> {
    this.courses.push(course);

    return course;
  }

  async getById(id: string): Promise<Course | null> {
    return (
      this.courses.find(course => course.getIdValue() === id) ??
      null
    );
  }

  async getAllByIds(ids: string[]): Promise<Course[]> {
    return this.courses.filter(course =>
      ids.includes(course.getIdValue())
    );
  }

  async getAll(
    params: GetCoursesParams
  ): Promise<GetCoursesResult> {
    this.lastParams = { ...params };

    const total = this.courses.length;
    const start = (params.page - 1) * params.limit;

    return {
      data: this.courses.slice(start, start + params.limit),
      total,
      page: params.page,
      limit: params.limit,
      totalPages: Math.ceil(total / params.limit),
    };
  }
}
