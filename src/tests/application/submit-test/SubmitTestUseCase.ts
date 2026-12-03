import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../share/domain/errors';
import { gradeSelection } from '../../domain/grade-selection';
import type { TestRepository } from '../../domain/repositories/TestRepository';

export interface AnswerInput {
  questionId: string;
  selectedOptions: string[];
  code?: string;
  language?: string;
}

export class SubmitTestUseCase {
  constructor(private testRepo: TestRepository) {}

  async execute(
    testId: string,
    sessionId: string,
    answers: AnswerInput[],
    userId: string
  ) {
    const session = await this.testRepo.getSessionById(sessionId);

    if (!session) {
      throw new NotFoundError('Session not found');
    }

    if (String(session.userId) !== String(userId)) {
      throw new ForbiddenError(
        'Unauthorized: Session does not belong to this user'
      );
    }

    if (new Date() > session.expiresAt) {
      throw new ForbiddenError('Session has expired');
    }

    if (!session.isActive) {
      throw new ValidationError('Session is not active');
    }

    if (session.testId !== testId) {
      throw new ValidationError('Session does not belong to this test');
    }

    const questions = await this.testRepo.getQuestionsByTestId(testId);

    if (questions.length === 0) {
      throw new ConflictError('Test has no questions');
    }

    let totalScore = 0;
    let maxScore = 0;
    let correct = 0;
    let incorrect = 0;

    const breakdown: Array<{
      questionId: string;
      correct: boolean;
      points: number;
      maxPoints: number;
    }> = [];

    const gradedAnswers = questions.map(question => {
      const answer = answers.find(a => a.questionId === question.id);
      const grade =
        answer && question.type === 'MCQ'
          ? gradeSelection(question, answer.selectedOptions)
          : {
              selectedOptions: answer?.selectedOptions ?? [],
              isCorrect: false,
            };
      return { question, answer, ...grade };
    });

    for (const {
      question,
      answer,
      selectedOptions,
      isCorrect,
    } of gradedAnswers) {
      maxScore += question.points;

      if (!answer) {
        breakdown.push({
          questionId: question.id,
          correct: false,
          points: 0,
          maxPoints: question.points,
        });
        incorrect++;
        continue;
      }

      const pointsEarned = isCorrect ? question.points : 0;
      totalScore += pointsEarned;

      if (isCorrect) {
        correct++;
      } else {
        incorrect++;
      }

      breakdown.push({
        questionId: question.id,
        correct: isCorrect,
        points: pointsEarned,
        maxPoints: question.points,
      });

      await this.testRepo.saveAnswer({
        sessionId,
        questionId: question.id,
        selectedOptions,
        code: answer.code,
        language: answer.language,
      });
    }

    const submission = await this.testRepo.createSubmission({
      testId,
      sessionId,
      userId,
      score: totalScore,
      maxScore,
      breakdown: [
        {
          correct,
          incorrect,
          total: questions.length,
          details: breakdown,
        },
      ],
    });

    return {
      submissionId: submission.id,
      score: totalScore,
      maxScore,
      percentage: (totalScore / maxScore) * 100,
      passed: totalScore / maxScore >= 0.7,
      breakdown: {
        correct,
        incorrect,
        total: questions.length,
      },
      submittedAt: submission.submittedAt,
    };
  }
}
