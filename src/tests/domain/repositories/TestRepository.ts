import { Test } from '../entities/Test';
import { TestSession } from '../entities/TestSession';
import { Question } from '../entities/Question';
import { Submission } from '../entities/Submission';

export interface GetTestsParams {
  page: number;
  limit: number;
  search?: string;
  companyId?: string;
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
  orderBy?: string;
}

export interface GetTestsResult {
  companies: Array<{ id: string; name: string }>;
  data: Test[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AnswerInput {
  questionId: string;
  selectedOptions: string[];
  code?: string;
  language?: string;
}

export interface WritableSession {
  expired: boolean;
  getQuestions(): Promise<Question[]>;
  getAnswers(): Promise<AnswerInput[]>;
  saveAnswers(
    answers: Array<AnswerInput & { isCorrect?: boolean; points?: number }>
  ): Promise<void>;
  complete(
    data: Pick<Submission, 'score' | 'maxScore' | 'breakdown'>
  ): Promise<Submission>;
}

export interface SessionWithRelations extends TestSession {
  answers?: AnswerInput[];
  test?: Test;
  user?: {
    id: string;
    email: string;
    name: string;
  };
}

export interface TestHistoryEntry {
  id: string;
  test: Pick<Test, 'id' | 'name'>;
  score: number;
  maxScore: number;
  submittedAt: Date;
}

export interface SubmittedAnswer {
  questionId: string;
  selectedOptions: string[];
  code: string | null;
  language: string | null;
  isCorrect: boolean | null;
  points: number | null;
}

export interface SubmittedTest extends TestHistoryEntry {
  questions: Array<{
    id: string;
    type: string;
    text: string;
    points: number;
    options: unknown;
    correctAnswer: unknown;
  }>;
  answers: SubmittedAnswer[];
}

export interface TestRepository {
  getAll(params: GetTestsParams): Promise<GetTestsResult>;
  getById(id: string): Promise<Test | null>;

  createSession(
    testId: string,
    userId: string,
    expiresAt: Date
  ): Promise<TestSession>;

  getQuestionsByTestId(testId: string): Promise<Question[]>;
  getSessionById(sessionId: string): Promise<SessionWithRelations | null>;

  getActiveSession(
    testId: string,
    userId: string,
    now: Date
  ): Promise<(TestSession & { answers: AnswerInput[] }) | null>;

  withWritableSession<T>(
    key: {
      testId: string;
      sessionId: string;
      userId: string;
      allowExpired?: boolean;
    },
    operation: (session: WritableSession) => Promise<T>
  ): Promise<T>;

  getCompletedSession(
    testId: string,
    sessionId: string,
    userId: string
  ): Promise<Submission | null>;

  getOwnedSubmission(
    submissionId: string,
    userId: string
  ): Promise<SubmittedTest | null>;

  getSubmissionHistory(
    userId: string,
    page: number,
    limit: number
  ): Promise<{ entries: TestHistoryEntry[]; total: number }>;
}
