import type { CodeRunner } from '../../../domain/code-runner/code-runner.interface';
import type { ProgrammingGrader } from '../../application/submit-test/SubmitTestUseCase';
import type { Question } from '../../domain/entities/Question';
import { TestSessionError } from '../../domain/entities/TestSessionError';
import type { AnswerInput } from '../../domain/repositories/TestRepository';

const names: Record<string, string> = {
  javascript: 'solution.js',
  python: 'solution.py',
  java: 'Solution.java',
  cpp: 'solution.cpp',
};
const normalize = (value: string) =>
  value.replace(/\r\n/g, '\n').replace(/\n+$/, '');

/** Program-style questions consume stdin and write stdout in the isolated runner.
 * Expected outputs remain exclusively in this API process, never in student code. */
export class CodeRunnerProgrammingGrader implements ProgrammingGrader {
  constructor(private readonly runner: Pick<CodeRunner, 'run'>) {}

  async grade(question: Question, answer: AnswerInput): Promise<boolean> {
    const cases = question.programmingPrivate?.testCases;
    if (!answer.code || !answer.language || !names[answer.language])
      throw new TestSessionError(
        'INVALID_ANSWERS',
        'Unsupported programming language'
      );
    if (!cases?.length || cases.length > 100)
      throw new TestSessionError(
        'UNAVAILABLE',
        'Programming test cases are not configured'
      );
    const started = performance.now();
    for (const testCase of cases) {
      if (
        performance.now() - started > 40000 ||
        Buffer.byteLength(testCase.input) > 65536 ||
        Buffer.byteLength(testCase.expectedOutput) > 65536
      )
        throw new TestSessionError(
          'UNAVAILABLE',
          'Programming grading could not be completed; answers are retained'
        );
      try {
        const result = await this.runner.run({
          language: answer.language,
          files: [{ name: names[answer.language], content: answer.code }],
          stdin: testCase.input,
          limits: {
            runTimeoutMs: Math.min(
              5000,
              Math.max(100, (question.timeLimit ?? 2) * 1000)
            ),
            compileTimeoutMs: 10000,
            memoryLimitBytes: 128 * 1024 * 1024,
            maxOutputSize: 65536,
          },
        });
        if (
          result.status !== 'success' ||
          result.run.code !== 0 ||
          result.run.signal !== null ||
          normalize(result.run.stdout) !== normalize(testCase.expectedOutput)
        )
          return false;
      } catch (error) {
        if (error instanceof TestSessionError) throw error;
        throw new TestSessionError(
          'UNAVAILABLE',
          'Programming execution is unavailable; answers are retained'
        );
      }
    }
    return true;
  }
}
