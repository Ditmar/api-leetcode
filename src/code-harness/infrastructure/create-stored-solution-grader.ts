import type { PrismaClient } from '@prisma/client';
import type { CodeRunner } from '../../domain/code-runner/code-runner.interface';
import { PistonCodeRunner } from '../../infrastructure/code-runner/piston-code-runner';
import { GradeSolution } from '../application/grade-solution';
import { GradeStoredSolution } from '../application/grade-stored-solution';
import { CodeRunnerHarnessAdapter } from './code-runner-harness.adapter';
import { PrismaHarnessProblemSource } from './prisma-harness-problem.source';

/** Worker composition only: API-043 owns claiming, retries and result persistence. */
export function createStoredSolutionGrader(
  prisma: PrismaClient,
  runner: Pick<CodeRunner, 'run'> = new PistonCodeRunner({ maxRetries: 0 })
): GradeStoredSolution {
  return new GradeStoredSolution(
    new PrismaHarnessProblemSource(prisma),
    new GradeSolution(new CodeRunnerHarnessAdapter(runner))
  );
}
