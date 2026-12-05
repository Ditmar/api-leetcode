import { toPublicOptions } from '../dtos/public-question.dto';
import { TestRepository } from '../../domain/repositories/TestRepository';
import { normalizeOptionId } from '../../domain/grade-selection';

export class GetTestResultUseCase {
  constructor(private testRepo: TestRepository) {}

  async execute(submissionId: string, userId: string) {
    const submission = await this.testRepo.getOwnedSubmission(
      submissionId,
      userId
    );
    if (!submission) return null;

    const answers = new Map(
      submission.answers.map(answer => [answer.questionId, answer])
    );

    return {
      submissionId: submission.id,
      test: submission.test,
      score: submission.score,
      maxScore: submission.maxScore,
      submittedAt: submission.submittedAt,
      questions: submission.questions.map(question => {
        const answer = answers.get(question.id);
        return {
          id: question.id,
          type: question.type,
          text: question.text,
          points: question.points,
          answer: answer
            ? {
                selectedOptions: answer.selectedOptions,
                code: answer.code,
                language: answer.language,
                isCorrect: answer.isCorrect,
                points: answer.points,
              }
            : null,
          ...(question.type === 'MCQ' && {
            options: toPublicOptions(question.options),
            correctAnswer: Array.isArray(question.correctAnswer)
              ? question.correctAnswer
                  .filter(
                    (option): option is string => typeof option === 'string'
                  )
                  .map(normalizeOptionId)
              : [],
          }),
        };
      }),
    };
  }
}
