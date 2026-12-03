import { Question } from '../../domain/entities/Question';
import { TestSessionError } from '../../domain/entities/TestSessionError';
import { AnswerInput } from '../../domain/repositories/TestRepository';

export function validateAnswerQuestions(
  answers: AnswerInput[],
  questions: Question[]
): void {
  const allowed = new Set(questions.map(question => question.id));
  const seen = new Set<string>();
  for (const { questionId } of answers) {
    if (!allowed.has(questionId) || seen.has(questionId)) {
      throw new TestSessionError(
        'INVALID_ANSWERS',
        'Answers must reference distinct questions from this test'
      );
    }
    seen.add(questionId);
  }
}
