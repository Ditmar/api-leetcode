import { randomUUID } from 'node:crypto';
import type {
  Answer,
  GetTestsParams,
  GetTestsResult,
  SaveAnswerInput,
  SessionWithRelations,
  SubmitTestAttemptData,
  TestRepository,
} from '../../../src/tests/domain/repositories/TestRepository';
import type { Test } from '../../../src/tests/domain/entities/Test';
import type { TestSession } from '../../../src/tests/domain/entities/TestSession';
import type { Question } from '../../../src/tests/domain/entities/Question';
import type { Submission } from '../../../src/tests/domain/entities/Submission';
import {
  TestConflictError,
  TestValidationError,
} from '../../../src/tests/domain/errors/TestErrors';

export interface FailureHooks {
  failOnAnswerIndex?: number;
  failOnSubmission?: boolean;
}

export class InMemoryTestRepository implements TestRepository {
  public tests = new Map<string, Test>();
  public questionsByTestId = new Map<string, Question[]>();
  public sessions = new Map<string, TestSession>();
  public answers: Answer[] = [];
  public submissions = new Map<string, Submission>();
  public failureHooks: FailureHooks = {};

  seedTest(test: Test, questions: Question[] = []): void {
    this.tests.set(test.id, {
      ...test,
      questions: questions.map(q => ({
        id: q.id,
        type: q.type,
        difficulty: q.difficulty,
        points: q.points,
      })),
    });
    this.questionsByTestId.set(test.id, questions);
  }

  seedSession(session: TestSession): void {
    this.sessions.set(session.id, { ...session });
  }

  async getAll(params: GetTestsParams): Promise<GetTestsResult> {
    const data = Array.from(this.tests.values()).filter(t => t.isActive);
    return {
      data,
      total: data.length,
      page: params.page,
      limit: params.limit,
      totalPages: Math.ceil(data.length / params.limit),
    };
  }

  async getById(id: string): Promise<Test | null> {
    return this.tests.get(id) ?? null;
  }

  async createSession(
    testId: string,
    userId: string,
    expiresAt: Date
  ): Promise<TestSession> {
    const session: TestSession = {
      id: randomUUID(),
      testId,
      userId,
      startedAt: new Date(),
      expiresAt,
      isActive: true,
    };
    this.sessions.set(session.id, session);
    return { ...session };
  }

  async findActiveSession(
    testId: string,
    userId: string,
    now: Date = new Date()
  ): Promise<TestSession | null> {
    const matching = Array.from(this.sessions.values())
      .filter(
        s =>
          s.testId === testId &&
          s.userId === userId &&
          s.isActive &&
          s.expiresAt.getTime() > now.getTime()
      )
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());

    return matching[0] ? { ...matching[0] } : null;
  }

  async getQuestionsByTestId(testId: string): Promise<Question[]> {
    return [...(this.questionsByTestId.get(testId) ?? [])];
  }

  async getSessionById(
    sessionId: string
  ): Promise<SessionWithRelations | null> {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    return { ...session, test: this.tests.get(session.testId) };
  }

  async getSubmissionBySessionId(
    sessionId: string
  ): Promise<Submission | null> {
    return this.submissions.get(sessionId) ?? null;
  }

  async createSubmission(
    data: Omit<Submission, 'id' | 'submittedAt'>
  ): Promise<Submission> {
    if (this.submissions.has(data.sessionId)) {
      throw new TestConflictError('Submission already exists for this session');
    }

    const submission: Submission = {
      ...data,
      id: randomUUID(),
      submittedAt: new Date(),
    };
    this.submissions.set(data.sessionId, submission);
    return submission;
  }

  async saveAnswer(data: SaveAnswerInput): Promise<Answer> {
    const duplicate = this.answers.some(
      a => a.sessionId === data.sessionId && a.questionId === data.questionId
    );
    if (duplicate) {
      throw new Error('Unique constraint failed on (sessionId, questionId)');
    }

    const answer: Answer = {
      id: randomUUID(),
      sessionId: data.sessionId,
      questionId: data.questionId,
      selectedOption: data.selectedOption,
      code: data.code,
      language: data.language,
      isCorrect: data.isCorrect,
      points: data.points,
      answeredAt: new Date(),
    };
    this.answers.push(answer);
    return answer;
  }

  async submitTestAttempt(data: SubmitTestAttemptData): Promise<Submission> {
    const answersSnapshot = [...this.answers];
    const submissionsSnapshot = new Map(this.submissions);
    const sessionsSnapshot = new Map(
      Array.from(this.sessions.entries()).map(([k, v]) => [k, { ...v }])
    );

    try {
      if (this.submissions.has(data.submission.sessionId)) {
        throw new TestConflictError(
          'Submission already exists for this session'
        );
      }

      const session = this.sessions.get(data.submission.sessionId);
      if (!session || !session.isActive) {
        throw new TestValidationError('Session is not active');
      }
      session.isActive = false;

      for (let i = 0; i < data.answers.length; i++) {
        if (this.failureHooks.failOnAnswerIndex === i) {
          throw new Error('Simulated DB failure while saving answer');
        }
        const answer = data.answers[i]!;
        await this.saveAnswer(answer);
      }

      if (this.failureHooks.failOnSubmission) {
        throw new Error('Simulated DB failure while creating submission');
      }

      return await this.createSubmission(data.submission);
    } catch (error) {
      this.answers = answersSnapshot;
      this.submissions = submissionsSnapshot;
      this.sessions = sessionsSnapshot;
      throw error;
    }
  }

  async getAnswersBySessionId(sessionId: string): Promise<Answer[]> {
    return this.answers.filter(a => a.sessionId === sessionId);
  }
}
