import { PrismaClient } from '@prisma/client';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { GetContestsUseCase } from '../../src/contests/application/use-cases/get-contests.use-case';
import { GetContestByIdUseCase } from '../../src/contests/application/use-cases/get-contest-by-id.use-case';
import { CreateContestUseCase } from '../../src/contests/application/use-cases/create-contest.use-case';
import { RegisterForContestUseCase } from '../../src/contests/application/use-cases/register-for-contest.use-case';
import { GetContestStatsUseCase } from '../../src/contests/application/use-cases/get-contest-stats.use-case';
import { ContestsController } from '../../src/contests/infrastructure/controllers/contests.controller';

function setup() {
  const repository = {
    getAll: vi.fn().mockResolvedValue([]),
    getById: vi.fn(),
    create: vi.fn(),
    getStats: vi.fn(),
  };
  const controller = new ContestsController(
    new GetContestsUseCase(repository),
    new GetContestByIdUseCase(repository),
    new CreateContestUseCase(repository),
    new RegisterForContestUseCase(repository, new PrismaClient()),
    new GetContestStatsUseCase(repository)
  );
  const app = express();
  app.get('/contests', (req, res) => controller.getContests(req, res));
  return { app, repository };
}

describe('GET /contests pagination', () => {
  it.each(['page', 'pageSize'])(
    'rejects invalid %s before querying',
    async parameter => {
      const { app, repository } = setup();

      for (const value of ['0', '-1', '1.5', 'abc', '9007199254740992']) {
        const response = await request(app)
          .get('/contests')
          .query({ [parameter]: value })
          .expect(400);
        expect(response.body).toMatchObject({
          success: false,
          error: expect.any(String),
        });
      }

      expect(repository.getAll).not.toHaveBeenCalled();
    }
  );

  it('rejects repeated parameters and offsets outside the safe integer range', async () => {
    const { app, repository } = setup();

    await request(app).get('/contests?page=1&page=2').expect(400);
    await request(app).get('/contests?pageSize=101').expect(400);
    await request(app)
      .get('/contests?page=9007199254740991&pageSize=2')
      .expect(400);

    expect(repository.getAll).not.toHaveBeenCalled();
  });

  it.each(['page=2&pageSize=3', 'page=2&limit=3', 'skip=3&take=3'])(
    'uses the expected repository pagination for %s',
    async query => {
      const { app, repository } = setup();

      await request(app)
        .get('/contests?' + query)
        .expect(200);
      expect(repository.getAll).toHaveBeenCalledWith({
        status: undefined,
        skip: 3,
        take: 3,
      });
    }
  );
});
