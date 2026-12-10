import type { ManageCompanies } from '../../application/manage-companies';
import type { ManageCourses } from '../../application/manage-courses';
import type { ManageQuestions } from '../../application/manage-questions';
import type { ManageTags } from '../../application/manage-tags';
import type { ManageTestCases } from '../../application/manage-test-cases';
import type { ManageTests } from '../../application/manage-tests';
import {
  createCompanyBody,
  createCourseBody,
  tagBody,
  updateCompanyBody,
  updateCourseBody,
} from '../admin.schemas';
import { AdminQuestionsController } from './admin-questions.controller';
import { AdminResourceController } from './admin-resource.controller';
import { AdminTestCasesController } from './admin-test-cases.controller';
import { AdminTestsController } from './admin-tests.controller';

export interface AdminUseCases {
  tags: ManageTags;
  companies: ManageCompanies;
  courses: ManageCourses;
  tests: ManageTests;
  questions: ManageQuestions;
  testCases: ManageTestCases;
}

/** All admin resources, one controller each (API-034). */
export class AdminController {
  readonly tags;
  readonly companies;
  readonly courses;
  readonly tests;
  readonly questions;
  readonly testCases;

  constructor(useCases: AdminUseCases) {
    this.tags = new AdminResourceController('tag', useCases.tags, {
      create: tagBody,
      update: tagBody,
    });
    this.companies = new AdminResourceController(
      'company',
      useCases.companies,
      { create: createCompanyBody, update: updateCompanyBody }
    );
    this.courses = new AdminResourceController('course', useCases.courses, {
      create: createCourseBody,
      update: updateCourseBody,
    });
    this.tests = new AdminTestsController(useCases.tests);
    this.questions = new AdminQuestionsController(useCases.questions);
    this.testCases = new AdminTestCasesController(useCases.testCases);
  }
}
