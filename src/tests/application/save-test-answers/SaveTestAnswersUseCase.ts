import {
  AnswerInput,
  TestRepository,
} from '../../domain/repositories/TestRepository';
import { validateAnswerQuestions } from '../dtos/answer-input';

export class SaveTestAnswersUseCase {
  constructor(private testRepo: TestRepository) {}

  async execute(
    testId: string,
    sessionId: string,
    userId: string,
    answers: AnswerInput[]
  ) {
    return this.testRepo.withWritableSession(
      { testId, sessionId, userId },
      async session => {
        validateAnswerQuestions(answers, await session.getQuestions());
        await session.saveAnswers(answers);
        return { sessionId, saved: answers.length };
      }
    );
  }
}
