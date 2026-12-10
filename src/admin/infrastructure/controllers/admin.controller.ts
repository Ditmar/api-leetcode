import type { ManageCompanies } from '../../application/manage-companies';
import type { ManageCourses } from '../../application/manage-courses';
import type { ManageTags } from '../../application/manage-tags';
import {
  createCompanyBody,
  createCourseBody,
  tagBody,
  updateCompanyBody,
  updateCourseBody,
} from '../admin.schemas';
import { AdminResourceController } from './admin-resource.controller';

/** All admin resources, one controller each (API-034). */
export class AdminController {
  readonly tags;
  readonly companies;
  readonly courses;

  constructor(
    tags: ManageTags,
    companies: ManageCompanies,
    courses: ManageCourses
  ) {
    this.tags = new AdminResourceController('tag', tags, {
      create: tagBody,
      update: tagBody,
    });
    this.companies = new AdminResourceController('company', companies, {
      create: createCompanyBody,
      update: updateCompanyBody,
    });
    this.courses = new AdminResourceController('course', courses, {
      create: createCourseBody,
      update: updateCourseBody,
    });
  }
}
