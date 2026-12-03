import type { Test } from '../../../src/tests/domain/entities/Test';
import type { TestSession } from '../../../src/tests/domain/entities/TestSession';
import type { Question } from '../../../src/tests/domain/entities/Question';
import type { Submission } from '../../../src/tests/domain/entities/Submission';
import { TestSessionError } from '../../../src/tests/domain/entities/TestSessionError';

import type {
  TestRepository,
  GetTestsParams,
  GetTestsResult,
  AnswerInput,
  SessionWithRelations,
  WritableSession,
  SubmittedTest,
  TestHistoryEntry,
} from '../../../src/tests/domain/repositories/TestRepository';

type StoredAnswer = AnswerInput & {
  id: string;
  sessionId: string;
  answeredAt: Date;
  isCorrect?: boolean;
  points?: number;
};

export class InMemoryTestRepository implements TestRepository {
  public tests: Test[] = [];
  public questions: Question[] = [];
  public sessions: TestSession[] = [];
  public submissions: Submission[] = [];
  public answers: StoredAnswer[] = [];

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
    return this.questions
      .filter(question => question.testId === testId)
      .sort((a, b) => a.order - b.order);
  }

  async getSessionById(
    sessionId: string
  ): Promise<SessionWithRelations | null> {
    const session = this.sessions.find(
      item => item.id === sessionId
    );

    if (!session) return null;

    return {
      ...session,
      isActive:
        session.isActive &&
        !this.submissions.some(
          item => item.sessionId === sessionId
        ),
      test: this.tests.find(
        test => test.id === session.testId
      ),
    };
  }

  async getActiveSession(
    testId: string,
    userId: string,
    now: Date
  ): Promise<(TestSession & { answers: AnswerInput[] }) | null> {
    const session = this.sessions
      .filter(
        item =>
          item.testId === testId &&
          item.userId === userId &&
          item.isActive &&
          item.expiresAt.getTime() > now.getTime() &&
          !this.submissions.some(
            submission => submission.sessionId === item.id
          )
      )
      .sort(
        (a, b) =>
          b.startedAt.getTime() - a.startedAt.getTime() ||
          b.id.localeCompare(a.id)
      )[0];

    if (!session) return null;

    return {
      ...session,
      answers: this.getSessionAnswers(session.id, testId),
    };
  }

  private getSessionAnswers(
    sessionId: string,
    testId: string
  ): AnswerInput[] {
    const questionIds = new Set(
      this.questions
        .filter(question => question.testId === testId)
        .map(question => question.id)
    );

    return this.answers
      .filter(
        answer =>
          answer.sessionId === sessionId &&
          questionIds.has(answer.questionId)
      )
      .map(answer => ({
        questionId: answer.questionId,
        selectedOptions: [...answer.selectedOptions],
        code: answer.code,
        language: answer.language,
      }));
  }

  async withWritableSession<T>(
    key: {
      testId: string;
      sessionId: string;
      userId: string;
    },
    operation: (session: WritableSession) => Promise<T>
  ): Promise<T> {
    const { testId, sessionId, userId } = key;

    const session = this.sessions.find(
      item =>
        item.id === sessionId &&
        item.testId === testId &&
        item.userId === userId
    );

    if (!session) {
      throw new TestSessionError(
        'NOT_FOUND',
        'Session not found'
      );
    }

    const alreadySubmitted = this.submissions.some(
      submission => submission.sessionId === sessionId
    );

    if (alreadySubmitted || !session.isActive) {
      throw new TestSessionError(
        'CLOSED',
        'Session is already closed'
      );
    }

    const assertNotExpired = () => {
      if (session.expiresAt.getTime() <= Date.now()) {
        throw new TestSessionError(
          'EXPIRED',
          'Session has expired'
        );
      }
    };

    assertNotExpired();

    const previousAnswers = [...this.answers];
    const previousSubmissions = [...this.submissions];
    const previousSessions = this.sessions.map(
      item => ({ ...item })
    );

    try {
      return await operation({
        getQuestions: () =>
          this.getQuestionsByTestId(testId),

        getAnswers: async () =>
          this.getSessionAnswers(sessionId, testId),

        saveAnswers: async answers => {
          assertNotExpired();

          for (const answer of answers) {
            const index = this.answers.findIndex(
              item =>
                item.sessionId === sessionId &&
                item.questionId === answer.questionId
            );

            const stored: StoredAnswer = {
              ...answer,
              selectedOptions: [...answer.selectedOptions],
              id:
                this.answers[index]?.id ??
                `answer-${this.answers.length + 1}`,
              sessionId,
              answeredAt: new Date(),
            };

            if (index >= 0) {
              this.answers[index] = stored;
            } else {
              this.answers.push(stored);
            }
          }
        },

        complete: async data => {
          const submission: Submission = {
            ...data,
            id: `submission-${this.submissions.length + 1}`,
            testId,
            sessionId,
            userId,
            submittedAt: new Date(),
          };

          this.submissions.push(submission);
          session.isActive = false;

          return submission;
        },
      });
    } catch (error) {
      this.answers = previousAnswers;
      this.submissions = previousSubmissions;
      this.sessions = previousSessions;

      throw error;
    }
  }

  async getOwnedSubmission(
    submissionId: string,
    userId: string
  ): Promise<SubmittedTest | null> {
    const submission = this.submissions.find(
      item =>
        item.id === submissionId &&
        item.userId === userId
    );

    if (!submission) return null;

    const session = this.sessions.find(
      item =>
        item.id === submission.sessionId &&
        item.userId === userId
    );

    const test = this.tests.find(
      item => item.id === submission.testId
    );

    if (!session || !test) return null;

    const questions = await this.getQuestionsByTestId(
      test.id
    );

    return {
      id: submission.id,
      test: {
        id: test.id,
        name: test.name,
      },
      score: submission.score,
      maxScore: submission.maxScore,
      submittedAt: submission.submittedAt,
      questions: questions.map(question => ({
        id: question.id,
        type: question.type,
        text: question.text,
        points: question.points,
        options: question.options,
        correctAnswer: question.correctAnswer,
      })),
      answers: this.answers
        .filter(
          answer =>
            answer.sessionId === submission.sessionId
        )
        .map(answer => ({
          questionId: answer.questionId,
          selectedOptions: [...answer.selectedOptions],
          code: answer.code ?? null,
          language: answer.language ?? null,
          isCorrect: answer.isCorrect ?? null,
          points: answer.points ?? null,
        })),
    };
  }

  async getSubmissionHistory(
    userId: string,
    page: number,
    limit: number
  ): Promise<{
    entries: TestHistoryEntry[];
    total: number;
  }> {
    const entries: TestHistoryEntry[] = [];

    for (const submission of this.submissions) {
      if (submission.userId !== userId) continue;

      const session = this.sessions.find(
        item =>
          item.id === submission.sessionId &&
          item.userId === userId
      );

      const test = this.tests.find(
        item => item.id === submission.testId
      );

      if (!session || !test) continue;

      entries.push({
        id: submission.id,
        test: {
          id: test.id,
          name: test.name,
        },
        score: submission.score,
        maxScore: submission.maxScore,
        submittedAt: submission.submittedAt,
      });
    }

    entries.sort(
      (a, b) =>
        b.submittedAt.getTime() -
          a.submittedAt.getTime() ||
        b.id.localeCompare(a.id)
    );

    const start = (page - 1) * limit;

    return {
      entries: entries.slice(start, start + limit),
      total: entries.length,
    };
  }
}
