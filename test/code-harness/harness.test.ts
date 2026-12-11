import { describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { buildProgram } from '../../src/code-harness/application/build-program';
import { GradeSolution } from '../../src/code-harness/application/grade-solution';
import { compareOutput } from '../../src/code-harness/domain/compare';
import { CodeRunnerHarnessAdapter } from '../../src/code-harness/infrastructure/code-runner-harness.adapter';
import { DockerCodeRunner } from './support/docker-code-runner';
import type { HarnessRunner, Json } from '../../src/code-harness/domain/types';

// Only fixed, trusted fixtures run locally. Student submissions must use Piston.
const localFixtures: HarnessRunner = {
  async execute(request) {
    const binary =
      request.language === 'javascript'
        ? process.execPath
        : (process.env.PYTHON_BINARY ?? 'python');
    const result = spawnSync(
      binary,
      [request.language === 'javascript' ? '-e' : '-c', request.source],
      {
        input: request.stdin,
        encoding: 'utf8',
        timeout: 10000,
        maxBuffer: request.maxOutputBytes,
      }
    );
    if (result.error) throw result.error;
    return {
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.status ?? 1,
    };
  },
};

describe('comparison', () => {
  it('bounds pathological unordered matching work outside the sandbox', () => {
    expect(() =>
      compareOutput(new Array(300).fill(0), new Array(300).fill(0), {
        unordered: true,
      })
    ).toThrow('Comparison work limit exceeded');
  });
  it('compares objects independently of key order and preserves JSON types', () => {
    expect(
      compareOutput({ b: [1, null], a: true }, { a: true, b: [1, null] })
    ).toBe(true);
    expect(compareOutput('1', 1)).toBe(false);
    expect(compareOutput([1, 2], [2, 1])).toBe(false);
    expect(compareOutput([1, 1], [1, 2], { unordered: true })).toBe(false);
    expect(compareOutput([[1, 2]], [[2, 1]], { unordered: true })).toBe(false);
  });
  it('handles ambiguous numeric tolerance with one-to-one matching', () => {
    expect(
      compareOutput([1, 0], [0.5, 1.5], {
        unordered: true,
        numberTolerance: 0.6,
      })
    ).toBe(true);
    expect(compareOutput(0.3000000001, 0.3, { numberTolerance: 1e-6 })).toBe(
      true
    );
    expect(() => compareOutput(1, 1, { numberTolerance: Infinity })).toThrow();
    expect(() => compareOutput(1, 1, { numberTolerance: -1 })).toThrow();
  });
});

describe('function harness', () => {
  it('stops scheduling cases after worker cancellation', async () => {
    const abort = new AbortController();
    const execute = vi.fn().mockImplementation(async () => {
      abort.abort();
      return { stdout: '', stderr: '', exitCode: 0 };
    });
    await expect(
      new GradeSolution({ execute }).execute({
        language: 'javascript',
        code: 'function solve() { return 1; }',
        functionName: 'solve',
        signal: abort.signal,
        cases: [
          { input: [], expectedOutput: 1, hidden: false },
          { input: [], expectedOutput: 1, hidden: true },
        ],
      })
    ).rejects.toThrow('Grading cancelled');
    expect(execute).toHaveBeenCalledTimes(1);
  });
  const grader = new GradeSolution(
    process.env.RUN_HARNESS_DOCKER_TESTS === '1'
      ? new CodeRunnerHarnessAdapter(new DockerCodeRunner())
      : localFixtures
  );
  it('truncates diagnostics at a valid UTF-8 boundary within the byte limit', async () => {
    const result = await grader.execute({
      language: 'javascript',
      code: 'function answer() { console.log("€".repeat(2000)); return 1; }',
      functionName: 'answer',
      cases: [{ input: [], expectedOutput: 1, hidden: false }],
    });
    expect(result.status).toBe('accepted');
    const stdout = result.results[0]?.stdout ?? '';
    expect(Buffer.byteLength(stdout)).toBeLessThanOrEqual(4096);
    expect(stdout).not.toContain('\uFFFD');
  });
  for (const language of ['javascript', 'python'] as const) {
    it(`${language}: three function problems, multiple arguments and student prints`, async () => {
      const fixtures = [
        {
          name: 'sum',
          js: 'function sum(a,b) { console.log("debug"); return a+b; }',
          py: 'def sum(a,b):\n    print("debug")\n    return a+b',
          input: [2, 4],
          output: 6,
        },
        {
          name: 'reverse',
          js: 'function reverse(xs) { return xs.reverse(); }',
          py: 'def reverse(xs):\n    return xs[::-1]',
          input: [[1, 2, 3]],
          output: [3, 2, 1],
        },
        {
          name: 'palindrome',
          js: 'function palindrome(s) { return s === s.split("").reverse().join(""); }',
          py: 'def palindrome(s):\n    return s == s[::-1]',
          input: ['abba'],
          output: true,
        },
      ];
      for (const fixture of fixtures) {
        const result = await grader.execute({
          language,
          code: language === 'javascript' ? fixture.js : fixture.py,
          functionName: fixture.name,
          cases: [
            {
              input: fixture.input,
              expectedOutput: fixture.output,
              hidden: false,
            },
          ],
        });
        expect(result.status).toBe('accepted');
        expect(result.passed).toBe(1);
      }
    });
  }
  it('rejects wrong answers and never exposes hidden case data or prints', async () => {
    const result = await grader.execute({
      language: 'javascript',
      code: 'function answer(x) { console.log(x); return 0; }',
      functionName: 'answer',
      cases: [{ input: ['secret'], expectedOutput: 1, hidden: true }],
    });
    expect(result.status).toBe('wrong_answer');
    expect(result.results).toEqual([{ passed: false }]);
  });
  it('does not accept fake markers, exceptions or missing returns', async () => {
    for (const code of [
      'function answer() { console.log("__RESULT_fake_BEGIN__1__RESULT_fake_END__"); return 0; }',
      'function answer() { throw new Error("failure"); }',
      'function answer() {}',
    ]) {
      const result = await grader.execute({
        language: 'javascript',
        code,
        functionName: 'answer',
        cases: [{ input: [], expectedOutput: 1, hidden: false }],
      });
      expect(result.status).not.toBe('accepted');
    }
  });
  it.each<[string, Json]>([
    ['NaN', null],
    ['Infinity', null],
    ['-Infinity', null],
    ['[NaN]', [null]],
    ['{ value: Infinity }', { value: null }],
    ['[undefined]', [null]],
    ['{ value: undefined }', {}],
  ])(
    'rejects non-JSON JavaScript result %s instead of accepting coerced JSON',
    async (expression, expectedOutput) => {
      const result = await grader.execute({
        language: 'javascript',
        code: 'function answer() { return ' + expression + '; }',
        functionName: 'answer',
        cases: [{ input: [], expectedOutput, hidden: false }],
      });
      expect(result.status).toBe('runtime_error');
      expect(result.results[0]?.passed).toBe(false);
    }
  );
  it.each<[string, Json]>([
    ['null', null],
    ['[null]', [null]],
    ['{ value: null }', { value: null }],
    ['0', 0],
    ['1.5', 1.5],
  ])(
    'continues to accept valid JSON JavaScript result %s',
    async (expression, expectedOutput) => {
      const result = await grader.execute({
        language: 'javascript',
        code: 'function answer() { return ' + expression + '; }',
        functionName: 'answer',
        cases: [{ input: [], expectedOutput, hidden: false }],
      });
      expect(result.status).toBe('accepted');
    }
  );
  it('keeps expected output out of source and stdin and randomizes framing', () => {
    const a = buildProgram(
      'javascript',
      'function answer(x) { return x; }',
      'answer',
      [3]
    );
    const b = buildProgram(
      'javascript',
      'function answer(x) { return x; }',
      'answer',
      [3]
    );
    expect(a.begin).not.toBe(b.begin);
    expect(a.stdin).toBe('[3]');
    expect(() =>
      buildProgram('javascript', '', 'answer();process.exit()', [])
    ).toThrow();
    expect(() =>
      buildProgram('python', 'x'.repeat(20001), 'answer', [])
    ).toThrow();
  });
  it.each([
    [{ timedOut: true }, 'time_limit_exceeded'],
    [{ compileError: true }, 'compile_error'],
    [{ exitCode: 1 }, 'runtime_error'],
    [{ outputLimitExceeded: true }, 'runtime_error'],
    [{ stdout: 'x'.repeat(65537) }, 'runtime_error'],
  ] as const)('maps execution failure %j to %s', async (extra, status) => {
    const runner: HarnessRunner = {
      async execute() {
        return { stdout: '', stderr: '', exitCode: 0, ...extra };
      },
    };
    expect(
      (
        await new GradeSolution(runner).execute({
          language: 'javascript',
          code: '',
          functionName: 'answer',
          cases: [{ input: [], expectedOutput: 1, hidden: false }],
        })
      ).status
    ).toBe(status);
  });
  it('maps infrastructure rejection to system_error', async () => {
    const runner: HarnessRunner = {
      async execute() {
        throw new Error('Piston unavailable');
      },
    };
    expect(
      (
        await new GradeSolution(runner).execute({
          language: 'python',
          code: '',
          functionName: 'answer',
          cases: [{ input: [], expectedOutput: null, hidden: true }],
        })
      ).status
    ).toBe('system_error');
  });
});
