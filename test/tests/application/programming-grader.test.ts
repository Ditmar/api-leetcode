import { describe, expect, it, vi } from 'vitest';
import { CodeRunnerProgrammingGrader } from '../../../src/tests/infraestructure/grading/CodeRunnerProgrammingGrader';
import type { Question } from '../../../src/tests/domain/entities/Question';
import type { CodeRunner } from '../../../src/domain/code-runner/code-runner.interface';

const question = {
  type: 'PROGRAMMING',
  timeLimit: 2,
  programmingPrivate: {
    testCases: [
      {
        input: '2',
        expectedOutput: 'secret-expected-value',
        isExample: false,
        explanation: null,
      },
    ],
    expectedOutput: null,
  },
} as Question;
describe('programming grader', () => {
  it('compares externally without sending hidden expected answers to the isolated executor', async () => {
    const run = vi.fn<CodeRunner['run']>().mockResolvedValue({
      status: 'success',
      run: {
        stdout: 'secret-expected-value\n',
        stderr: '',
        code: 0,
        signal: null,
      },
      wallTimeMs: 1,
    });
    expect(
      await new CodeRunnerProgrammingGrader({ run }).grade(question, {
        questionId: 'q',
        selectedOptions: [],
        code: 'source',
        language: 'python',
      })
    ).toBe(true);
    expect(JSON.stringify(run.mock.calls)).not.toContain(
      'secret-expected-value'
    );
    expect(run.mock.calls[0]![0].stdin).toBe('2');
  });
  it('rejects wrong output and failed execution rather than accepting it', async () => {
    const run = vi.fn<CodeRunner['run']>().mockResolvedValue({
      status: 'runtime_error',
      run: {
        stdout: 'secret-expected-value',
        stderr: '',
        code: 1,
        signal: null,
      },
      wallTimeMs: 1,
    });
    expect(
      await new CodeRunnerProgrammingGrader({ run }).grade(question, {
        questionId: 'q',
        selectedOptions: [],
        code: 'source',
        language: 'javascript',
      })
    ).toBe(false);
    run.mockResolvedValue({
      status: 'success',
      run: { stdout: 'wrong', stderr: '', code: 0, signal: null },
      wallTimeMs: 1,
    });
    expect(
      await new CodeRunnerProgrammingGrader({ run }).grade(question, {
        questionId: 'q',
        selectedOptions: [],
        code: 'source',
        language: 'javascript',
      })
    ).toBe(false);
  });
  it('returns an unavailable error instead of a false grade for infrastructure failure or missing cases', async () => {
    const run = vi
      .fn<CodeRunner['run']>()
      .mockRejectedValue(new Error('offline'));
    const grader = new CodeRunnerProgrammingGrader({ run });
    const answer = {
      questionId: 'q',
      selectedOptions: [],
      code: 'source',
      language: 'python',
    };
    await expect(grader.grade(question, answer)).rejects.toMatchObject({
      code: 'UNAVAILABLE',
    });
    await expect(
      grader.grade({ ...question, programmingPrivate: null }, answer)
    ).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });
});
