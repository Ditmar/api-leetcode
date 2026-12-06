import { z } from 'zod';
import { SubmissionRequestError } from './queue-submission';

export const submissionStatuses = [
  'pending',
  'running',
  'accepted',
  'wrong_answer',
  'runtime_error',
  'compile_error',
  'time_limit_exceeded',
  'system_error',
] as const;
export type CodeSubmissionStatus = (typeof submissionStatuses)[number];
export interface SubmissionFilters {
  page: number;
  limit: number;
  problemId?: string;
  language?: string;
  status?: CodeSubmissionStatus;
}
export interface SubmissionView {
  id: string;
  problemId: string;
  language: string;
  code: string;
  status: CodeSubmissionStatus;
  submittedAt: string;
  runtime?: number;
  memory?: number;
  totalTests: number;
  passedTests: number;
  testResults: Array<{
    passed: boolean;
    input?: string;
    expectedOutput?: string;
    actualOutput?: string;
    runtime?: number;
    stdout?: string;
  }>;
}
export interface SubmissionReadStore {
  getOwned(id: string, userId: string): Promise<SubmissionView | null>;
  listOwned(
    userId: string,
    filters: SubmissionFilters
  ): Promise<{ items: SubmissionView[]; total: number }>;
}
const positive = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number);
const filtersSchema = z
  .object({
    page: positive.pipe(z.number().max(100000)).default(1),
    limit: positive.pipe(z.number().max(100)).default(20),
    problemId: z.string().uuid().optional(),
    language: z.enum(['javascript', 'python', 'java', 'cpp']).optional(),
    status: z.enum(submissionStatuses).optional(),
  })
  .strict();

export function parseSubmissionFilters(query: unknown): SubmissionFilters {
  const result = filtersSchema.safeParse(query);
  if (!result.success)
    throw new SubmissionRequestError(
      400,
      'VALIDATION_ERROR',
      'Invalid submission filters'
    );
  return result.data;
}

export function isSubmissionId(id: unknown): id is string {
  return z.string().uuid().safeParse(id).success;
}
