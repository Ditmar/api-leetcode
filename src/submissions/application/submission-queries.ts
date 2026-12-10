import { parsePagination } from '../../share/infrastructure/middleware/pagination.schema';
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
const filtersSchema = z
  .object({
    page: z.unknown().optional(),
    pageSize: z.unknown().optional(),
    limit: z.unknown().optional(),
    problemId: z.string().uuid().optional(),
    language: z.enum(['javascript', 'python', 'java', 'cpp']).optional(),
    status: z.enum(submissionStatuses).optional(),
  })
  .strict();

export function parseSubmissionFilters(query: unknown): SubmissionFilters {
  const result = filtersSchema.safeParse(query);
  const pagination = result.success
    ? parsePagination(result.data, 20)
    : undefined;
  if (!result.success || !pagination?.success || pagination.data.page > 100000)
    throw new SubmissionRequestError(
      400,
      'VALIDATION_ERROR',
      'Invalid submission filters'
    );
  const { problemId, language, status } = result.data;
  return {
    page: pagination.data.page,
    limit: pagination.data.pageSize,
    problemId,
    language,
    status,
  };
}

export function isSubmissionId(id: unknown): id is string {
  return z.string().uuid().safeParse(id).success;
}
