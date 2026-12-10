import { describe, expect, it, vi } from 'vitest';
import { GradeSolution } from '../../src/code-harness/application/grade-solution';
import {
  CodeRunnerHarnessAdapter,
  type CodeExecutionPort,
} from '../../src/code-harness/infrastructure/code-runner-harness.adapter';

const stage = { stdout: '', stderr: '', code: 0, signal: null };
describe('API-030 runner bridge', () => {
  it('forwards only program/arguments and enforces runner limits for JS and Python', async () => {
    const run = vi
      .fn<CodeExecutionPort['run']>()
      .mockResolvedValue({ status: 'success', run: stage, wallTimeMs: 0 });
    const adapter = new CodeRunnerHarnessAdapter({ run });
    for (const language of ['javascript', 'python'] as const) {
      await adapter.execute({
        language,
        source: 'trusted fixture',
        stdin: '[1,2]',
        maxOutputBytes: 65536,
      });
      expect(run).toHaveBeenLastCalledWith({
        language,
        files: [
          {
            name: language === 'javascript' ? 'solution.cjs' : 'solution.py',
            content: 'trusted fixture',
          },
        ],
        stdin: '[1,2]',
        args: [],
        limits: {
          compileTimeoutMs: 10000,
          runTimeoutMs: 2000,
          memoryLimitBytes: 134217728,
          maxOutputSize: 65536,
        },
      });
    }
  });
  it.each([
    ['compile_error', 'compile_error'],
    ['runtime_error', 'runtime_error'],
    ['time_limit_exceeded', 'time_limit_exceeded'],
    ['memory_limit_exceeded', 'runtime_error'],
    ['output_limit_exceeded', 'runtime_error'],
  ] as const)('preserves %s as %s through grading', async (status, verdict) => {
    const adapter = new CodeRunnerHarnessAdapter({
      async run() {
        return { status, run: stage, wallTimeMs: 0 };
      },
    });
    const graded = await new GradeSolution(adapter).execute({
      language: 'python',
      code: 'def solve(): return 1',
      functionName: 'solve',
      cases: [{ input: [], expectedOutput: 1, hidden: false }],
    });
    expect(graded.status).toBe(verdict);
  });
  it('does not accept a signalled or null-exit process as success', async () => {
    for (const run of [
      { ...stage, code: null },
      { ...stage, signal: 'SIGSEGV' },
    ]) {
      const adapter = new CodeRunnerHarnessAdapter({
        async run() {
          return { status: 'success', run, wallTimeMs: 0 };
        },
      });
      expect(
        (
          await adapter.execute({
            language: 'javascript',
            source: '',
            stdin: '[]',
            maxOutputBytes: 65536,
          })
        ).exitCode
      ).not.toBe(0);
    }
  });
  it('propagates infrastructure failure as system_error, never wrong_answer', async () => {
    const adapter = new CodeRunnerHarnessAdapter({
      async run() {
        throw new Error('Piston unavailable');
      },
    });
    const graded = await new GradeSolution(adapter).execute({
      language: 'javascript',
      code: '',
      functionName: 'solve',
      cases: [{ input: [], expectedOutput: 1, hidden: true }],
    });
    expect(graded).toMatchObject({
      status: 'system_error',
      results: [{ passed: false }],
    });
  });
});
