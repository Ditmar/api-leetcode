import { config } from '@config';
import {
  SaveAnswerInput,
  TestRepository,
} from '../../domain/repositories/TestRepository';
import { SubmissionBreakdownDetail } from '../../domain/entities/Submission';
import {
  TestConflictError,
  TestForbiddenError,
  TestNotFoundError,
  TestValidationError,
} from '../../domain/errors/TestErrors';

export interface AnswerInput {
  questionId: string;
  selectedOption?: string;
  code?: string;
  language?: string;
}

export class SubmitTestUseCase {
  constructor(
    private testRepo: TestRepository,
    private readonly passMark: number = config.tests.passMark
  ) {}

  async execute(
    testId: string,
    sessionId: string,
    answers: AnswerInput[],
    userId: string
  ) {
    const session = await this.testRepo.getSessionById(sessionId);

    if (!session) {
      throw new TestNotFoundError('Session not found');
    }

    if (String(session.userId) !== String(userId)) {
      throw new TestForbiddenError(
        'Unauthorized: Session does not belong to this user'
      );
    }

    if (session.testId !== testId) {
      throw new TestValidationError('Session does not belong to this test');
    }

    const existingSubmission =
      await this.testRepo.getSubmissionBySessionId(sessionId);

    if (existingSubmission) {
      throw new TestConflictError('Submission already exists for this session');
    }

    if (!session.isActive) {
      throw new TestValidationError('Session is not active');
    }

    if (new Date() > session.expiresAt) {
      throw new TestForbiddenError('Session has expired');
    }

    const questions = await this.testRepo.getQuestionsByTestId(testId);

    if (questions.length === 0) {
      throw new TestValidationError('Test has no questions');
    }

    const validQuestionIds = new Set(questions.map(q => q.id));
    const answersByQuestionId = new Map<string, AnswerInput>();

    for (const answer of answers) {
      if (answersByQuestionId.has(answer.questionId)) {
        throw new TestValidationError(
          `Duplicate questionId in answers: ${answer.questionId}`
        );
      }

      if (!validQuestionIds.has(answer.questionId)) {
        throw new TestValidationError(
          `Unknown questionId for this test: ${answer.questionId}`
        );
      }

      answersByQuestionId.set(answer.questionId, answer);
    }

    let totalScore = 0;
    let maxScore = 0;
    let correct = 0;
    let incorrect = 0;

    const breakdownDetails: SubmissionBreakdownDetail[] = [];
    const answersToSave: SaveAnswerInput[] = [];

    for (const question of questions) {
      maxScore += question.points;

      const answer = answersByQuestionId.get(question.id);

      if (!answer) {
        breakdownDetails.push({
          questionId: question.id,
          correct: false,
          points: 0,
          maxPoints: question.points,
        });
        incorrect++;
        continue;
      }

      let isCorrect = false;

      if (question.type === 'MCQ' && question.correctAnswer) {
        const correctAnswers = question.correctAnswer as string[];
        isCorrect = correctAnswers.includes(answer.selectedOption || '');
      } else if (question.type === 'PROGRAMMING') {
        isCorrect = false;
      }

      const pointsEarned = isCorrect ? question.points : 0;
      totalScore += pointsEarned;

      if (isCorrect) {
        correct++;
      } else {
        incorrect++;
      }

      breakdownDetails.push({
        questionId: question.id,
        correct: isCorrect,
        points: pointsEarned,
        maxPoints: question.points,
      });

      answersToSave.push({
        sessionId,
        questionId: question.id,
        selectedOption: answer.selectedOption,
        code: answer.code,
        language: answer.language,
        isCorrect,
        points: pointsEarned,
      });
    }

    const submission = await this.testRepo.submitTestAttempt({
      answers: answersToSave,
      submission: {
        testId,
        sessionId,
        userId,
        score: totalScore,
        maxScore,
        breakdown: {
          correct,
          incorrect,
          total: questions.length,
          details: breakdownDetails,
        },
      },
    });

    const ratio = maxScore > 0 ? totalScore / maxScore : 0;
    const percentage = ratio * 100;
    const passed = maxScore > 0 && ratio >= this.passMark;

    return {
      submissionId: submission.id,
      score: totalScore,
      maxScore,
      percentage,
      passed,
      breakdown: {
        correct,
        incorrect,
        total: questions.length,
      },
      submittedAt: submission.submittedAt,
    };
  }
}
