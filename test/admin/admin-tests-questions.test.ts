import { beforeEach, describe, expect, it } from 'vitest';
import { ADMIN, MISSING_ID, buildAdminApp } from './build-admin-app';
import type {
  FakeCompanyRepository,
  FakeQuestionRepository,
  FakeTestRepository,
} from './fake-admin-repositories';

let tests: FakeTestRepository;
let questions: FakeQuestionRepository;
let companies: FakeCompanyRepository;
let api: Awaited<ReturnType<typeof buildAdminApp>>['api'];

beforeEach(async () => {
  const built = await buildAdminApp();
  ({ tests, questions, companies } = built.repos);
  api = built.api;
});

const mcq = (overrides: Record<string, unknown> = {}) => ({
  type: 'MCQ',
  text: 'What is 2 + 2?',
  difficulty: 'easy',
  selectionMode: 'SINGLE',
  options: [
    { id: 'a', text: '3' },
    { id: 'b', text: '4' },
  ],
  correctAnswer: ['b'],
  ...overrides,
});

const programming = (overrides: Record<string, unknown> = {}) => ({
  type: 'PROGRAMMING',
  text: 'Sum two numbers',
  difficulty: 'MEDIUM',
  points: 5,
  programmingData: {
    starterCode: 'function sum(a, b) {}',
    testCases: [
      { input: '1 2', expectedOutput: '3', isExample: true },
      { input: '5 5', expectedOutput: '10' },
    ],
  },
  ...overrides,
});

const post = (path: string, body: unknown) =>
  api()
    .post(path)
    .set('Authorization', ADMIN)
    .send(body as object);

describe('admin tests (API-034)', () => {
  it('builds a full test with questions using only API calls', async () => {
    const company = companies.seed('Acme');
    const created = await post('/api/admin/tests', {
      name: 'Acme interview',
      description: 'Warm-up questions',
      companyId: company.id,
      difficulty: 'medium',
      duration: 45,
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      difficulty: 'MEDIUM',
      isActive: true,
      companyId: company.id,
    });
    const testId = created.body.data.id;

    const first = await post(`/api/admin/tests/${testId}/questions`, mcq());
    const second = await post(
      `/api/admin/tests/${testId}/questions`,
      programming()
    );
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const list = await api()
      .get(`/api/admin/tests/${testId}/questions`)
      .set('Authorization', ADMIN);
    expect(list.status).toBe(200);
    expect(list.body.data).toEqual([
      expect.objectContaining({
        type: 'MCQ',
        order: 1,
        points: 1,
        timeLimit: null,
        // Ids are stored like the grader reads them.
        options: [
          { id: 'A', text: '3' },
          { id: 'B', text: '4' },
        ],
        correctAnswer: ['B'],
        programmingData: null,
      }),
      expect.objectContaining({
        type: 'PROGRAMMING',
        order: 2,
        points: 5,
        selectionMode: null,
        options: null,
      }),
    ]);

    const detail = await api()
      .get(`/api/admin/tests/${testId}`)
      .set('Authorization', ADMIN);
    expect(detail.body.data.questionCount).toBe(2);
  });

  it('answers 404 COMPANY_NOT_FOUND for an unknown company', async () => {
    const response = await post('/api/admin/tests', {
      name: 'Ghost test',
      description: 'x',
      companyId: MISSING_ID,
      difficulty: 'EASY',
      duration: 10,
    });
    expect(response.status).toBe(404);
    expect(response.body.code).toBe('COMPANY_NOT_FOUND');
  });

  it('answers 400 for a bad difficulty or duration', async () => {
    const response = await post('/api/admin/tests', {
      name: 'Bad test',
      description: 'x',
      difficulty: 'impossible',
      duration: 0,
    });
    expect(response.status).toBe(400);
    expect(Object.keys(response.body.details)).toEqual(
      expect.arrayContaining(['difficulty', 'duration'])
    );
  });

  it('soft deletes a test and restores it', async () => {
    const test = tests.seed('Old test', 4, 4);

    const deleted = await api()
      .delete(`/api/admin/tests/${test.id}`)
      .set('Authorization', ADMIN);
    expect(deleted.status).toBe(204);
    expect(tests.rows[0]?.isActive).toBe(false);

    const restored = await api()
      .patch(`/api/admin/tests/${test.id}`)
      .set('Authorization', ADMIN)
      .send({ isActive: true });
    expect(restored.body.data.isActive).toBe(true);
  });
});

describe('admin questions: MCQ validation', () => {
  const cases: [string, Record<string, unknown>, string][] = [
    [
      'only one option',
      { options: [{ id: 'A', text: '4' }], correctAnswer: ['A'] },
      'options',
    ],
    ['no correct answer', { correctAnswer: [] }, 'correctAnswer'],
    [
      'a correct answer that is not an option',
      { correctAnswer: ['Z'] },
      'correctAnswer',
    ],
    [
      'two correct answers in a SINGLE question',
      { correctAnswer: ['A', 'B'] },
      'correctAnswer',
    ],
    [
      'repeated option ids (case does not matter)',
      {
        options: [
          { id: 'A', text: '3' },
          { id: ' a ', text: '4' },
        ],
        correctAnswer: ['A'],
      },
      'options',
    ],
    ['an unknown field', { hint: 'easy' }, '_'],
    ['no type', { type: undefined }, 'type'],
  ];

  it.each(cases)('answers 400 for %s', async (_name, overrides, field) => {
    const test = tests.seed('Quiz');
    const response = await post(
      `/api/admin/tests/${test.id}/questions`,
      mcq(overrides)
    );
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.details).toHaveProperty(field);
    expect(questions.rows).toHaveLength(0);
  });

  it('accepts a MULTIPLE question with two correct answers', async () => {
    const test = tests.seed('Quiz');
    const response = await post(
      `/api/admin/tests/${test.id}/questions`,
      mcq({
        selectionMode: 'MULTIPLE',
        options: [
          { id: 'A', text: 'Array' },
          { id: 'B', text: 'Linked list' },
          { id: 'C', text: 'Integer' },
        ],
        correctAnswer: ['A', 'B'],
      })
    );
    expect(response.status).toBe(201);
    expect(response.body.data.correctAnswer).toEqual(['A', 'B']);
  });

  it('answers 400 for a programming question without test cases', async () => {
    const test = tests.seed('Quiz');
    const response = await post(
      `/api/admin/tests/${test.id}/questions`,
      programming({ programmingData: { testCases: [] } })
    );
    expect(response.status).toBe(400);
    expect(response.body.details).toHaveProperty('programmingData.testCases');
  });
});

describe('admin questions: replace, delete and not found', () => {
  it('replaces a question, keeps its order and can change its type', async () => {
    const test = tests.seed('Quiz');
    const created = await post(`/api/admin/tests/${test.id}/questions`, {
      ...mcq(),
      order: 7,
    });
    const id = created.body.data.id;

    const replaced = await api()
      .put(`/api/admin/tests/${test.id}/questions/${id}`)
      .set('Authorization', ADMIN)
      .send(programming());
    expect(replaced.status).toBe(200);
    expect(replaced.body.data).toMatchObject({
      id,
      type: 'PROGRAMMING',
      order: 7,
      options: null,
      correctAnswer: null,
    });
  });

  it('deletes a question', async () => {
    const test = tests.seed('Quiz');
    const created = await post(`/api/admin/tests/${test.id}/questions`, mcq());
    const response = await api()
      .delete(`/api/admin/tests/${test.id}/questions/${created.body.data.id}`)
      .set('Authorization', ADMIN);
    expect(response.status).toBe(204);
    expect(questions.rows).toHaveLength(0);
  });

  it('answers 404 for an unknown test or a question of another test', async () => {
    const missingTest = await post(
      `/api/admin/tests/${MISSING_ID}/questions`,
      mcq()
    );
    expect(missingTest.status).toBe(404);
    expect(missingTest.body.code).toBe('TEST_NOT_FOUND');

    const testA = tests.seed('A');
    const testB = tests.seed('B');
    const created = await post(`/api/admin/tests/${testA.id}/questions`, mcq());
    const wrongTest = await api()
      .get(`/api/admin/tests/${testB.id}/questions/${created.body.data.id}`)
      .set('Authorization', ADMIN);
    expect(wrongTest.status).toBe(404);
    expect(wrongTest.body.code).toBe('QUESTION_NOT_FOUND');
  });
});

describe('admin questions: tests that users already took', () => {
  it('answers 409 TEST_LOCKED to create, replace or delete', async () => {
    const test = tests.seed('Taken');
    const created = await post(`/api/admin/tests/${test.id}/questions`, mcq());
    const questionId = created.body.data.id;
    test.sessionCount = 2;
    test.submissionCount = 1;

    const add = await post(`/api/admin/tests/${test.id}/questions`, mcq());
    const replace = await api()
      .put(`/api/admin/tests/${test.id}/questions/${questionId}`)
      .set('Authorization', ADMIN)
      .send(mcq({ text: 'Changed' }));
    const remove = await api()
      .delete(`/api/admin/tests/${test.id}/questions/${questionId}`)
      .set('Authorization', ADMIN);

    for (const response of [add, replace, remove]) {
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        code: 'TEST_LOCKED',
        details: { sessionCount: 2, submissionCount: 1 },
      });
    }
    expect(questions.rows).toHaveLength(1);
    expect(questions.rows[0]?.text).toBe('What is 2 + 2?');
  });

  it('copies a taken test into an inactive version that can be edited', async () => {
    const test = tests.seed('Taken');
    await post(`/api/admin/tests/${test.id}/questions`, mcq());
    test.sessionCount = 1;

    const copy = await post(`/api/admin/tests/${test.id}/copy`, {
      name: 'Taken v2',
    });
    expect(copy.status).toBe(201);
    expect(copy.body.data).toMatchObject({
      name: 'Taken v2',
      isActive: false,
      questionCount: 1,
      sessionCount: 0,
    });

    const edit = await post(
      `/api/admin/tests/${copy.body.data.id}/questions`,
      programming()
    );
    expect(edit.status).toBe(201);
  });

  it('names the copy "<name> (copy)" by default', async () => {
    const test = tests.seed('Quiz');
    const copy = await post(`/api/admin/tests/${test.id}/copy`, {});
    expect(copy.body.data.name).toBe('Quiz (copy)');
  });
});
