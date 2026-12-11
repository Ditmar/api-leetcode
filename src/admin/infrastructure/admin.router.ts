import { Router } from 'express';
import { AuthMiddleware } from '../../auth/infrastructure/middleware/auth-middleware';
import { requireRole } from '../../auth/infrastructure/middleware/require-role';
import type { AdminController } from './controllers/admin.controller';
import type { AdminResourceController } from './controllers/admin-resource.controller';

/**
 * Admin content routes (API-034), mounted at `/api/admin`.
 * Every route needs a valid token (401) and the `ADMIN` role (403).
 *
 * Each resource has the same five routes:
 *   GET    /{resource}       list, `?page&pageSize&search` → `{ data, meta }`
 *   GET    /{resource}/{id}  detail → `{ data }`
 *   POST   /{resource}       create → 201 `{ data }`
 *   PATCH  /{resource}/{id}  update → `{ data }`
 *   DELETE /{resource}/{id}  delete → 204
 *
 * Resources: tags, companies, courses, tests.
 *
 * Delete rules:
 *   - courses and tests: soft delete (`isActive = false`); restore with PATCH `{ isActive: true }`.
 *   - companies: 409 COMPANY_IN_USE while the company has tests.
 *   - tags: 409 TAG_IN_USE while a problem uses the tag.
 *
 * Questions of a test (full question in the body, `type` MCQ or PROGRAMMING):
 *   GET    /tests/{testId}/questions               list, in order
 *   POST   /tests/{testId}/questions               create → 201
 *   GET    /tests/{testId}/questions/{questionId}  detail
 *   PUT    /tests/{testId}/questions/{questionId}  replace
 *   DELETE /tests/{testId}/questions/{questionId}  delete → 204
 * Once a user started the test, these writes answer 409 TEST_LOCKED.
 * `POST /tests/{id}/copy` makes an inactive copy (new version) with all questions.
 *
 * Test cases of a problem (problems themselves: `POST|PATCH|DELETE /api/problems`):
 *   GET    /problems/{problemId}/test-cases               list, in judge order
 *   POST   /problems/{problemId}/test-cases               create → 201
 *   GET    /problems/{problemId}/test-cases/{testCaseId}  detail
 *   PUT    /problems/{problemId}/test-cases/{testCaseId}  replace
 *   DELETE /problems/{problemId}/test-cases/{testCaseId}  delete → 204
 * A problem keeps one visible example (409 PROBLEM_NEEDS_EXAMPLE) and at most
 * 100 cases (409 TOO_MANY_TEST_CASES).
 *
 * @swagger
 * tags:
 *   - name: Admin
 *     description: Content management for administrators (role ADMIN)
 * /api/admin/{resource}:
 *   parameters:
 *     - { in: path, name: resource, required: true, schema: { type: string, enum: [tags, companies, courses, tests] } }
 *   get:
 *     summary: List a resource (also inactive courses)
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *       - { in: query, name: pageSize, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
 *       - { in: query, name: search, schema: { type: string } }
 *     responses:
 *       200: { description: "`{ data, meta }`" }
 *       400: { description: VALIDATION_ERROR }
 *       401: { description: Not logged in }
 *       403: { description: Not an administrator }
 *   post:
 *     summary: Create a tag `{ name }`, company `{ name, logo? }` or course `{ title, description, isActive? }`
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: "`{ data }`" }
 *       400: { description: VALIDATION_ERROR, with `details` per field }
 *       401: { description: Not logged in }
 *       403: { description: Not an administrator }
 *       409: { description: TAG_NAME_TAKEN }
 * /api/admin/{resource}/{id}:
 *   parameters:
 *     - { in: path, name: resource, required: true, schema: { type: string, enum: [tags, companies, courses, tests] } }
 *     - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *   get:
 *     summary: Read one item
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "`{ data }`" }
 *       404: { description: TAG_NOT_FOUND, COMPANY_NOT_FOUND or COURSE_NOT_FOUND }
 *   patch:
 *     summary: Update some fields
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "`{ data }`" }
 *       400: { description: VALIDATION_ERROR }
 *       404: { description: Not found }
 *       409: { description: TAG_NAME_TAKEN }
 *   delete:
 *     summary: Delete (courses are soft deleted)
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       204: { description: Deleted }
 *       404: { description: Not found }
 *       409: { description: TAG_IN_USE or COMPANY_IN_USE }
 * /api/admin/tests/{id}/copy:
 *   post:
 *     summary: Copy a test with its questions (new inactive version)
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { name: { type: string } } }
 *     responses:
 *       201: { description: "`{ data }` the new test" }
 *       404: { description: TEST_NOT_FOUND }
 * /api/admin/tests/{testId}/questions:
 *   parameters:
 *     - { in: path, name: testId, required: true, schema: { type: string, format: uuid } }
 *   get:
 *     summary: List the questions of a test, with correct answers
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "`{ data }`" }
 *       404: { description: TEST_NOT_FOUND }
 *   post:
 *     summary: Add a question
 *     description: |
 *       MCQ: `{ type: MCQ, text, difficulty, selectionMode: SINGLE|MULTIPLE, options: [{ id, text }], correctAnswer: [id] }`,
 *       at least 2 options and 1 correct answer; SINGLE has exactly 1.
 *       PROGRAMMING: `{ type: PROGRAMMING, text, difficulty, programmingData: { starterCode?, testCases: [{ input, expectedOutput, explanation?, isExample? }] } }`.
 *       Optional: `points` (default 1), `timeLimit` in seconds, `order` (default last).
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: "`{ data }`" }
 *       400: { description: VALIDATION_ERROR }
 *       404: { description: TEST_NOT_FOUND }
 *       409: { description: TEST_LOCKED (users already took the test) }
 * /api/admin/tests/{testId}/questions/{questionId}:
 *   parameters:
 *     - { in: path, name: testId, required: true, schema: { type: string, format: uuid } }
 *     - { in: path, name: questionId, required: true, schema: { type: string, format: uuid } }
 *   get:
 *     summary: Read a question
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "`{ data }`" }
 *       404: { description: TEST_NOT_FOUND or QUESTION_NOT_FOUND }
 *   put:
 *     summary: Replace a question (same body as POST)
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "`{ data }`" }
 *       400: { description: VALIDATION_ERROR }
 *       404: { description: TEST_NOT_FOUND or QUESTION_NOT_FOUND }
 *       409: { description: TEST_LOCKED }
 *   delete:
 *     summary: Delete a question
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       204: { description: Deleted }
 *       404: { description: TEST_NOT_FOUND or QUESTION_NOT_FOUND }
 *       409: { description: TEST_LOCKED }
 * /api/admin/problems/{problemId}/test-cases:
 *   parameters:
 *     - { in: path, name: problemId, required: true, schema: { type: string, format: uuid } }
 *   get:
 *     summary: List the test cases of a problem, hidden ones included
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "`{ data }`" }
 *       404: { description: PROBLEM_NOT_FOUND }
 *   post:
 *     summary: Add a test case
 *     description: |
 *       `{ input: [JSON arguments], expectedOutput: JSON, explanation?, isExample?, isHidden?, order? }`.
 *       `isHidden` defaults to `!isExample`; an example cannot be hidden.
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: "`{ data }`" }
 *       400: { description: VALIDATION_ERROR }
 *       404: { description: PROBLEM_NOT_FOUND }
 *       409: { description: TOO_MANY_TEST_CASES }
 * /api/admin/problems/{problemId}/test-cases/{testCaseId}:
 *   parameters:
 *     - { in: path, name: problemId, required: true, schema: { type: string, format: uuid } }
 *     - { in: path, name: testCaseId, required: true, schema: { type: string, format: uuid } }
 *   get:
 *     summary: Read a test case
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "`{ data }`" }
 *       404: { description: PROBLEM_NOT_FOUND or TEST_CASE_NOT_FOUND }
 *   put:
 *     summary: Replace a test case (same body as POST)
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "`{ data }`" }
 *       400: { description: VALIDATION_ERROR }
 *       404: { description: PROBLEM_NOT_FOUND or TEST_CASE_NOT_FOUND }
 *       409: { description: PROBLEM_NEEDS_EXAMPLE }
 *   delete:
 *     summary: Delete a test case
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       204: { description: Deleted }
 *       404: { description: PROBLEM_NOT_FOUND or TEST_CASE_NOT_FOUND }
 *       409: { description: PROBLEM_NEEDS_EXAMPLE }
 */
export const createAdminRouter = (controller: AdminController): Router => {
  const router = Router();
  router.use(AuthMiddleware.validateToken, requireRole('ADMIN'));

  mountResource(router, '/tags', () => controller.tags);
  mountResource(router, '/companies', () => controller.companies);
  mountResource(router, '/courses', () => controller.courses);
  mountResource(router, '/tests', () => controller.tests);
  router.post('/tests/:id/copy', (req, res) => controller.tests.copy(req, res));

  const questions = '/tests/:testId/questions';
  router.get(questions, (req, res) => controller.questions.list(req, res));
  router.post(questions, (req, res) => controller.questions.create(req, res));
  router.get(`${questions}/:questionId`, (req, res) =>
    controller.questions.get(req, res)
  );
  router.put(`${questions}/:questionId`, (req, res) =>
    controller.questions.replace(req, res)
  );
  router.delete(`${questions}/:questionId`, (req, res) =>
    controller.questions.remove(req, res)
  );

  const testCases = '/problems/:problemId/test-cases';
  router.get(testCases, (req, res) => controller.testCases.list(req, res));
  router.post(testCases, (req, res) => controller.testCases.create(req, res));
  router.get(`${testCases}/:testCaseId`, (req, res) =>
    controller.testCases.get(req, res)
  );
  router.put(`${testCases}/:testCaseId`, (req, res) =>
    controller.testCases.replace(req, res)
  );
  router.delete(`${testCases}/:testCaseId`, (req, res) =>
    controller.testCases.remove(req, res)
  );

  return router;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyResourceController = AdminResourceController<any, any, any>;

/** The controller is read per request, like the other routers do. */
function mountResource(
  router: Router,
  path: string,
  resource: () => AnyResourceController
): void {
  router.get(path, (req, res) => resource().list(req, res));
  router.get(`${path}/:id`, (req, res) => resource().get(req, res));
  router.post(path, (req, res) => resource().create(req, res));
  router.patch(`${path}/:id`, (req, res) => resource().update(req, res));
  router.delete(`${path}/:id`, (req, res) => resource().remove(req, res));
}
