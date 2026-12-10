import { ForbiddenError, ValidationError } from '../../../share/domain/errors';
import { TestRepository } from '../../domain/repositories/TestRepository';
import { toPublicQuestionDto } from '../dtos/public-question.dto';

export class GetQuestionsUseCase {
  constructor(private testRepo: TestRepository) {}

  async execute(testId: string, sessionId: string, userId: string) {
    const session = await this.testRepo.getSessionById(sessionId);

    if (!session) {
      throw new ValidationError('Invalid session');
    }

    if (String(session.userId) !== String(userId)) {
      throw new ForbiddenError('Unauthorized: Session does not belong to user');
    }

    if (!session.isActive) {
      throw new ValidationError('Session is not active');
    }

    const now = new Date();
    if (now > session.expiresAt) {
      throw new ForbiddenError('Session has expired');
    }

    if (session.testId !== testId) {
      throw new ValidationError('Session does not match test');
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
