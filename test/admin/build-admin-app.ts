import jwt from 'jsonwebtoken';
import request from 'supertest';
import { config } from '@config';
import { createApp, type AppDependencies } from '../../src/app';
import type { Controllers } from '../../src/container';
import { ManageCompanies } from '../../src/admin/application/manage-companies';
import { ManageCourses } from '../../src/admin/application/manage-courses';
import { ManageQuestions } from '../../src/admin/application/manage-questions';
import { ManageTags } from '../../src/admin/application/manage-tags';
import { ManageTestCases } from '../../src/admin/application/manage-test-cases';
import { ManageTests } from '../../src/admin/application/manage-tests';
import { AdminController } from '../../src/admin/infrastructure/controllers/admin.controller';
import {
  FakeCompanyRepository,
  FakeCourseRepository,
  FakeQuestionRepository,
  FakeTagRepository,
  FakeTestCaseRepository,
  FakeTestRepository,
} from './fake-admin-repositories';

// Only the admin controller is called in these tests.
const unused = <T>(): T => ({}) as T;

const token = (role: 'USER' | 'ADMIN') =>
  `Bearer ${jwt.sign(
    { id: 'user-1', email: 'someone@test.dev', role },
    config.JWT.secret,
    { algorithm: 'HS256', expiresIn: 3600 }
  )}`;

export const ADMIN = token('ADMIN');
export const USER = token('USER');
export const MISSING_ID = '00000000-0000-4000-8000-000000000000';

/** The real app with in-memory admin repositories (no database). */
export async function buildAdminApp() {
  const repos = {
    tags: new FakeTagRepository(),
    companies: new FakeCompanyRepository(),
    courses: new FakeCourseRepository(),
    questions: new FakeQuestionRepository(),
    testCases: new FakeTestCaseRepository(),
    tests: undefined as unknown as FakeTestRepository,
  };
  repos.tests = new FakeTestRepository(repos.questions);

  const controllers: Controllers = {
    auth: unused<Controllers['auth']>(),
    course: unused<Controllers['course']>(),
    tests: unused<Controllers['tests']>(),
    contests: unused<Controllers['contests']>(),
    problems: unused<Controllers['problems']>(),
    submissions: unused<Controllers['submissions']>(),
    explore: unused<Controllers['explore']>(),
    refreshTokenRepository: unused<Controllers['refreshTokenRepository']>(),
    admin: new AdminController({
      tags: new ManageTags(repos.tags),
      companies: new ManageCompanies(repos.companies),
      courses: new ManageCourses(repos.courses),
      tests: new ManageTests(repos.tests, repos.companies),
      questions: new ManageQuestions(repos.tests, repos.questions),
      testCases: new ManageTestCases(repos.testCases),
    }),
  };
  const deps: AppDependencies = { controllers, checkDatabase: async () => {} };
  const app = createApp(deps);

  return { repos, api: () => request(app) };
}
