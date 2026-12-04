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
      where: { id: problemId, isActive: true },
      select: {
        id: true,
        functionName: true,
        numberTolerance: true,
        unorderedOutput: true,
        testCases: {
          where: mode === 'run' ? { isExample: true } : {},
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          take: 101,
          select: {
            id: true,
            isExample: true,
            functionInput: true,
            functionExpected: true,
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
      !Number.isFinite(problem.numberTolerance) ||
      problem.numberTolerance < 0
    )
      throw new Error('Invalid problem comparison tolerance');
    const cases = problem.testCases.map(test => {
      if (!Array.isArray(test.functionInput))
        throw new Error('Function input must be an argument list');
      // The DB constraint distinguishes SQL NULL (not configured) from JSON null
      // (a valid expected value). Pair validity is enforced before this reader.
      return {
        id: test.id,
        input: test.functionInput as Json[],
        expectedOutput: test.functionExpected as Json,
        hidden: !test.isExample,
      };
    });
    return {
      id: problem.id,
      functionName: problem.functionName,
      rules: {
        numberTolerance: problem.numberTolerance,
        unordered: problem.unorderedOutput,
      },
      cases,
    };
  }
}
