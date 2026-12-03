import { TestSessionError } from '../../domain/entities/TestSessionError';
import type { Question } from '../../domain/entities/Question';
import type { Submission } from '../../domain/entities/Submission';
import { gradeSelection } from '../../domain/grade-selection';
import type {
  AnswerInput,
  TestRepository,
} from '../../domain/repositories/TestRepository';
import { validateAnswerQuestions } from '../dtos/answer-input';

export interface ProgrammingGrader {
  grade(question: Question, answer: AnswerInput): Promise<boolean>;
}

export class SubmitTestUseCase {
  constructor(
    private testRepo: TestRepository,
    private programming?: ProgrammingGrader
  ) {}

  private result(submission: Submission) {
    const breakdown = submission.breakdown[0] ?? {};
    const count = (value: unknown) =>
      typeof value === 'number' && Number.isInteger(value) && value >= 0
        ? value
        : 0;
    const ratio =
      submission.maxScore > 0 ? submission.score / submission.maxScore : 0;
    return {
      submissionId: submission.id,
      score: submission.score,
      maxScore: submission.maxScore,
      percentage: ratio * 100,
      passed: ratio >= 0.7,
      breakdown: {
        correct: count(breakdown.correct),
        incorrect: count(breakdown.incorrect),
        total: count(breakdown.total),
      },
      submittedAt: submission.submittedAt,
    };
  }

  private snapshotKey(questions: Question[], answers: AnswerInput[]): string {
    return JSON.stringify({
      questions: [...questions].sort((a, b) => a.id.localeCompare(b.id)),
      answers: [...answers].sort((a, b) =>
        a.questionId.localeCompare(b.questionId)
      ),
    });
  }

  private async grade(questions: Question[], answers: AnswerInput[]) {
    const byQuestion = new Map(
      answers.map(answer => [answer.questionId, answer])
    );
    const graded: Array<AnswerInput & { isCorrect: boolean; points: number }> =
      [];
    const details: Array<{
      questionId: string;
      correct: boolean;
      points: number;
      maxPoints: number;
    }> = [];
    let score = 0;
    let maxScore = 0;
    let correct = 0;
    // Validate all selections before any remote grading or answer write.
    const selections = new Map(
      questions
        .filter(q => q.type === 'MCQ')
        .map(q => {
          const answer = byQuestion.get(q.id);
          return [
            q.id,
            gradeSelection(q, answer?.selectedOptions ?? []),
          ] as const;
        })
    );
    for (const question of questions) {
      const answer = byQuestion.get(question.id);
      let isCorrect = false;
      if (answer && question.type === 'MCQ')
        isCorrect = selections.get(question.id)!.isCorrect;
      if (answer && question.type === 'PROGRAMMING' && answer.code?.trim()) {
        if (!this.programming)
          throw new TestSessionError(
            'UNAVAILABLE',
            'The programming grader is unavailable; your answers are retained'
          );
        isCorrect = await this.programming.grade(question, answer);
      }
      const points = isCorrect ? question.points : 0;
      score += points;
      maxScore += question.points;
      if (isCorrect) correct++;
      details.push({
        questionId: question.id,
        correct: isCorrect,
        points,
        maxPoints: question.points,
      });
      if (answer)
        graded.push({
          ...answer,
          selectedOptions: selections.get(question.id)?.selectedOptions ?? [],
          isCorrect,
          points,
        });
    }
    return { graded, score, maxScore, correct, details };
  }

  async execute(
    testId: string,
    sessionId: string,
    answers: AnswerInput[],
    userId: string
  ) {
    const key = { testId, sessionId, userId, allowExpired: true };
    try {
      // Capture an authorized snapshot under a short lock. No code is run here.
      const snapshot = await this.testRepo.withWritableSession(
        key,
        async session => {
          const questions = await session.getQuestions();
          if (questions.length === 0)
            throw new TestSessionError(
              'INVALID_ANSWERS',
              'Test has no questions'
            );
          const submitted = session.expired ? [] : answers;
          validateAnswerQuestions(submitted, questions);
          const saved = await session.getAnswers();
          return structuredClone({
            questions,
            answers: [...saved, ...submitted],
            key: this.snapshotKey(questions, saved),
          });
        }
      );

      // Piston may take seconds. At this point no transaction/row lock is held.
      const { graded, score, maxScore, correct, details } = await this.grade(
        snapshot.questions,
        snapshot.answers
      );

      return await this.testRepo.withWritableSession(key, async session => {
        const questions = await session.getQuestions();
        const saved = await session.getAnswers();
        if (this.snapshotKey(questions, saved) !== snapshot.key)
          throw new TestSessionError(
            'UNAVAILABLE',
            'Answers changed while grading; your saved answers are retained. Please retry'
          );
        // Deadline is checked at snapshot capture. Crossing it while Piston runs
        // does not discard an on-time submission; late snapshots use saved answers only.
        await session.saveAnswers(graded);
        const submission = await session.complete({
          score,
          maxScore,
          breakdown: [
            {
              correct,
              incorrect: questions.length - correct,
              total: questions.length,
              details,
            },
          ],
        });
        return this.result(submission);
      });
    } catch (error) {
      if (error instanceof TestSessionError && error.code === 'CLOSED') {
        const completed = await this.testRepo.getCompletedSession(
          testId,
          sessionId,
          userId
        );
        if (completed) return this.result(completed);
      }
      throw error;
    }
  }
}
