import { ConflictError } from '../../../share/domain/errors';
import { gradeSelection } from '../../domain/grade-selection';
import { TestSessionError } from '../../domain/entities/TestSessionError';
import {
  AnswerInput,
  TestRepository,
} from '../../domain/repositories/TestRepository';
import { validateAnswerQuestions } from '../dtos/answer-input';

export class SubmitTestUseCase {
  constructor(private testRepo: TestRepository) {}

  async execute(
    testId: string,
    sessionId: string,
    answers: AnswerInput[],
    userId: string
  ) {
    return this.testRepo.withWritableSession(
      { testId, sessionId, userId },
      async session => {
        const questions = await session.getQuestions();
        validateAnswerQuestions(answers, questions);

        const saved = await session.getAnswers();
        const byQuestion = new Map(
          [...saved, ...answers].map(answer => [answer.questionId, answer])
        );
        if (questions.length === 0) {
          throw new ConflictError('Test has no questions');
        }
        if (byQuestion.size === 0) {
          throw new TestSessionError(
            'INVALID_ANSWERS',
            'At least one answer is required'
          );
        }

        let score = 0;
        let maxScore = 0;
        let correct = 0;
        const gradedAnswers = [];
        const details = [];

        for (const question of questions) {
          const answer = byQuestion.get(question.id);
          const { selectedOptions, isCorrect } =
            answer && question.type === 'MCQ'
              ? gradeSelection(question, answer.selectedOptions)
              : {
                  selectedOptions: answer?.selectedOptions ?? [],
                  isCorrect: false,
                };
          const points = isCorrect ? question.points : 0;
          maxScore += question.points;
          score += points;
          if (isCorrect) correct++;

          details.push({
            questionId: question.id,
            correct: isCorrect,
            points,
            maxPoints: question.points,
          });
          if (answer) {
            gradedAnswers.push({
              ...answer,
              selectedOptions,
              isCorrect,
              points,
            });
          }
        }

        const breakdown = {
          correct,
          incorrect: questions.length - correct,
          total: questions.length,
        };
        await session.saveAnswers(gradedAnswers);
        const submission = await session.complete({
          score,
          maxScore,
          breakdown: [{ ...breakdown, details }],
        });
        const ratio = maxScore > 0 ? score / maxScore : 0;
        return {
          submissionId: submission.id,
          score,
          maxScore,
          percentage: ratio * 100,
          passed: ratio >= 0.7,
          breakdown,
          submittedAt: submission.submittedAt,
        };
      }
    );
  }
}
