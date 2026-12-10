import 'reflect-metadata';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../../src/config/config';
import type { PrismaClient } from '@prisma/client';
import { createContainer } from '../../../src/container';
import { createTestRoutes } from '../../../src/tests/infraestructure/routes/test-routes';

const submission = {
  findUnique: vi.fn(),
  findMany: vi.fn(),
  count: vi.fn(),
};

const db = {
  submission,
  $transaction: vi.fn((operations: Promise<unknown>[]) =>
    Promise.all(operations)
  ),
};

const app = express();
app.use(
  '/api/tests',
  createTestRoutes(createContainer(db as unknown as PrismaClient).tests)
);

const userId = 'owner';
const otherUserId = 'other-user';
const submissionId = '11111111-1111-4111-8111-111111111111';
const resultPath = `/api/tests/results/${submissionId}`;
const historyPath = '/api/tests/me/history';
const bearer = (id: string, expiresIn = 60) =>
  `Bearer ${jwt.sign({ id }, config.JWT.secret, { expiresIn })}`;

const older = {
  id: submissionId,
  test: { id: 'exam', name: 'Backend' },
  score: 0,
  maxScore: 10,
  submittedAt: new Date('2026-01-01T12:00:00Z'),
};
const newer = {
  ...older,
  id: '22222222-2222-4222-8222-222222222222',
  score: 8,
  submittedAt: new Date('2026-01-02T12:00:00Z'),
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe.each([resultPath, historyPath])('JWT for %s', path => {
  it('rejects missing credentials and x-user-id alone', async () => {
    await request(app).get(path).expect(401);
    await request(app).get(path).set('x-user-id', userId).expect(401);
    expect(submission.findUnique).not.toHaveBeenCalled();
    expect(submission.findMany).not.toHaveBeenCalled();
  });

  it('rejects invalid or expired tokens and JWTs without an identity', async () => {
    const noIdentity = jwt.sign({}, config.JWT.secret, { expiresIn: 60 });
    for (const authorization of [
      'Bearer invalid',
      bearer(userId, -1),
      `Bearer ${noIdentity}`,
    ]) {
      await request(app)
        .get(path)
        .set('Authorization', authorization)
        .expect(401);
    }
    expect(submission.findUnique).not.toHaveBeenCalled();
    expect(submission.findMany).not.toHaveBeenCalled();
  });
});

describe('GET /api/tests/results/:submissionId', () => {
  it('returns the owner’s submitted answers and MCQ corrections without hidden data', async () => {
    submission.findUnique.mockResolvedValueOnce({
      ...older,
      test: {
        ...older.test,
        questions: [
          {
            id: 'mcq',
            type: 'MCQ',
            text: 'Choose one',
            points: 5,
            options: [
              { id: 'B', text: 'Option B', internal: 'private-option' },
            ],
            correctAnswer: ['B'],
          },
          {
            id: 'code',
            type: 'PROGRAMMING',
            text: 'Write a function',
            points: 5,
            programmingData: { testCases: [{ input: 'hidden-input' }] },
          },
        ],
      },
      session: {
        answers: [
          {
            questionId: 'mcq',
            selectedOptions: ['A'],
            code: null,
            language: null,
            isCorrect: false,
            points: 0,
          },
        ],
      },
    });

    const response = await request(app)
      .get(resultPath)
      .set('Authorization', bearer(userId))
      .set('x-user-id', otherUserId)
      .expect(200);

    expect(submission.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: submissionId, userId, session: { userId } },
      })
    );
    const questionSelect =
      submission.findUnique.mock.calls[0]?.[0].select.test.select.questions
        .select;
    expect(questionSelect).not.toHaveProperty('programmingData');
    expect(response.body.data).toMatchObject({
      submissionId,
      test: older.test,
      score: 0,
      maxScore: 10,
      submittedAt: older.submittedAt.toISOString(),
      questions: [
        {
          id: 'mcq',
          options: [{ id: 'B', text: 'Option B' }],
          correctAnswer: ['B'],
          answer: { selectedOptions: ['A'], isCorrect: false, points: 0 },
        },
        { id: 'code', answer: null },
      ],
    });
    expect(response.body.data.questions[1]).not.toHaveProperty('correctAnswer');
    expect(response.text).not.toMatch(/hidden-input|testCases|private-option/);
  });

  it('returns the same 404 for another user’s submission and an absent submission', async () => {
    submission.findUnique.mockResolvedValue(null);
    const foreign = await request(app)
      .get(resultPath)
      .set('Authorization', bearer(otherUserId))
      .set('x-user-id', userId)
      .expect(404);
    const missing = await request(app)
      .get(resultPath)
      .set('Authorization', bearer(userId))
      .expect(404);

    expect(submission.findUnique).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          id: submissionId,
          userId: otherUserId,
          session: { userId: otherUserId },
        },
      })
    );
    expect(foreign.body).toEqual(missing.body);
    expect(missing.body).toEqual({
      success: false,
      error: 'Submission not found',
    });
  });
});

describe('GET /api/tests/me/history', () => {
  it('returns an empty history scoped to the authenticated user', async () => {
    submission.findMany.mockResolvedValueOnce([]);
    submission.count.mockResolvedValueOnce(0);
    const response = await request(app)
      .get(historyPath)
      .set('Authorization', bearer(otherUserId))
      .expect(200);

    expect(submission.count).toHaveBeenCalledWith({
      where: { userId: otherUserId, session: { userId: otherUserId } },
    });
    expect(db.$transaction).toHaveBeenCalledWith(
      expect.arrayContaining([expect.any(Promise), expect.any(Promise)]),
      { isolationLevel: 'RepeatableRead' }
    );
    expect(response.body).toEqual({
      success: true,
      data: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
    });
  });

  it('requests newest-first pages and returns scores, dates and pagination', async () => {
    submission.findMany
      .mockResolvedValueOnce([newer])
      .mockResolvedValueOnce([older]);
    submission.count.mockResolvedValue(2);

    for (const [index, delivery] of [newer, older].entries()) {
      const page = index + 1;
      const response = await request(app)
        .get(historyPath)
        .query({ page, limit: 1, userId: otherUserId })
        .set('Authorization', bearer(userId))
        .expect(200);
      expect(submission.findMany).toHaveBeenNthCalledWith(
        page,
        expect.objectContaining({
          where: { userId, session: { userId } },
          skip: index,
          take: 1,
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        })
      );
      expect(response.body).toEqual({
        success: true,
        data: [
          {
            submissionId: delivery.id,
            test: delivery.test,
            score: delivery.score,
            maxScore: delivery.maxScore,
            submittedAt: delivery.submittedAt.toISOString(),
          },
        ],
        pagination: { page, limit: 1, total: 2, totalPages: 2 },
      });
    }
  });

  it.each(['page=0', 'page=1.5', 'limit=101', 'page=1&page=2'])(
    'rejects invalid pagination (%s)',
    async query => {
      await request(app)
        .get(`${historyPath}?${query}`)
        .set('Authorization', bearer(userId))
        .expect(400);
      expect(submission.findMany).not.toHaveBeenCalled();
    }
  );
});
