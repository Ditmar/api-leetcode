import {
  AnswerInput,
  TestRepository,
} from '../../domain/repositories/TestRepository';
import { gradeSelection } from '../../domain/grade-selection';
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
        const questions = await session.getQuestions();
        validateAnswerQuestions(answers, questions);
        const normalized = answers.map(answer => {
          const question = questions.find(q => q.id === answer.questionId);
          return question?.type === 'MCQ'
            ? {
                ...answer,
                selectedOptions: gradeSelection(
                  question,
                  answer.selectedOptions
                ).selectedOptions,
              }
            : answer;
        });
        await session.saveAnswers(normalized);
        return { sessionId, saved: answers.length };
      }
    );
  }
}
