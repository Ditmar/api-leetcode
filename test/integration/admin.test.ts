import { describe, expect, it } from 'vitest';
import { PrismaHarnessProblemSource } from '../../src/code-harness/infrastructure/prisma-harness-problem.source';
import {
  bearer,
  createCompany,
  createCourse,
  createProblem,
  createUser,
} from './support/factories';
import { useIntegrationContext } from './support/test-context';

describe('/api/admin (API-034)', () => {
  const { prisma, api } = useIntegrationContext();
  const admin = () => createUser(prisma, { role: 'ADMIN' });

  it('answers 401 without a token and 403 for a normal user', async () => {
    const user = await createUser(prisma);

    expect((await api().get('/api/admin/courses')).status).toBe(401);
    const forbidden = await api()
      .post('/api/admin/tags')
      .set('Authorization', bearer(user))
      .send({ name: 'Graph' });
    expect(forbidden.status).toBe(403);
    expect(await prisma.tag.count()).toBe(0);
  });

  it('tags: create, 409 on duplicate name, 409 while a problem uses it', async () => {
    const auth = bearer(await admin());

    const created = await api()
      .post('/api/admin/tags')
      .set('Authorization', auth)
      .send({ name: 'Graph' });
    expect(created.status).toBe(201);

    const duplicate = await api()
      .post('/api/admin/tags')
      .set('Authorization', auth)
      .send({ name: 'graph' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('TAG_NAME_TAKEN');

    const problem = await createProblem(prisma);
    await prisma.problemTag.create({
      data: { problemId: problem.id, tagId: created.body.data.id },
    });
    const inUse = await api()
      .delete(`/api/admin/tags/${created.body.data.id}`)
      .set('Authorization', auth);
    expect(inUse.status).toBe(409);
    expect(inUse.body.code).toBe('TAG_IN_USE');
  });

  it('companies: delete only when the company has no tests', async () => {
    const auth = bearer(await admin());
    const used = await createCompany(prisma, 'Used');
    await prisma.test.create({
      data: {
        name: 'Interview',
        description: 'Practice',
        difficulty: 'EASY',
        duration: 30,
        companyId: used.id,
      },
    });
    const free = await createCompany(prisma, 'Free');

    const refused = await api()
      .delete(`/api/admin/companies/${used.id}`)
      .set('Authorization', auth);
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({
      code: 'COMPANY_IN_USE',
      details: { testCount: 1 },
    });

    const ok = await api()
      .delete(`/api/admin/companies/${free.id}`)
      .set('Authorization', auth);
    expect(ok.status).toBe(204);
    expect(await prisma.company.findMany({ select: { name: true } })).toEqual([
      { name: 'Used' },
    ]);
  });

  it('courses: soft delete keeps the row and hides it from users', async () => {
    const auth = bearer(await admin());
    const course = await createCourse(prisma, { title: 'Graphs' });

    const deleted = await api()
      .delete(`/api/admin/courses/${course.id}`)
      .set('Authorization', auth);
    expect(deleted.status).toBe(204);

    const row = await prisma.course.findUnique({ where: { id: course.id } });
    expect(row?.isActive).toBe(false);

    const adminList = await api()
      .get('/api/admin/courses')
      .set('Authorization', auth);
    expect(adminList.body.data).toEqual([
      expect.objectContaining({ id: course.id, isActive: false }),
    ]);

    const publicList = await api().get('/api/courses');
    expect(JSON.stringify(publicList.body)).not.toContain(course.id);
  });

  it('tests: build a full test by API, lock it after a session, copy it', async () => {
    const auth = bearer(await admin());
    const user = await createUser(prisma);

    const created = await api()
      .post('/api/admin/tests')
      .set('Authorization', auth)
      .send({
        name: 'Warm-up',
        description: 'Two questions',
        difficulty: 'easy',
        duration: 20,
      });
    expect(created.status).toBe(201);
    const testId = created.body.data.id;

    const mcq = await api()
      .post(`/api/admin/tests/${testId}/questions`)
      .set('Authorization', auth)
      .send({
        type: 'MCQ',
        text: 'Pick the even number',
        difficulty: 'easy',
        selectionMode: 'SINGLE',
        options: [
          { id: 'a', text: '3' },
          { id: 'b', text: '4' },
        ],
        correctAnswer: ['b'],
      });
    const code = await api()
      .post(`/api/admin/tests/${testId}/questions`)
      .set('Authorization', auth)
      .send({
        type: 'PROGRAMMING',
        text: 'Sum two numbers',
        difficulty: 'medium',
        programmingData: {
          testCases: [{ input: '1 2', expectedOutput: '3', isExample: true }],
        },
      });
    expect(mcq.status).toBe(201);
    expect(code.status).toBe(201);

    const stored = await prisma.question.findMany({
      where: { testId },
      orderBy: { order: 'asc' },
    });
    expect(stored.map(q => [q.type, q.order, q.selectionMode])).toEqual([
      ['MCQ', 1, 'SINGLE'],
      ['PROGRAMMING', 2, null],
    ]);
    expect(stored[0]?.correctAnswer).toEqual(['B']);

    // A user starts the test: its questions are frozen from now on.
    await prisma.testSession.create({
      data: {
        testId,
        userId: user.id,
        expiresAt: new Date(Date.now() + 20 * 60_000),
      },
    });
    const locked = await api()
      .delete(`/api/admin/tests/${testId}/questions/${mcq.body.data.id}`)
      .set('Authorization', auth);
    expect(locked.status).toBe(409);
    expect(locked.body.code).toBe('TEST_LOCKED');

    const copy = await api()
      .post(`/api/admin/tests/${testId}/copy`)
      .set('Authorization', auth)
      .send({ name: 'Warm-up v2' });
    expect(copy.status).toBe(201);
    expect(copy.body.data).toMatchObject({
      isActive: false,
      questionCount: 2,
      sessionCount: 0,
    });
    const copied = await prisma.question.findMany({
      where: { testId: copy.body.data.id },
      orderBy: { order: 'asc' },
    });
    expect(copied.map(q => q.correctAnswer)).toEqual([['B'], null]);
  });
  it('problem test cases: the judge reads what the admin saves', async () => {
    const auth = bearer(await admin());
    const problem = await createProblem(prisma);
    const base = `/api/admin/problems/${problem.id}/test-cases`;

    const created = await api()
      .post(base)
      .set('Authorization', auth)
      .send({ input: [[1, 1], 2], expectedOutput: null });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ order: 3, isHidden: true });

    const list = await api().get(base).set('Authorization', auth);
    expect(list.body.data).toHaveLength(3);

    const judged = await new PrismaHarnessProblemSource(prisma).load(
      problem.id,
      'submit'
    );
    expect(judged?.cases[judged.cases.length - 1]).toMatchObject({
      id: created.body.data.id,
      input: [[1, 1], 2],
      expectedOutput: null,
      hidden: true,
    });

    const [example] = list.body.data;
    const lastExample = await api()
      .delete(`${base}/${example.id}`)
      .set('Authorization', auth);
    expect(lastExample.status).toBe(409);
    expect(lastExample.body.code).toBe('PROBLEM_NEEDS_EXAMPLE');
  });
});
