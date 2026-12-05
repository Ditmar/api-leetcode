import { TestSessionError } from '../../domain/entities/TestSessionError';
import { TestRepository } from '../../domain/repositories/TestRepository';

export class GetTestSessionUseCase {
  constructor(private testRepo: TestRepository) {}

  async execute(testId: string, userId: string, expectedSessionId?: string) {
    const session = expectedSessionId
      ? await this.testRepo.getSessionById(expectedSessionId)
      : await this.testRepo.getActiveSession(testId, userId, new Date());
    const remainingMs = session ? session.expiresAt.getTime() - Date.now() : 0;
    if (!session || session.userId !== userId || session.testId !== testId) {
      throw new TestSessionError('NOT_FOUND', 'No active session found');
    }
    const completed =
      expectedSessionId && !session.isActive
        ? await this.testRepo.getCompletedSession(testId, session.id, userId)
        : null;
    if (!session.isActive && !completed)
      throw new TestSessionError('CLOSED', 'Session is already closed');

    return {
      sessionId: session.id,
      startedAt: session.startedAt,
      expiresAt: session.expiresAt,
      remainingTime: Math.max(0, Math.floor(remainingMs / 1000)),
      answers: session.answers ?? [],
      ...(completed ? { completedSubmissionId: completed.id } : {}),
    };
  }
}
