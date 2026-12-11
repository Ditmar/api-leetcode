import { beforeEach, describe, expect, it } from 'vitest';
import { ADMIN, MISSING_ID, buildAdminApp } from './build-admin-app';
import type { FakeTestCaseRepository } from './fake-admin-repositories';

let testCases: FakeTestCaseRepository;
let api: Awaited<ReturnType<typeof buildAdminApp>>['api'];

beforeEach(async () => {
  const built = await buildAdminApp();
  testCases = built.repos.testCases;
  api = built.api;
});

const path = (problemId: string, testCaseId?: string) =>
  `/api/admin/problems/${problemId}/test-cases${testCaseId ? `/${testCaseId}` : ''}`;

const send = (
  method: 'post' | 'put',
  url: string,
  body: Record<string, unknown>
) => api()[method](url).set('Authorization', ADMIN).send(body);

describe('admin problem test cases (API-034)', () => {
  it('adds a hidden case at the end and lists every case with its output', async () => {
    const { problemId } = testCases.seedProblem();

    const created = await send('post', path(problemId), {
      input: [[2, 7, 11, 15], 9],
      expectedOutput: [0, 1],
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      problemId,
      isExample: false,
      isHidden: true,
      explanation: null,
      order: 2,
    });

    const list = await api().get(path(problemId)).set('Authorization', ADMIN);
    expect(list.status).toBe(200);
    expect(list.body.data.map((tc: { order: number }) => tc.order)).toEqual([
      1, 2,
    ]);
    expect(list.body.data[1].expectedOutput).toEqual([0, 1]);
  });

  it('accepts null as an expected output but not a missing one', async () => {
    const { problemId } = testCases.seedProblem();

    const nullOutput = await send('post', path(problemId), {
      input: [[]],
      expectedOutput: null,
    });
    expect(nullOutput.status).toBe(201);
    expect(nullOutput.body.data.expectedOutput).toBeNull();

    const missing = await send('post', path(problemId), { input: [[]] });
    expect(missing.status).toBe(400);
    expect(missing.body.details).toHaveProperty('expectedOutput');
  });

  it.each([
    [
      'input that is not an argument list',
      { input: 5, expectedOutput: 1 },
      'input',
    ],
    [
      'an example that is hidden',
      { input: [1], expectedOutput: 1, isExample: true, isHidden: true },
      'isHidden',
    ],
    ['a negative order', { input: [1], expectedOutput: 1, order: -1 }, 'order'],
    ['an unknown field', { input: [1], expectedOutput: 1, weight: 2 }, '_'],
  ])('answers 400 for %s', async (_name, body, field) => {
    const { problemId } = testCases.seedProblem();
    const response = await send('post', path(problemId), body);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.details).toHaveProperty(field);
  });

  it('replaces a case and keeps its order when none is sent', async () => {
    const { problemId } = testCases.seedProblem();
    const created = await send('post', path(problemId), {
      input: [1, 1],
      expectedOutput: 2,
      order: 5,
    });

    const replaced = await send('put', path(problemId, created.body.data.id), {
      input: [2, 2],
      expectedOutput: 4,
      explanation: 'Two plus two',
    });
    expect(replaced.status).toBe(200);
    expect(replaced.body.data).toMatchObject({
      input: [2, 2],
      expectedOutput: 4,
      explanation: 'Two plus two',
      order: 5,
    });
  });

  it('keeps at least one visible example (409 PROBLEM_NEEDS_EXAMPLE)', async () => {
    const { problemId, exampleId } = testCases.seedProblem();

    const hideIt = await send('put', path(problemId, exampleId), {
      input: [1, 2],
      expectedOutput: 3,
      isExample: false,
    });
    expect(hideIt.status).toBe(409);
    expect(hideIt.body.code).toBe('PROBLEM_NEEDS_EXAMPLE');

    const deleteIt = await api()
      .delete(path(problemId, exampleId))
      .set('Authorization', ADMIN);
    expect(deleteIt.status).toBe(409);

    // With a second visible example, the first one can go.
    await send('post', path(problemId), {
      input: [5, 5],
      expectedOutput: 10,
      isExample: true,
    });
    const deleted = await api()
      .delete(path(problemId, exampleId))
      .set('Authorization', ADMIN);
    expect(deleted.status).toBe(204);
    expect(await testCases.listByProblem(problemId)).toHaveLength(1);
  });

  it('answers 409 TOO_MANY_TEST_CASES after 100 cases', async () => {
    const { problemId } = testCases.seedProblem();
    for (let order = 2; order <= 100; order += 1) {
      await testCases.create(problemId, {
        input: [order],
        expectedOutput: order,
        explanation: null,
        isExample: false,
        isHidden: true,
        order,
      });
    }

    const response = await send('post', path(problemId), {
      input: [101],
      expectedOutput: 101,
    });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      code: 'TOO_MANY_TEST_CASES',
      details: { max: 100 },
    });
  });

  it('answers 404 for an unknown problem or a case of another problem', async () => {
    const unknown = await api()
      .get(path(MISSING_ID))
      .set('Authorization', ADMIN);
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('PROBLEM_NOT_FOUND');

    const first = testCases.seedProblem();
    const second = testCases.seedProblem();
    const wrong = await api()
      .get(path(second.problemId, first.exampleId))
      .set('Authorization', ADMIN);
    expect(wrong.status).toBe(404);
    expect(wrong.body.code).toBe('TEST_CASE_NOT_FOUND');
  });
});
