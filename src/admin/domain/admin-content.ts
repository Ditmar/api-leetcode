/**
 * Admin content (API-034): the shapes an administrator reads and writes.
 * Each repository is a port; Prisma adapters live in `infrastructure/persistence`.
 */

export interface PageQuery {
  page: number;
  pageSize: number;
  search?: string;
}

export interface Page<T> {
  items: T[];
  total: number;
}

// ---------- Tags ----------

export interface AdminTag {
  id: string;
  name: string;
  /** Problems that use this tag. A tag in use cannot be deleted. */
  problemCount: number;
  createdAt: Date;
}

export interface TagAdminRepository {
  list(query: PageQuery): Promise<Page<AdminTag>>;
  findById(id: string): Promise<AdminTag | null>;
  /** Case-insensitive, so "array" and "Array" are the same tag. */
  findByName(name: string): Promise<AdminTag | null>;
  create(input: { name: string }): Promise<AdminTag>;
  update(id: string, input: { name: string }): Promise<AdminTag>;
  delete(id: string): Promise<void>;
}

// ---------- Companies ----------

export interface AdminCompany {
  id: string;
  name: string;
  logo: string | null;
  /** Tests that belong to this company. A company with tests cannot be deleted. */
  testCount: number;
  createdAt: Date;
}

export interface CompanyInput {
  name: string;
  logo?: string | null;
}

export interface CompanyAdminRepository {
  list(query: PageQuery): Promise<Page<AdminCompany>>;
  findById(id: string): Promise<AdminCompany | null>;
  create(input: CompanyInput): Promise<AdminCompany>;
  update(id: string, input: Partial<CompanyInput>): Promise<AdminCompany>;
  delete(id: string): Promise<void>;
}

// ---------- Courses ----------

export interface AdminCourse {
  id: string;
  title: string;
  description: string;
  /** `false` means soft deleted: hidden from users, kept for their progress. */
  isActive: boolean;
  lessonCount: number;
  enrollmentCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CourseInput {
  title: string;
  description: string;
  isActive?: boolean;
}

export interface CourseAdminRepository {
  /** Lists active and inactive courses. */
  list(query: PageQuery): Promise<Page<AdminCourse>>;
  findById(id: string): Promise<AdminCourse | null>;
  create(input: CourseInput): Promise<AdminCourse>;
  update(id: string, input: Partial<CourseInput>): Promise<AdminCourse>;
}
