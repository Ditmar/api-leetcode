import { describe, expect, it } from 'vitest';
import { bearer, createContest, createUser } from './support/factories';
import { useIntegrationContext } from './support/test-context';

const MISSING_ID = '00000000-0000-0000-0000-000000000000';
const DAY = 24 * 60 * 60 * 1000;

const contestShape = {
  id: expect.any(String),
  title: expect.any(String),
  description: expect.any(String),
  difficulty: expect.any(String),
  status: expect.any(String),
  startTime: expect.any(String),
  endTime: expect.any(String),
  durationMins: expect.any(Number),
  problems: expect.any(Array),
};

const newContest = () => ({
  title: 'Biweekly Contest',
  description: 'Two hours, four problems.',
  difficulty: 'MEDIUM',
  startTime: new Date(Date.now() + DAY).toISOString(),
  endTime: new Date(Date.now() + DAY + 2 * 60 * 60 * 1000).toISOString(),
  durationMins: 120,
});

describe('/api/contests', () => {
  const { prisma, api } = useIntegrationContext();

  describe('GET /', () => {
    it('lists contests (200)', async () => {
      await createContest(prisma);
      const res = await api().get('/api/contests');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        data: [expect.objectContaining(contestShape)],
      });
    });

    it('filters by status', async () => {
      await createContest(prisma, { title: 'Next week', status: 'upcoming' });
      // API-037: the status comes from the dates, so a past contest needs past dates.
      await createContest(prisma, {
        title: 'Last week',
        status: 'past',
        startTime: new Date(Date.now() - 8 * DAY),
        endTime: new Date(Date.now() - 7 * DAY),
      });
      const res = await api().get('/api/contests?status=past');
      expect(res.body.data.map((c: { title: string }) => c.title)).toEqual([
        'Last week',
      ]);
    });
  });

  describe('GET /stats', () => {
    it('counts contests by status and registrations (200)', async () => {
      const user = await createUser(prisma);
      const contest = await createContest(prisma);
      await api()
        .post(`/api/contests/${contest.id}/register`)
        .set('Authorization', bearer(user));

      const res = await api().get('/api/contests/stats');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        data: { live: 0, upcoming: 1, past: 0, totalRegistrations: 1 },
      });
    });
  });

  describe('GET /:id', () => {
    it('returns the contest (200)', async () => {
      const contest = await createContest(prisma);
      const res = await api().get(`/api/contests/${contest.id}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ ...contestShape, id: contest.id });
    });

    it('answers 404 for an unknown id and 400 for an invalid id', async () => {
      expect((await api().get(`/api/contests/${MISSING_ID}`)).status).toBe(404);
      expect((await api().get('/api/contests/abc')).status).toBe(400);
    });
  });

  describe('POST /:id/register', () => {
    it('registers the user once, even when called twice (200)', async () => {
      const user = await createUser(prisma);
      const contest = await createContest(prisma);

      const first = await api()
        .post(`/api/contests/${contest.id}/register`)
        .set('Authorization', bearer(user));
      const second = await api()
        .post(`/api/contests/${contest.id}/register`)
        .set('Authorization', bearer(user));

      expect(first.status).toBe(200);
      expect(first.body).toEqual({ success: true, data: { registered: true } });
      expect(second.status).toBe(200);
      expect(
        await prisma.contestRegistration.count({ where: { userId: user.id } })
      ).toBe(1);
    });

    it('answers 404 for an unknown contest and 401 without a token', async () => {
      const user = await createUser(prisma);
      const contest = await createContest(prisma);
      const missing = await api()
        .post(`/api/contests/${MISSING_ID}/register`)
        .set('Authorization', bearer(user));
      expect(missing.status).toBe(404);
      expect(
        (await api().post(`/api/contests/${contest.id}/register`)).status
      ).toBe(401);
    });
  });

  describe('POST / (create)', () => {
    it('creates the contest (201)', async () => {
      const user = await createUser(prisma, { role: 'ADMIN' });
      const res = await api()
        .post('/api/contests')
        .set('Authorization', bearer(user))
        .send(newContest());
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        ...contestShape,
        title: 'Biweekly Contest',
        status: 'upcoming',
      });
    });

    it('answers 400 when the end is before the start', async () => {
      const user = await createUser(prisma, { role: 'ADMIN' });
      const body = {
        ...newContest(),
        endTime: new Date(Date.now()).toISOString(),
      };
      const res = await api()
        .post('/api/contests')
        .set('Authorization', bearer(user))
        .send(body);
      expect(res.status).toBe(400);
    });

    it('answers 401 without a token', async () => {
      expect(
        (await api().post('/api/contests').send(newContest())).status
      ).toBe(401);
    });

    // Today an empty body reaches Prisma and returns 500 with the Prisma error text.
    // API-008 (#62) adds request validation.
    it.fails(
      'KNOWN BUG API-008: an empty body answers 400 without database details',
      async () => {
        const user = await createUser(prisma, { role: 'ADMIN' });
        const res = await api()
          .post('/api/contests')
          .set('Authorization', bearer(user))
          .send({});
        expect(res.status).toBe(400);
        expect(JSON.stringify(res.body)).not.toMatch(/prisma/i);
      }
    );
  });
});
