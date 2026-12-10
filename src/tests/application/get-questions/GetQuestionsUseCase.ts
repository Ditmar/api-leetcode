import { TestRepository } from '../../domain/repositories/TestRepository';
import { TestSessionError } from '../../domain/entities/TestSessionError';
import { toPublicQuestionDto } from '../dtos/public-question.dto';

export class GetQuestionsUseCase {
  constructor(private testRepo: TestRepository) {}

  async execute(testId: string, sessionId: string, userId: string) {
    const session = await this.testRepo.getSessionById(sessionId);

    if (!session || session.userId !== userId || session.testId !== testId) {
      throw new TestSessionError('NOT_FOUND', 'Session not found');
    }

    if (!session.isActive) {
      throw new TestSessionError('CLOSED', 'Session is already closed');
    }

    const now = new Date();
    if (now >= session.expiresAt) {
      throw new TestSessionError('EXPIRED', 'Session has expired');
    }

    const remainingTime = Math.max(
      0,
      Math.floor((session.expiresAt.getTime() - now.getTime()) / 1000)
    );

    const questions = await this.testRepo.getQuestionsByTestId(testId);

    const formattedQuestions = questions.map(toPublicQuestionDto);

    return {
      sessionId: session.id,
      testId,
      remainingTime,
      expiresAt: session.expiresAt,
      questions: formattedQuestions,
      totalQuestions: formattedQuestions.length,
    };
  }
}
