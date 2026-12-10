import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { TestSessionError } from '../../../../src/tests/domain/entities/TestSessionError';
import { SubmitTestUseCase } from '../../../../src/tests/application/submit-test/SubmitTestUseCase';
import type {
  Question,
  SelectionMode,
} from '../../../../src/tests/domain/entities/Question';
import {
  gradeSelection,
  InvalidSelectionError,
} from '../../../../src/tests/domain/grade-selection';
import type {
  TestRepository,
  WritableSession,
} from '../../../../src/tests/domain/repositories/TestRepository';
import { TestController } from '../../../../src/tests/infraestructure/controller/TestController';

const testId = '11111111-1111-4111-8111-111111111111';
const sessionId = '22222222-2222-4222-8222-222222222222';
const questionId = '33333333-3333-4333-8333-333333333333';

const question = (selectionMode: SelectionMode): Question => ({
  id: questionId,
  testId,
  type: 'MCQ',
  selectionMode,
  text: 'Select the correct options',
  difficulty: 'EASY',
  points: 4,
  timeLimit: null,
  order: 1,
  options: [
    { id: ' A ' },
    { id: 'B' },
    { id: 'C' },
  ] as unknown as Question['options'],
  correctAnswer: selectionMode === 'SINGLE' ? ['A'] : [' a ', 'C'],
  createdAt: new Date(),
  updatedAt: new Date(),
});

describe('gradeSelection', () => {
  it.each<[SelectionMode, string[], boolean]>([
    ['SINGLE', ['A'], true],
    ['SINGLE', ['B'], false],
    ['MULTIPLE', ['A', 'C'], true],
    ['MULTIPLE', ['C', 'A'], true],
    ['MULTIPLE', ['A'], false],
    ['MULTIPLE', ['A', 'B', 'C'], false],
    ['MULTIPLE', [], false],
    ['SINGLE', [], false],
    ['MULTIPLE', [' c ', 'a'], true],
  ])('grades %s with %j as %s', (mode, selection, expected) => {
    expect(gradeSelection(question(mode), selection).isCorrect).toBe(expected);
  });

  it.each<[SelectionMode, string[]]>([
    ['MULTIPLE', ['A', ' a ']],
    ['MULTIPLE', ['Z']],
    ['MULTIPLE', [' ']],
    ['SINGLE', ['A', 'C']],
  ])('rejects invalid %s selections %j', (mode, selection) => {
    expect(() => gradeSelection(question(mode), selection)).toThrow(
      InvalidSelectionError
    );
  });

  it('folds ASCII case without changing or expanding non-ASCII identifiers', () => {
    const unicodeQuestion: Question = {
      ...question('MULTIPLE'),
      options: [
        { id: 'ßa' },
        { id: 'SSA' },
        { id: 'é' },
        { id: 'É' },
      ] as unknown as Question['options'],
      correctAnswer: ['ßa', 'é'],
    };

    expect(gradeSelection(unicodeQuestion, ['\u00a0ßA', 'é\uFEFF'])).toEqual({
      selectedOptions: ['ßA', 'é'],
      isCorrect: true,
    });
    expect(gradeSelection(unicodeQuestion, ['SSA', 'É']).isCorrect).toBe(false);
  });

  it('checks collisions in the question definition', () => {
    const invalidQuestion = {
      ...question('MULTIPLE'),
      correctAnswer: ['A', ' a '],
    };
    expect(() => gradeSelection(invalidQuestion, ['A'])).toThrow(
      'Invalid multiple-choice question configuration'
    );
  });
});

const createTest = (questions: Question[]) => {
  const saveAnswer = vi.fn().mockResolvedValue(undefined);
  const createSubmission = vi.fn().mockImplementation(async data => ({
    ...data,
    id: 'submission',
    testId,
    sessionId,
    userId: 'user',
    submittedAt: new Date(),
  }));
  const repository = {
    saveAnswer,
    createSubmission,
    getCompletedSession: vi.fn().mockResolvedValue(null),
    withWritableSession: vi.fn(async (_key, operation) =>
      operation({
        expired: false,
        getQuestions: async () => questions,
        getAnswers: async () => [],
        saveAnswers: async (answers: unknown[]) => {
          for (const answer of answers) await saveAnswer(answer);
        },
        complete: createSubmission,
      })
    ),
  };
  const submit = new SubmitTestUseCase(repository as unknown as TestRepository);
  const controller = new TestController(
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    submit,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never
  );
  const app = express();
  app.use(express.json());
  app.post('/api/tests/:id/submit', (req, res) =>
    controller.submitTest(Object.assign(req, { userId: 'user' }), res)
  );
  return { app, repository, submit };
};
describe('submitting selections', () => {
  it.each<[string[], number]>([
    [['A'], 0],
    [['A', 'C'], 4],
  ])('awards the expected points for %j', async (selection, score) => {
    const { app, repository } = createTest([question('MULTIPLE')]);
    const response = await request(app)
      .post('/api/tests/' + testId + '/submit')
      .send({
        sessionId,
        answers: [{ questionId, selectedOptions: selection }],
      });

    expect(response.status).toBe(201);
    expect(response.body.data.score).toBe(score);
    expect(repository.saveAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ selectedOptions: selection })
    );
  });

  it('accepts and normalizes the legacy scalar', async () => {
    const { app, repository } = createTest([question('SINGLE')]);
    const response = await request(app)
      .post('/api/tests/' + testId + '/submit')
      .send({ sessionId, answers: [{ questionId, selectedOption: ' a ' }] });

    expect(response.status).toBe(201);
    expect(response.body.data.score).toBe(4);
    expect(repository.saveAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ selectedOptions: ['A'] })
    );
  });

  it.each([
    { selectedOption: 'A', selectedOptions: ['A'] },
    { selectedOptions: 'A' },
    { selectedOptions: [' '] },
    { selectedOptions: ['A', ' a '] },
    { selectedOptions: ['Z'] },
    { selectedOptions: ['A', 'C'] },
  ])('rejects invalid selections %j before saving answers', async input => {
    const { app, repository } = createTest([question('SINGLE')]);
    const response = await request(app)
      .post('/api/tests/' + testId + '/submit')
      .send({ sessionId, answers: [{ questionId, ...input }] });

    expect(response.status).toBe(400);
    expect(repository.saveAnswer).not.toHaveBeenCalled();
  });

  it('validates later MCQ answers before saving earlier answers', async () => {
    const { repository, submit } = createTest([
      question('SINGLE'),
      { ...question('MULTIPLE'), id: 'other' },
    ]);
    await expect(
      submit.execute(
        testId,
        sessionId,
        [
          { questionId, selectedOptions: ['A'] },
          { questionId: 'other', selectedOptions: ['unknown'] },
        ],
        'user'
      )
    ).rejects.toThrow(InvalidSelectionError);
    expect(repository.saveAnswer).not.toHaveBeenCalled();
  });

  it('retains programming answers rather than inventing a grade when the grader is absent', async () => {
    const { repository, submit } = createTest([
      { ...question('SINGLE'), type: 'PROGRAMMING', selectionMode: null },
    ]);
    await expect(
      submit.execute(
        testId,
        sessionId,
        [
          {
            questionId,
            selectedOptions: [],
            code: 'return 1;',
            language: 'javascript',
          },
        ],
        'user'
      )
    ).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(repository.saveAnswer).not.toHaveBeenCalled();
    expect(repository.createSubmission).not.toHaveBeenCalled();
  });
});

describe('grading transaction boundary', () => {
  const programmingQuestion = {
    ...question('SINGLE'),
    type: 'PROGRAMMING' as const,
    selectionMode: null,
  };
  const answer = {
    questionId,
    selectedOptions: [],
    code: 'console.log(1)',
    language: 'javascript',
  };

  it('grades only after the snapshot transaction releases its lock', async () => {
    const { repository } = createTest([programmingQuestion]);
    const original = repository.withWritableSession.getMockImplementation()!;
    let locked = false;
    repository.withWritableSession.mockImplementation(
      async (key, operation) => {
        locked = true;
        try {
          return await original(key, operation);
        } finally {
          locked = false;
        }
      }
    );
    const grade = vi.fn(async () => {
      expect(locked).toBe(false);
      return true;
    });
    const result = await new SubmitTestUseCase(
      repository as unknown as TestRepository,
      { grade }
    ).execute(testId, sessionId, [answer], 'user');
    expect(result.score).toBe(4);
    expect(grade).toHaveBeenCalledTimes(1);
    expect(repository.withWritableSession).toHaveBeenCalledTimes(2);
  });

  it('does not finalize a stale snapshot if autosave changes while grading', async () => {
    const { repository } = createTest([programmingQuestion]);
    const original = repository.withWritableSession.getMockImplementation()!;
    let changed = false;
    repository.withWritableSession.mockImplementation(async (key, operation) =>
      original(key, (session: WritableSession) =>
        operation({
          ...session,
          getAnswers: async () =>
            changed ? [{ ...answer, code: 'new code' }] : [],
        })
      )
    );
    const grade = vi.fn(async () => {
      changed = true;
      return true;
    });
    await expect(
      new SubmitTestUseCase(repository as unknown as TestRepository, {
        grade,
      }).execute(testId, sessionId, [answer], 'user')
    ).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(repository.createSubmission).not.toHaveBeenCalled();
    expect(repository.saveAnswer).not.toHaveBeenCalled();
  });

  it('returns the committed result if another submit closes the session first', async () => {
    const { repository } = createTest([programmingQuestion]);
    const original = repository.withWritableSession.getMockImplementation()!;
    repository.withWritableSession
      .mockImplementationOnce(original)
      .mockRejectedValueOnce(new TestSessionError('CLOSED', 'Closed'));
    const completed = {
      id: 'winner',
      testId,
      sessionId,
      userId: 'user',
      score: 0,
      maxScore: 4,
      breakdown: [],
      submittedAt: new Date(),
    };
    repository.getCompletedSession.mockResolvedValue(completed);
    const result = await new SubmitTestUseCase(
      repository as unknown as TestRepository,
      { grade: async () => true }
    ).execute(testId, sessionId, [answer], 'user');
    expect(result.submissionId).toBe('winner');
    expect(repository.createSubmission).not.toHaveBeenCalled();
  });

  it('keeps an on-time submission if the deadline passes during grading', async () => {
    const { repository } = createTest([programmingQuestion]);
    const original = repository.withWritableSession.getMockImplementation()!;
    let expired = false;
    repository.withWritableSession.mockImplementation(async (key, operation) =>
      original(key, (session: WritableSession) =>
        operation({ ...session, expired })
      )
    );
    const result = await new SubmitTestUseCase(
      repository as unknown as TestRepository,
      {
        grade: async () => {
          expired = true;
          return true;
        },
      }
    ).execute(testId, sessionId, [answer], 'user');
    expect(result.score).toBe(4);
  });
});
