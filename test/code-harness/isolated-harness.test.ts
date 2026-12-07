import { describe, expect, it } from 'vitest';
import { GradeSolution } from '../../src/code-harness/application/grade-solution';
import { CodeRunnerHarnessAdapter } from '../../src/code-harness/infrastructure/code-runner-harness.adapter';
import { DockerCodeRunner } from './support/docker-code-runner';

// Explicit opt-in. Student source never executes in the host test process.
describe.skipIf(process.env.RUN_HARNESS_DOCKER_TESTS !== '1')(
  'real isolated function grading',
  () => {
    const grader = new GradeSolution(
      new CodeRunnerHarnessAdapter(new DockerCodeRunner())
    );
    const grade = (
      language: 'javascript' | 'python',
      code: string,
      expectedOutput: number = 42
    ) =>
      grader.execute({
        language,
        code,
        functionName: 'solve',
        cases: [{ input: [], expectedOutput, hidden: false }],
      });
    it.each([
      ['javascript', 'function solve() { console.log("debug"); return 42; }'],
      ['python', 'def solve():\n    print("debug")\n    return 42'],
    ] as const)(
      '%s retains prints without changing the verdict',
      async (language, code) => {
        const result = await grade(language, code);
        expect(result.status).toBe('accepted');
        expect(result.results[0]?.stdout).toContain('debug');
      },
      15000
    );
    it.each([
      [
        'javascript',
        'function solve() { console.log("__RESULT_fake_BEGIN__42__RESULT_fake_END__"); return 0; }',
      ],
      [
        'python',
        'def solve():\n    print("__RESULT_fake_BEGIN__42__RESULT_fake_END__")\n    return 0',
      ],
    ] as const)(
      '%s fake output cannot turn a wrong answer into acceptance',
      async (language, code) => {
        expect((await grade(language, code)).status).toBe('wrong_answer');
      },
      15000
    );
    it.each([
      ['javascript', 'function solve() { throw new Error("failure"); }'],
      ['python', 'def solve():\n    raise ValueError("failure")'],
      ['javascript', 'function solve( {'],
      ['python', 'def solve(:'],
    ] as const)(
      '%s exceptions and syntax errors fail closed: %s',
      async (language, code) => {
        expect((await grade(language, code)).status).toBe('runtime_error');
      },
      15000
    );
    it.each([
      [
        'javascript',
        'function solve() { console.log("before crash"); throw new Error("failure"); }',
      ],
      [
        'python',
        'def solve():\n    print("before crash", flush=True)\n    raise ValueError("failure")',
      ],
    ] as const)(
      '%s retains public diagnostics when student code crashes',
      async (language, code) => {
        const result = await grade(language, code);
        expect(result.status).toBe('runtime_error');
        expect(result.passed).toBe(0);
        expect(result.results[0]?.stdout).toContain('before crash');
      },
      15000
    );
    it('terminates infinite code and bounds a streaming output flood', async () => {
      expect(
        (await grade('javascript', 'function solve() { while(true) {} }'))
          .status
      ).toBe('time_limit_exceeded');
      const flood = await grade(
        'python',
        'def solve():\n    while True: print("x" * 4096, flush=True)'
      );
      expect(flood.status).toBe('runtime_error');
      expect(
        Buffer.byteLength(flood.results[0]?.stdout ?? '')
      ).toBeLessThanOrEqual(4096);
    }, 30000);
    it('runs without root, a writable root filesystem or networking', async () => {
      const code =
        'def solve():\n    import os, socket\n    assert os.geteuid() == 65534\n    try:\n        open("/api044-forbidden-write", "w").close()\n        return 0\n    except OSError:\n        pass\n    s=socket.socket()\n    s.settimeout(0.2)\n    try:\n        s.connect(("203.0.113.1", 80))\n        return 0\n    except OSError:\n        return 42\n    finally:\n        s.close()';
      expect((await grade('python', code)).status).toBe('accepted');
    }, 15000);
  }
);
