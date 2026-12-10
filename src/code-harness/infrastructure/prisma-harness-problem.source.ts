import type { PrismaClient } from '@prisma/client';
import type { Json } from '../domain/types';
import type {
  HarnessProblem,
  HarnessProblemSource,
} from '../domain/harness-problem';

/** Worker-only source. Never expose this return value through a public route. */
export class PrismaHarnessProblemSource implements HarnessProblemSource {
  constructor(private readonly prisma: PrismaClient) {}

  async load(
    problemId: string,
    mode: 'run' | 'submit'
  ): Promise<HarnessProblem | null> {
    if (mode !== 'run' && mode !== 'submit')
      throw new Error('Invalid execution mode');
    const problem = await this.prisma.problem.findFirst({
      where: { id: problemId, isActive: true, isPublished: true },
      select: {
        id: true,
        functionName: true,
        outputTolerance: true,
        ignoreOrder: true,
        testCases: {
          where: mode === 'run' ? { isExample: true, isHidden: false } : {},
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          take: 101,
          select: {
            id: true,
            isExample: true,
            isHidden: true,
            input: true,
            expectedOutput: true,
          },
        },
      },
    });
    if (!problem) return null;
    // Do not reinterpret legacy text as JSON, or silently skip malformed cases.
    if (
      !problem.functionName ||
      !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(problem.functionName)
    )
      throw new Error('Problem has no function harness configuration');
    if (problem.testCases.length === 0 || problem.testCases.length > 100)
      throw new Error('Expected 1 to 100 configured cases');
    if (
      !Number.isFinite(problem.outputTolerance ?? 0) ||
      (problem.outputTolerance ?? 0) < 0
    )
      throw new Error('Invalid problem comparison tolerance');
    const cases = problem.testCases.map(test => {
      if (!Array.isArray(test.input))
        throw new Error('Function input must be an argument list');
      // Canonical JSONB supports JSON null as a valid expected value.
      return {
        id: test.id,
        input: test.input as Json[],
        expectedOutput: test.expectedOutput as Json,
        hidden: !test.isExample || test.isHidden,
      };
    });
    return {
      id: problem.id,
      functionName: problem.functionName,
      rules: {
        numberTolerance: problem.outputTolerance ?? 0,
        unordered: problem.ignoreOrder,
      },
      cases,
    };
  }
}
