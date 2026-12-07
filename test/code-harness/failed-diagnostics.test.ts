import { describe, expect, it } from 'vitest';
import { GradeSolution } from '../../src/code-harness/application/grade-solution';
import type { HarnessRunner } from '../../src/code-harness/domain/types';

describe('failed execution diagnostics', () => {
  it.each([
    [{ exitCode: 1 }, 'runtime_error'],
    [{ timedOut: true }, 'time_limit_exceeded'],
    [{ outputLimitExceeded: true }, 'runtime_error'],
  ] as const)(
    'preserves bounded public prints for %s without revealing private cases',
    async (extra, status) => {
      const runner: HarnessRunner = {
        async execute() {
          return {
            stdout: 'before failure ' + 'é'.repeat(5000),
            stderr: 'private diagnostics',
            exitCode: 0,
            ...extra,
          };
        },
      };
      const result = await new GradeSolution(runner).execute({
        language: 'javascript',
        code: 'function answer() {}',
        functionName: 'answer',
        cases: [
          { input: [], expectedOutput: 42, hidden: false },
          {
            input: ['PRIVATE_INPUT'],
            expectedOutput: 'PRIVATE_ANSWER',
            hidden: true,
          },
        ],
      });
      expect(result.status).toBe(status);
      expect(result.passed).toBe(0);
      expect(result.results[0]?.stdout).toMatch(/^before failure /);
      expect(
        Buffer.byteLength(result.results[0]?.stdout ?? '')
      ).toBeLessThanOrEqual(4096);
      expect(result.results[0]?.stdout).not.toContain('\ufffd');
      expect(result.results[1]).toEqual({ passed: false });
      expect(JSON.stringify(result)).not.toMatch(
        /PRIVATE_INPUT|PRIVATE_ANSWER|private diagnostics/
      );
    }
  );
});
