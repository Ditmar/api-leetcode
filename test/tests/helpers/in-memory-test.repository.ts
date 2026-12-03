
import type { Test } from '../../../src/tests/domain/entities/Test';
import type { TestSession } from '../../../src/tests/domain/entities/TestSession';
import type { Question } from '../../../src/tests/domain/entities/Question';
import type { Submission } from '../../../src/tests/domain/entities/Submission';

import type {
  TestRepository,
  GetTestsParams,
  GetTestsResult,
  Answer,
  SessionWithRelations,
} from '../../../src/tests/domain/repositories/TestRepository';

export class InMemoryTestRepository implements TestRepository {
  public tests: Test[] = [];
  public questions: Question[] = [];
  public sessions: TestSession[] = [];
  public submissions: Submission[] = [];
  public answers: Answer[] = [];

  async getAll(
    params: GetTestsParams
  ): Promise<GetTestsResult> {
    const total = this.tests.length;
    const start = (params.page - 1) * params.limit;

    return {
      data: this.tests.slice(start, start + params.limit),
      total,
      page: params.page,
      limit: params.limit,
      totalPages: Math.ceil(total / params.limit),
    };
  }

  async getById(id: string): Promise<Test | null> {
    return this.tests.find(test => test.id === id) ?? null;
  }

  async createSession(
    testId: string,
    userId: string,
    expiresAt: Date
  ): Promise<TestSession> {
    const session: TestSession = {
      id: `session-${this.sessions.length + 1}`,
      testId,
      userId,
      startedAt: new Date(),
      expiresAt,
      isActive: true,
    };

    this.sessions.push(session);

    return session;
  }

  async getQuestionsByTestId(
    testId: string
  ): Promise<Question[]> {
    return this.questions.filter(
      question => question.testId === testId
    );
  }

  async getSessionById(
    sessionId: string
  ): Promise<SessionWithRelations | null> {
    return (
      this.sessions.find(session => session.id === sessionId) ??
      null
    );
  }

  async createSubmission(
    data: Omit<Submission, 'id' | 'submittedAt'>
  ): Promise<Submission> {
    const existing = this.submissions.find(
      submission => submission.sessionId === data.sessionId
    );

    if (existing) {
      throw new Error('Submission already exists');
    }

    const submission: Submission = {
      ...data,
      id: `submission-${this.submissions.length + 1}`,
      submittedAt: new Date(),
    };

    this.submissions.push(submission);

    return submission;
  }

  async saveAnswer(
    data: Parameters<TestRepository['saveAnswer']>[0]
  ): Promise<Answer> {
    const existing = this.answers.find(
      answer =>
        answer.sessionId === data.sessionId &&
        answer.questionId === data.questionId
    );

    if (existing) {
      throw new Error('Answer already exists');
    }

    const answer: Answer = {
      ...data,
      id: `answer-${this.answers.length + 1}`,
      answeredAt: new Date(),
    };

    this.answers.push(answer);

    return answer;
  }

  async getAnswersBySessionId(
    sessionId: string
  ): Promise<Answer[]> {
    return this.answers.filter(
      answer => answer.sessionId === sessionId
    );
  }
}
