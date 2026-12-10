import { randomUUID } from 'node:crypto';
import type {
  AdminCompany,
  AdminCourse,
  AdminTag,
  CompanyAdminRepository,
  CompanyInput,
  CourseAdminRepository,
  CourseInput,
  Page,
  PageQuery,
  TagAdminRepository,
} from '../../src/admin/domain/admin-content';

/** In-memory adapters for the admin ports: the routes run without a database. */

function paginate<T>(
  rows: T[],
  { page, pageSize, search }: PageQuery,
  text: (row: T) => string
): Page<T> {
  const found = search
    ? rows.filter(row => text(row).toLowerCase().includes(search.toLowerCase()))
    : rows;
  const start = (page - 1) * pageSize;
  return { items: found.slice(start, start + pageSize), total: found.length };
}

export class FakeTagRepository implements TagAdminRepository {
  readonly rows: AdminTag[] = [];

  seed(name: string, problemCount = 0): AdminTag {
    const tag = { id: randomUUID(), name, problemCount, createdAt: new Date() };
    this.rows.push(tag);
    return tag;
  }

  async list(query: PageQuery) {
    return paginate(this.rows, query, tag => tag.name);
  }
  async findById(id: string) {
    return this.rows.find(tag => tag.id === id) ?? null;
  }
  async findByName(name: string) {
    const wanted = name.toLowerCase();
    return this.rows.find(tag => tag.name.toLowerCase() === wanted) ?? null;
  }
  async create(input: { name: string }) {
    return this.seed(input.name);
  }
  async update(id: string, input: { name: string }) {
    const tag = (await this.findById(id))!;
    tag.name = input.name;
    return tag;
  }
  async delete(id: string) {
    this.rows.splice(
      this.rows.findIndex(tag => tag.id === id),
      1
    );
  }
}

export class FakeCompanyRepository implements CompanyAdminRepository {
  readonly rows: AdminCompany[] = [];

  seed(name: string, testCount = 0): AdminCompany {
    const company = {
      id: randomUUID(),
      name,
      logo: null,
      testCount,
      createdAt: new Date(),
    };
    this.rows.push(company);
    return company;
  }

  async list(query: PageQuery) {
    return paginate(this.rows, query, company => company.name);
  }
  async findById(id: string) {
    return this.rows.find(company => company.id === id) ?? null;
  }
  async create(input: CompanyInput) {
    const company = this.seed(input.name);
    company.logo = input.logo ?? null;
    return company;
  }
  async update(id: string, input: Partial<CompanyInput>) {
    return Object.assign((await this.findById(id))!, input);
  }
  async delete(id: string) {
    this.rows.splice(
      this.rows.findIndex(company => company.id === id),
      1
    );
  }
}

export class FakeCourseRepository implements CourseAdminRepository {
  readonly rows: AdminCourse[] = [];

  seed(title: string, enrollmentCount = 0): AdminCourse {
    const course = {
      id: randomUUID(),
      title,
      description: `About ${title}`,
      isActive: true,
      lessonCount: 0,
      enrollmentCount,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.rows.push(course);
    return course;
  }

  async list(query: PageQuery) {
    return paginate(this.rows, query, course => course.title);
  }
  async findById(id: string) {
    return this.rows.find(course => course.id === id) ?? null;
  }
  async create(input: CourseInput) {
    const course = this.seed(input.title);
    return Object.assign(course, input);
  }
  async update(id: string, input: Partial<CourseInput>) {
    return Object.assign((await this.findById(id))!, input, {
      updatedAt: new Date(),
    });
  }
}
