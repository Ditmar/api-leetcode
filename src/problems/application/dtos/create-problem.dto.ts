import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
  ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import type { JsonValue } from '../../domain/entities/problem.entity';
import type { DifficultyValue } from '../../domain/value-objects/difficulty.vo';

/** Same languages as submissions (`CreateSubmissionDto`). */
export const PROBLEM_LANGUAGES = [
  'javascript',
  'typescript',
  'python',
  'java',
  'cpp',
  'c',
  'go',
  'rust',
] as const;

const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'];
/** `easy`, `Easy` and `EASY` are accepted; the domain uses upper case. */
const toUpperDifficulty = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

/** A valid JavaScript-style identifier, e.g. `twoSum`. */
const FUNCTION_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

export class CreateTestCaseDto {
  /** JSON list of arguments, e.g. `[[2, 7, 11, 15], 9]`. */
  @IsArray()
  input!: JsonValue[];

  /** JSON value the function returns, e.g. `[0, 1]`. */
  @ValidateIf((_object, value) => value !== null)
  @IsDefined()
  expectedOutput!: JsonValue;

  @IsOptional()
  @IsString()
  explanation?: string;

  /** Shown in the description. An example is never hidden. */
  @IsOptional()
  @IsBoolean()
  isExample?: boolean;

  /** Default: `true` for non-examples. */
  @IsOptional()
  @IsBoolean()
  isHidden?: boolean;

  @IsInt()
  @Min(0)
  order!: number;
}

export class CreateStarterCodeDto {
  @IsIn(PROBLEM_LANGUAGES)
  language!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20000)
  code!: string;
}

export class CreateProblemDto {
  @IsString()
  @IsNotEmpty()
  slug!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  /** Markdown. */
  @IsString()
  @IsNotEmpty()
  description!: string;

  @Transform(toUpperDifficulty)
  @IsIn(DIFFICULTIES)
  difficulty!: DifficultyValue;

  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  tags!: string[];

  @IsArray()
  @IsString({ each: true })
  constraints!: string[];

  /** Function the student writes (X-004 judge). */
  @IsString()
  @Matches(FUNCTION_NAME, {
    message: 'functionName must be a valid identifier',
  })
  functionName!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  outputTolerance?: number;

  @IsOptional()
  @IsBoolean()
  ignoreOrder?: boolean;

  /** Default `true`. `false` keeps it as a draft. */
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CreateTestCaseDto)
  testCases!: CreateTestCaseDto[];

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CreateStarterCodeDto)
  starterCodes!: CreateStarterCodeDto[];
}

export class UpdateProblemDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  description?: string;

  @IsOptional()
  @Transform(toUpperDifficulty)
  @IsIn(DIFFICULTIES)
  difficulty?: DifficultyValue;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  constraints?: string[];

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsString()
  @Matches(FUNCTION_NAME, {
    message: 'functionName must be a valid identifier',
  })
  functionName?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  outputTolerance?: number;

  @IsOptional()
  @IsBoolean()
  ignoreOrder?: boolean;
}
