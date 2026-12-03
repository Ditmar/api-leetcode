import { NotFoundError, ValidationError } from '../../../share/domain/errors';
import { TestRepository } from '../../domain/repositories/TestRepository';

export class StartTestUseCase {
  constructor(private testRepo: TestRepository) {}

  async execute(testId: string, userId: string) {
    const test = await this.testRepo.getById(testId);

    if (!test) {
      throw new NotFoundError('Test not found');
    }

    if (!test.isActive) {
      throw new ValidationError('Test is not active');
    }

    const expiresAt = new Date(Date.now() + test.duration * 60000);

    const session = await this.testRepo.createSession(
      testId,
      userId,
      expiresAt
    );

    const questions = test.questions || [];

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
