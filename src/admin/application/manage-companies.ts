import type {
  AdminCompany,
  CompanyAdminRepository,
  CompanyInput,
  Page,
  PageQuery,
} from '../domain/admin-content';
import {
  CompanyInUseError,
  CompanyNotFoundError,
} from '../domain/admin-errors';

/**
 * Companies have no `isActive` column. A company is deleted for real, but only when
 * it has no tests (otherwise 409 COMPANY_IN_USE), so no user history is lost.
 */
export class ManageCompanies {
  constructor(private readonly companies: CompanyAdminRepository) {}

  list(query: PageQuery): Promise<Page<AdminCompany>> {
    return this.companies.list(query);
  }

  async get(id: string): Promise<AdminCompany> {
    const company = await this.companies.findById(id);
    if (!company) throw new CompanyNotFoundError(id);
    return company;
  }

  create(input: CompanyInput): Promise<AdminCompany> {
    return this.companies.create(input);
  }

  async update(
    id: string,
    input: Partial<CompanyInput>
  ): Promise<AdminCompany> {
    await this.get(id);
    return this.companies.update(id, input);
  }

  async delete(id: string): Promise<void> {
    const company = await this.get(id);
    if (company.testCount > 0) throw new CompanyInUseError(company.testCount);
    await this.companies.delete(id);
  }
}
