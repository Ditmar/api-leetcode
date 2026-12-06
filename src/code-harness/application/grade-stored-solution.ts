import type { HarnessProblemSource } from '../domain/harness-problem';
import { GradeSolution } from './grade-solution';
import type { HarnessLanguage } from '../domain/types';

/** API-043 calls this only after loading the source/language from its DB row. */
export class GradeStoredSolution {
  constructor(
    private readonly problems: HarnessProblemSource,
    private readonly grader: GradeSolution
  ) {}

  async execute(request: {
    problemId: string;
    language: HarnessLanguage;
    code: string;
    mode: 'run' | 'submit';
    signal?: AbortSignal;
  }) {
    const problem = await this.problems.load(request.problemId, request.mode);
    if (!problem) throw new Error('Problem unavailable');
    const graded = await this.grader.execute({
      language: request.language,
      code: request.code,
      functionName: problem.functionName,
      rules: problem.rules,
      cases: problem.cases,
      signal: request.signal,
    });
    // Stable IDs let the API independently enforce DB-authoritative visibility.
    // Hidden case outputs/diagnostics were already omitted by GradeSolution.
    const testCaseResults = graded.results.map((result, index) => ({
      testCaseId: problem.cases[index]!.id,
      passed: result.passed,
      ...(result.input === undefined
        ? {}
        : { input: JSON.stringify(result.input) }),
      ...(result.expectedOutput === undefined
        ? {}
        : { expectedOutput: JSON.stringify(result.expectedOutput) }),
      ...(result.actualOutput === undefined
        ? {}
        : { actualOutput: JSON.stringify(result.actualOutput) }),
      ...(result.stdout === undefined ? {} : { stdout: result.stdout }),
    }));
    return {
      status: graded.status,
      passed: graded.passed,
      total: graded.total,
      testCaseResults,
    };
  }
}
