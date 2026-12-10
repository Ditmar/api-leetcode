import { TestSessionError } from '../../domain/entities/TestSessionError';
import { TestRepository } from '../../domain/repositories/TestRepository';

export class GetTestSessionUseCase {
  constructor(private testRepo: TestRepository) {}

  async execute(testId: string, userId: string) {
    const session = await this.testRepo.getActiveSession(
      testId,
      userId,
      new Date()
    );
    const remainingMs = session ? session.expiresAt.getTime() - Date.now() : 0;
    if (!session || remainingMs <= 0) {
      throw new TestSessionError('NOT_FOUND', 'No active session found');
    }

    return {
      sessionId: session.id,
      startedAt: session.startedAt,
      expiresAt: session.expiresAt,
      remainingTime: Math.floor(remainingMs / 1000),
      answers: session.answers,
    };
  }
}
