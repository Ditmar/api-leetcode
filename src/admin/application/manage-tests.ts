import type {
  AdminTest,
  CompanyAdminRepository,
  Page,
  PageQuery,
  TestAdminRepository,
  TestInput,
} from '../domain/admin-content';
import {
  CompanyNotFoundError,
  TestNotFoundError,
} from '../domain/admin-errors';

/**
 * Tests are never deleted for real: users have sessions, answers and results.
 * DELETE is a soft delete (`isActive = false`); PATCH `{ isActive: true }` restores it.
 *
 * Name, description, company, difficulty, duration and `isActive` can always change.
 * Questions follow the rule of `ManageQuestions` (frozen once users took the test).
 */
export class ManageTests {
  constructor(
    private readonly tests: TestAdminRepository,
    private readonly companies: CompanyAdminRepository
  ) {}

  list(query: PageQuery): Promise<Page<AdminTest>> {
    return this.tests.list(query);
  }

  async get(id: string): Promise<AdminTest> {
    const test = await this.tests.findById(id);
    if (!test) throw new TestNotFoundError(id);
    return test;
  }

  async create(input: TestInput): Promise<AdminTest> {
    await this.ensureCompanyExists(input.companyId);
    return this.tests.create(input);
  }

  async update(id: string, input: Partial<TestInput>): Promise<AdminTest> {
    await this.get(id);
    await this.ensureCompanyExists(input.companyId);
    return this.tests.update(id, input);
  }

  async delete(id: string): Promise<void> {
    await this.get(id);
    await this.tests.update(id, { isActive: false });
  }

  /**
   * New version of a test: an inactive copy with the same questions, free to edit.
   * Activate it with PATCH `{ isActive: true }` and deactivate the old one.
   */
  async copy(id: string, name?: string): Promise<AdminTest> {
    const original = await this.get(id);
    return this.tests.copy(id, name ?? `${original.name} (copy)`);
  }

  private async ensureCompanyExists(companyId?: string | null): Promise<void> {
    if (!companyId) return;
    if (!(await this.companies.findById(companyId))) {
      throw new CompanyNotFoundError(companyId);
    }
  }
}
