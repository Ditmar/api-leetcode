export interface SubmissionBreakdownDetail {
  questionId: string;
  correct: boolean;
  points: number;
  maxPoints: number;
}

export interface SubmissionBreakdown {
  correct: number;
  incorrect: number;
  total: number;
  details: SubmissionBreakdownDetail[];
}

export interface Submission {
  id: string;
  testId: string;
  sessionId: string;
  userId: string;
  score: number;
  maxScore: number;
  breakdown: SubmissionBreakdown;
  submittedAt: Date;
}
