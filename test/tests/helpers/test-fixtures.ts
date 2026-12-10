import type { Test } from '../../../src/tests/domain/entities/Test';
import type { TestSession } from '../../../src/tests/domain/entities/TestSession';
import type { Question } from '../../../src/tests/domain/entities/Question';

export const TEST_ID = 'test-1';
export const USER_ID = 'user-1';
export const SESSION_ID = 'session-1';

export const FIXED_DATE = new Date(
  '2026-01-01T12:00:00.000Z'
);

export function createTest(
  overrides: Partial<Test> = {}
): Test {
  return {
    id: TEST_ID,
    name: 'Programming Fundamentals',
    description: 'Programming knowledge assessment',
    companyId: null,
    difficulty: 'EASY',
    duration: 60,
    isActive: true,
    createdAt: FIXED_DATE,
    updatedAt: FIXED_DATE,
    questions: [
      {
        id: 'question-1',
        type: 'MCQ',
        difficulty: 'EASY',
        points: 7,
      },
      {
        id: 'question-2',
        type: 'MCQ',
        difficulty: 'EASY',
        points: 3,
      },
    ],
    ...overrides,
  };
}

export function createSession(
  overrides: Partial<TestSession> = {}
): TestSession {
  return {
    id: SESSION_ID,
    testId: TEST_ID,
    userId: USER_ID,
    startedAt: FIXED_DATE,
    expiresAt: new Date(
      FIXED_DATE.getTime() + 60 * 60 * 1000
    ),
    isActive: true,
    ...overrides,
  };
}

export function createQuestion(
  overrides: Partial<Question> = {}
): Question {
  return {
    id: 'question-1',
    testId: TEST_ID,
    type: 'MCQ',
    selectionMode: 'SINGLE',
    text: 'What is 2 + 2?',
    difficulty: 'EASY',
    points: 7,
    timeLimit: null,
    order: 1,
    options: [
      { id: 'A', text: '3' },
      { id: 'B', text: '4' },
      { id: 'C', text: '5' },
    ] as unknown as Question['options'],
    correctAnswer: ['B'],
    createdAt: FIXED_DATE,
    updatedAt: FIXED_DATE,
    ...overrides,
  };
}