import type { DifficultyValue } from '../value-objects/difficulty.vo';

/** A JSON value stored for the judge (X-004): arguments, outputs. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export class TestCase {
  constructor(
    public readonly id: string,
    public readonly problemId: string,
    /** JSON list of arguments for `functionName`. */
    public readonly input: JsonValue,
    /** JSON value the function must return. Never sent to the client (API-016). */
    public readonly expectedOutput: JsonValue,
    public readonly explanation: string | null,
    /** Shown in the problem description. */
    public readonly isExample: boolean,
    public readonly order: number,
    /** Only used by the judge. Never sent to the client (API-016). */
    public readonly isHidden: boolean = !isExample
  ) {}

  /** A test case the student may see: an example that is not hidden. */
  get isPublicExample(): boolean {
    return this.isExample && !this.isHidden;
  }
}

export class StarterCode {
  constructor(
    public readonly id: string,
    public readonly problemId: string,
    public readonly language: string,
    public readonly code: string
  ) {}
}

/** Settings the judge (API-044) needs to compare outputs. */
export interface JudgeSettings {
  functionName: string | null;
  outputTolerance: number | null;
  ignoreOrder: boolean;
}

export const DEFAULT_JUDGE_SETTINGS: JudgeSettings = {
  functionName: null,
  outputTolerance: null,
  ignoreOrder: false,
};

export class Problem {
  constructor(
    public readonly id: string,
    public readonly slug: string,
    public readonly title: string,
    /** Markdown. */
    public readonly description: string,
    public readonly difficulty: DifficultyValue,
    public readonly tags: string[],
    public readonly constraints: string[],
    /** false = soft deleted. */
    public readonly isActive: boolean,
    public readonly acceptedCount: number,
    public readonly submissionCount: number,
    public readonly testCases: TestCase[],
    public readonly starterCodes: StarterCode[],
    /** Display number (1, 2, 3...). 0 until the database assigns it. */
    public readonly number: number = 0,
    /** false = draft, hidden from students. */
    public readonly isPublished: boolean = true,
    public readonly judge: JudgeSettings = DEFAULT_JUDGE_SETTINGS
  ) {}

  get acceptanceRate(): number {
    if (this.submissionCount === 0) return 0;
    return (this.acceptedCount / this.submissionCount) * 100;
  }

  /** Students (and anonymous users) only see active, published problems. */
  get isVisibleToStudents(): boolean {
    return this.isActive && this.isPublished;
  }

  get publicExamples(): TestCase[] {
    return this.testCases
      .filter(tc => tc.isPublicExample)
      .sort((a, b) => a.order - b.order);
  }
}
