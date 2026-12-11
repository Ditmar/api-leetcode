import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { AppDependencies } from '../../src/app';
import type { Controllers } from '../../src/container';
import { ExploreController } from '../../src/explore/infrastructure/controllers/explore.controller';
import { GetTopicsUseCase } from '../../src/explore/application/use-cases/get-topics.use-case';
import { GetTopicByIdUseCase } from '../../src/explore/application/use-cases/get-topic-by-id.use-case';
import { GetExploreMetadataUseCase } from '../../src/explore/application/use-cases/get-explore-metadata.use-case';
import { UpdateTopicProgressUseCase } from '../../src/explore/application/use-cases/update-topic-progress.use-case';
import { InMemoryRefreshTokenRepository } from '../auth/helpers/in-memory-refresh-token-repository';
import {
  FakeTopicRepository,
  PROBLEM_A,
  TOPIC_ARRAYS,
} from './fake-topic.repository';

// Only the explore controller is called in these tests.
const unused = <T>(): T => ({}) as T;

const buildApp = async () => {
  const repository = new FakeTopicRepository();
  const refreshTokenRepository = new InMemoryRefreshTokenRepository();

  const controllers: Controllers = {
    auth: unused<Controllers['auth']>(),
    course: unused<Controllers['course']>(),
    tests: unused<Controllers['tests']>(),
    contests: unused<Controllers['contests']>(),
    problems: unused<Controllers['problems']>(),
    submissions: unused<Controllers['submissions']>(),
    explore: new ExploreController(
      new GetTopicsUseCase(repository),
      new GetTopicByIdUseCase(repository),
      new GetExploreMetadataUseCase(repository),
      new UpdateTopicProgressUseCase(repository)
    ),
    admin: unused<Controllers['admin']>(),
    refreshTokenRepository,
  };

  const deps: AppDependencies = { controllers, checkDatabase: async () => {} };
  const { createApp } = await import('../../src/app');
  return createApp(deps);
};

describe('explore routes (createApp, no database)', () => {
  it('GET /api/explore/topics answers { data } without a token', async () => {
    const response = await request(await buildApp()).get(
      '/api/explore/topics?difficulty=Beginner'
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({
      id: TOPIC_ARRAYS,
      difficulty: 'beginner',
      progress: 0,
    });
  });

  it('GET /api/explore/metadata answers the filters', async () => {
    const response = await request(await buildApp()).get(
      '/api/explore/metadata'
    );

    expect(response.status).toBe(200);
    expect(response.body.data.difficulties).toEqual([
      'beginner',
      'intermediate',
      'advanced',
    ]);
  });

  it('GET /api/explore/topics/:id answers 400 for an id that is not a UUID', async () => {
    const response = await request(await buildApp()).get(
      '/api/explore/topics/1'
    );

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });

  it('PATCH progress needs a token', async () => {
    const response = await request(await buildApp())
      .patch(`/api/explore/topics/${TOPIC_ARRAYS}/problems/${PROBLEM_A}`)
      .send({ completed: true });

    expect(response.status).toBe(401);
  });

  it('a bad token on an optional-auth route answers 401', async () => {
    const response = await request(await buildApp())
      .get('/api/explore/topics')
      .set('Authorization', 'Bearer not-a-real-token');

    expect(response.status).toBe(401);
  });
});
