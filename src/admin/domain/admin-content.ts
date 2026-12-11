/**
 * Admin content (API-034): the shapes an administrator reads and writes.
 * Each repository is a port; Prisma adapters live in `infrastructure/persistence`.
 */

export interface PageQuery {
  page: number;
  pageSize: number;
  search?: string;
}

export interface Page<T> {
  items: T[];
  total: number;
}

// ---------- Tags ----------

export interface AdminTag {
  id: string;
  name: string;
  /** Problems that use this tag. A tag in use cannot be deleted. */
  problemCount: number;
  createdAt: Date;
}

export interface TagAdminRepository {
  list(query: PageQuery): Promise<Page<AdminTag>>;
  findById(id: string): Promise<AdminTag | null>;
  /** Case-insensitive, so "array" and "Array" are the same tag. */
  findByName(name: string): Promise<AdminTag | null>;
  create(input: { name: string }): Promise<AdminTag>;
  update(id: string, input: { name: string }): Promise<AdminTag>;
  delete(id: string): Promise<void>;
}

// ---------- Companies ----------

export interface AdminCompany {
  id: string;
  name: string;
  logo: string | null;
  /** Tests that belong to this company. A company with tests cannot be deleted. */
  testCount: number;
  createdAt: Date;
}

export interface CompanyInput {
  name: string;
  logo?: string | null;
}

export interface CompanyAdminRepository {
  list(query: PageQuery): Promise<Page<AdminCompany>>;
  findById(id: string): Promise<AdminCompany | null>;
  create(input: CompanyInput): Promise<AdminCompany>;
  update(id: string, input: Partial<CompanyInput>): Promise<AdminCompany>;
  delete(id: string): Promise<void>;
}

// ---------- Courses ----------

export interface AdminCourse {
  id: string;
  title: string;
  description: string;
  /** `false` means soft deleted: hidden from users, kept for their progress. */
  isActive: boolean;
  lessonCount: number;
  enrollmentCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CourseInput {
  title: string;
  description: string;
  isActive?: boolean;
}

export interface CourseAdminRepository {
  /** Lists active and inactive courses. */
  list(query: PageQuery): Promise<Page<AdminCourse>>;
  findById(id: string): Promise<AdminCourse | null>;
  create(input: CourseInput): Promise<AdminCourse>;
  update(id: string, input: Partial<CourseInput>): Promise<AdminCourse>;
}

// ---------- Tests ----------

export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

export interface AdminTest {
  id: string;
  name: string;
  description: string;
  companyId: string | null;
  difficulty: Difficulty;
  /** Minutes. */
  duration: number;
  /** `false` means soft deleted: hidden from users, kept for their results. */
  isActive: boolean;
  questionCount: number;
  /** Started attempts. A test with attempts has locked questions. */
  sessionCount: number;
  submissionCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface TestInput {
  name: string;
  description: string;
  companyId?: string | null;
  difficulty: Difficulty;
  duration: number;
  isActive?: boolean;
}

export interface TestAdminRepository {
  /** Lists active and inactive tests. */
  list(query: PageQuery): Promise<Page<AdminTest>>;
  findById(id: string): Promise<AdminTest | null>;
  create(input: TestInput): Promise<AdminTest>;
  update(id: string, input: Partial<TestInput>): Promise<AdminTest>;
  /** New inactive test with the same data and a copy of every question. */
  copy(id: string, name: string): Promise<AdminTest>;
}

// ---------- Questions ----------

export interface McqOption {
  id: string;
  text: string;
}

export interface ProgrammingDataInput {
  starterCode?: string | null;
  testCases: {
    input: string;
    expectedOutput: string;
    explanation?: string | null;
    isExample?: boolean;
  }[];
  expectedOutput?: unknown;
}

interface QuestionBase {
  text: string;
  difficulty: Difficulty;
  points: number;
  /** Seconds. */
  timeLimit: number | null;
  order: number;
}

export interface McqQuestionInput extends QuestionBase {
  type: 'MCQ';
  selectionMode: 'SINGLE' | 'MULTIPLE';
  options: McqOption[];
  correctAnswer: string[];
}

export interface ProgrammingQuestionInput extends QuestionBase {
  type: 'PROGRAMMING';
  programmingData: ProgrammingDataInput;
}

export type QuestionInput = McqQuestionInput | ProgrammingQuestionInput;

/** What the client sends: `order` is optional (default: last). */
export type QuestionDraft = QuestionInput extends infer Q
  ? Q extends QuestionInput
    ? Omit<Q, 'order'> & { order?: number }
    : never
  : never;

/** Admin view: includes the correct answer and every test case. */
export interface AdminQuestion {
  id: string;
  testId: string;
  type: 'MCQ' | 'PROGRAMMING';
  text: string;
  difficulty: Difficulty;
  points: number;
  timeLimit: number | null;
  order: number;
  selectionMode: 'SINGLE' | 'MULTIPLE' | null;
  options: McqOption[] | null;
  correctAnswer: string[] | null;
  programmingData: ProgrammingDataInput | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface QuestionAdminRepository {
  listByTest(testId: string): Promise<AdminQuestion[]>;
  findById(testId: string, questionId: string): Promise<AdminQuestion | null>;
  /** Next free `order` in the test (max + 1, or 1). */
  nextOrder(testId: string): Promise<number>;
  create(testId: string, input: QuestionInput): Promise<AdminQuestion>;
  replace(questionId: string, input: QuestionInput): Promise<AdminQuestion>;
  delete(questionId: string): Promise<void>;
}

// ---------- Problem test cases ----------

/** Any JSON value (the judge compares JSON, see X-004). */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

/** The judge reads at most this many cases per problem. */
export const MAX_TEST_CASES_PER_PROBLEM = 100;

export interface AdminTestCase {
  id: string;
  problemId: string;
  /** Argument list for the student's function, e.g. `[[2, 7, 11, 15], 9]`. */
  input: JsonValue[];
  expectedOutput: JsonValue;
  explanation: string | null;
  /** Shown in the problem description. */
  isExample: boolean;
  /** Only the judge sees it. */
  isHidden: boolean;
  order: number;
}

export interface TestCaseInput {
  input: JsonValue[];
  expectedOutput: JsonValue;
  explanation: string | null;
  isExample: boolean;
  isHidden: boolean;
  order: number;
}

/** What the client sends: `isHidden` defaults to `!isExample`, `order` to last. */
export interface TestCaseDraft {
  input: JsonValue[];
  expectedOutput: JsonValue;
  explanation?: string | null;
  isExample?: boolean;
  isHidden?: boolean;
  order?: number;
}

export interface TestCaseAdminRepository {
  /** Active or not; drafts included. */
  problemExists(problemId: string): Promise<boolean>;
  listByProblem(problemId: string): Promise<AdminTestCase[]>;
  findById(
    problemId: string,
    testCaseId: string
  ): Promise<AdminTestCase | null>;
  create(problemId: string, input: TestCaseInput): Promise<AdminTestCase>;
  replace(testCaseId: string, input: TestCaseInput): Promise<AdminTestCase>;
  delete(testCaseId: string): Promise<void>;
}
