import {
  MAX_TEST_CASES_PER_PROBLEM,
  type AdminTestCase,
  type TestCaseAdminRepository,
  type TestCaseDraft,
  type TestCaseInput,
} from '../domain/admin-content';
import {
  ProblemNeedsExampleError,
  ProblemNotFoundError,
  TestCaseNotFoundError,
  TooManyTestCasesError,
} from '../domain/admin-errors';

const isVisibleExample = (
  testCase: Pick<TestCaseInput, 'isExample' | 'isHidden'>
) => testCase.isExample && !testCase.isHidden;

/**
 * Test cases of one problem (API-034), with the same rules as `POST /api/problems`
 * and the judge: at most 100 cases, and always one visible example.
 *
 * Unlike test questions, cases stay editable after submissions: each stored result
 * keeps its own copy of the input and expected output (`execution_results`), so old
 * results do not change. New submissions use the new cases.
 */
export class ManageTestCases {
  constructor(private readonly testCases: TestCaseAdminRepository) {}

  async list(problemId: string): Promise<AdminTestCase[]> {
    await this.ensureProblem(problemId);
    return this.testCases.listByProblem(problemId);
  }

  async get(problemId: string, testCaseId: string): Promise<AdminTestCase> {
    await this.ensureProblem(problemId);
    return this.find(problemId, testCaseId);
  }

  async create(
    problemId: string,
    draft: TestCaseDraft
  ): Promise<AdminTestCase> {
    await this.ensureProblem(problemId);
    const current = await this.testCases.listByProblem(problemId);
    if (current.length >= MAX_TEST_CASES_PER_PROBLEM) {
      throw new TooManyTestCasesError(MAX_TEST_CASES_PER_PROBLEM);
    }
    const nextOrder = Math.max(0, ...current.map(tc => tc.order)) + 1;
    return this.testCases.create(problemId, complete(draft, nextOrder));
  }

  async replace(
    problemId: string,
    testCaseId: string,
    draft: TestCaseDraft
  ): Promise<AdminTestCase> {
    await this.ensureProblem(problemId);
    const existing = await this.find(problemId, testCaseId);
    const input = complete(draft, existing.order);
    const others = await this.others(problemId, testCaseId);
    if (!isVisibleExample(input) && !others.some(isVisibleExample)) {
      throw new ProblemNeedsExampleError();
    }
    return this.testCases.replace(testCaseId, input);
  }

  async delete(problemId: string, testCaseId: string): Promise<void> {
    await this.ensureProblem(problemId);
    await this.find(problemId, testCaseId);
    const others = await this.others(problemId, testCaseId);
    if (!others.some(isVisibleExample)) throw new ProblemNeedsExampleError();
    await this.testCases.delete(testCaseId);
  }

  private async ensureProblem(problemId: string): Promise<void> {
    if (!(await this.testCases.problemExists(problemId))) {
      throw new ProblemNotFoundError(problemId);
    }
  }

  private async find(problemId: string, testCaseId: string) {
    const testCase = await this.testCases.findById(problemId, testCaseId);
    if (!testCase) throw new TestCaseNotFoundError(testCaseId);
    return testCase;
  }

  private async others(problemId: string, testCaseId: string) {
    const all = await this.testCases.listByProblem(problemId);
    return all.filter(testCase => testCase.id !== testCaseId);
  }
}

/** Fills the defaults of `POST /api/problems`: hidden unless it is an example. */
function complete(draft: TestCaseDraft, defaultOrder: number): TestCaseInput {
  const isExample = draft.isExample ?? false;
  return {
    input: draft.input,
    expectedOutput: draft.expectedOutput,
    explanation: draft.explanation ?? null,
    isExample,
    isHidden: draft.isHidden ?? !isExample,
    order: draft.order ?? defaultOrder,
  };
}
