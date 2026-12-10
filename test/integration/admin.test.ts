import { describe, expect, it } from 'vitest';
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
});
