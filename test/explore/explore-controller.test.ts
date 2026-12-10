import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@logger', () => ({ default: { error: vi.fn() } }));

import { ExploreController } from '../../src/explore/infrastructure/controllers/explore.controller';
import { GetTopicsUseCase } from '../../src/explore/application/use-cases/get-topics.use-case';
import { GetTopicByIdUseCase } from '../../src/explore/application/use-cases/get-topic-by-id.use-case';
import { GetExploreMetadataUseCase } from '../../src/explore/application/use-cases/get-explore-metadata.use-case';
import { UpdateTopicProgressUseCase } from '../../src/explore/application/use-cases/update-topic-progress.use-case';
import {
  FakeTopicRepository,
  PROBLEM_A,
  TOPIC_ARRAYS,
  USER_ID,
} from './fake-topic.repository';
import type { Request, Response } from 'express';

interface FakeResponse {
  statusCode: number;
  body: unknown;
}

const call = async (
  handler: (req: Request, res: Response) => Promise<void>,
  req: Partial<Request>
): Promise<FakeResponse> => {
  const result: FakeResponse = { statusCode: 200, body: undefined };
  const res = {
    status(code: number) {
      result.statusCode = code;
      return this;
    },
    json(body: unknown) {
      result.body = body;
      return this;
    },
  };
  await handler(
    { query: {}, params: {}, ...req } as Request,
    res as unknown as Response
  );
  return result;
};

let repository: FakeTopicRepository;
let controller: ExploreController;

beforeEach(() => {
  repository = new FakeTopicRepository();
  controller = new ExploreController(
    new GetTopicsUseCase(repository),
    new GetTopicByIdUseCase(repository),
    new GetExploreMetadataUseCase(repository),
    new UpdateTopicProgressUseCase(repository)
  );
});

describe('ExploreController', () => {
  it('wraps the topics in { data }', async () => {
    const res = await call((q, r) => controller.listTopics(q, r), {});

    expect(res.statusCode).toBe(200);
    expect((res.body as { data: unknown[] }).data).toHaveLength(2);
  });

  it('returns { code, message, details } for a bad filter', async () => {
    const res = await call((q, r) => controller.listTopics(q, r), {
      query: { difficulty: 'easy' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: { difficulty: expect.any(String) },
    });
  });

  it('returns 400 when the topic id is not a UUID', async () => {
    const res = await call((q, r) => controller.getTopic(q, r), {
      params: { id: '1' },
    });

    expect(res.statusCode).toBe(400);
  });

  it('returns 404 TOPIC_NOT_FOUND for an unknown topic', async () => {
    const res = await call((q, r) => controller.getTopic(q, r), {
      params: { id: '99999999-9999-4999-8999-999999999999' },
    });

    expect(res).toEqual({
      statusCode: 404,
      body: {
        code: 'TOPIC_NOT_FOUND',
        message: expect.any(String),
      },
    });
  });

  it('updates progress for the logged-in user', async () => {
    const res = await call((q, r) => controller.setProgress(q, r), {
      userId: USER_ID,
      params: { topicId: TOPIC_ARRAYS, problemId: PROBLEM_A },
      body: { completed: true },
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ data: { progress: 33, completed: true } });
  });

  it('rejects a progress update without a user', async () => {
    const res = await call((q, r) => controller.setProgress(q, r), {
      params: { topicId: TOPIC_ARRAYS, problemId: PROBLEM_A },
      body: { completed: true },
    });

    expect(res.statusCode).toBe(401);
  });

  it('hides unexpected errors behind a generic 500', async () => {
    repository.findCategories = async () => {
      throw new Error('database password is wrong');
    };

    const res = await call((q, r) => controller.metadata(q, r), {});

    expect(res).toEqual({
      statusCode: 500,
      body: { code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error' },
    });
  });
});
