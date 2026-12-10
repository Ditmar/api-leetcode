import { TestRepository } from '../../domain/repositories/TestRepository';
import {
  TestNotFoundError,
  TestValidationError,
} from '../../domain/errors/TestErrors';

/**
 * Starts a test session for a user.
 * Policy (API-014): if the user already has an active, non-expired session for
 * the same test, that session is reused with its updated remaining time instead
 * of creating a duplicate session. Tests without questions cannot be started.
 */
export class StartTestUseCase {
  constructor(private testRepo: TestRepository) {}

  async execute(testId: string, userId: string) {
    const test = await this.testRepo.getById(testId);

    if (!test) {
      throw new TestNotFoundError('Test not found');
    }

    if (!test.isActive) {
      throw new TestValidationError('Test is not active');
    }

    const questions = test.questions || [];

    if (questions.length === 0) {
      throw new TestValidationError('Test has no questions');
    }

    const now = new Date();
    const activeSession = await this.testRepo.findActiveSession(
      testId,
      userId,
      now
    );

    if (activeSession) {
      const remainingTime = Math.max(
        0,
        Math.floor((activeSession.expiresAt.getTime() - now.getTime()) / 1000)
      );

      return {
        sessionId: activeSession.id,
        testId: test.id,
        testName: test.name,
        duration: test.duration,
        startedAt: activeSession.startedAt,
        expiresAt: activeSession.expiresAt,
        remainingTime,
        totalQuestions: questions.length,
      };
    }

    const expiresAt = new Date(now.getTime() + test.duration * 60000);

    const session = await this.testRepo.createSession(
      testId,
      userId,
      expiresAt
    );

    return {
      sessionId: session.id,
      testId: test.id,
      testName: test.name,
      duration: test.duration,
      startedAt: session.startedAt,
      expiresAt: session.expiresAt,
      remainingTime: test.duration * 60,
      totalQuestions: questions.length,
    };
  }
}
