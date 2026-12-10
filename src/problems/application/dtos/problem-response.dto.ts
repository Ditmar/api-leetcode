import { Difficulty } from '../../domain/value-objects/difficulty.vo';
import type {
  Problem,
  StarterCode,
  TestCase,
  JsonValue,
} from '../../domain/entities/problem.entity';
import type { DifficultyApiValue } from '../../domain/value-objects/difficulty.vo';
import type { ProblemStatus } from '../../domain/value-objects/problem-status.vo';
import type { GetProblemsMetaDto } from './get-problems.dto';

/**
 * Response DTOs are white lists (API-016): a field is only sent if it is written here.
 * Never add `expectedOutput`, hidden test cases or judge-only settings to these types.
 */

export interface ProblemExampleDto {
  id: string;
  /** JSON list of arguments. The expected output is never sent. */
  input: JsonValue;
  explanation: string | null;
  order: number;
}

export interface StarterCodeResponseDto {
  language: string;
  code: string;
}

export interface ProblemSummaryDto {
  id: string;
  number: number;
  slug: string;
  title: string;
  difficulty: DifficultyApiValue;
  tags: string[];
  acceptanceRate: number;
  /** Per-user status: `unsolved` for anonymous users. */
  status: ProblemStatus;
}

export interface ProblemDetailDto extends ProblemSummaryDto {
  description: string;
  constraints: string[];
  functionName: string | null;
  examples: ProblemExampleDto[];
  starterCodes: StarterCodeResponseDto[];
}

/** Admin view after create/update: also says whether the problem is published. */
export interface ProblemAdminDto extends ProblemDetailDto {
  isPublished: boolean;
}

export interface PaginatedProblemsDto {
  data: ProblemSummaryDto[];
  meta: GetProblemsMetaDto;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

export const toProblemSummaryDto = (
  problem: Problem,
  status: ProblemStatus = 'unsolved'
): ProblemSummaryDto => ({
  id: problem.id,
  number: problem.number,
  slug: problem.slug,
  title: problem.title,
  difficulty: Difficulty.toApi(problem.difficulty),
  tags: [...problem.tags],
  acceptanceRate: round1(problem.acceptanceRate),
  status,
});

export const toProblemExampleDto = (testCase: TestCase): ProblemExampleDto => ({
  id: testCase.id,
  input: testCase.input,
  explanation: testCase.explanation,
  order: testCase.order,
});

export const toStarterCodeDto = (
  starterCode: StarterCode
): StarterCodeResponseDto => ({
  language: starterCode.language,
  code: starterCode.code,
});

export const toProblemDetailDto = (
  problem: Problem,
  status: ProblemStatus = 'unsolved'
): ProblemDetailDto => ({
  ...toProblemSummaryDto(problem, status),
  description: problem.description,
  constraints: [...problem.constraints],
  functionName: problem.judge.functionName,
  examples: problem.publicExamples.map(toProblemExampleDto),
  starterCodes: problem.starterCodes.map(toStarterCodeDto),
});

export const toProblemAdminDto = (problem: Problem): ProblemAdminDto => ({
  ...toProblemDetailDto(problem),
  isPublished: problem.isPublished,
});
