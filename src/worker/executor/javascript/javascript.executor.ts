import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { DockerRunner } from '../docker.runner';
import {
  ExecutorInput,
  ExecutorOutput,
  LanguageExecutor,
  TestCaseResult,
} from '../executor.interface';

export class JavaScriptExecutor implements LanguageExecutor {
  readonly language = 'javascript';
  private readonly image = 'executor-javascript:latest';

  constructor(
    private readonly dockerRunner: DockerRunner = new DockerRunner()
  ) {}

  async execute(input: ExecutorInput): Promise<ExecutorOutput> {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'js-exec-'));
    const testCaseResults: TestCaseResult[] = [];
    let totalRuntimeMs = 0;

    try {
      const codePath = path.join(tmpDir, 'solution.js');
      await fs.writeFile(codePath, input.code, 'utf8');

      for (const testCase of input.testCases) {
        const start = Date.now();
        const runOutput = await this.dockerRunner.run({
          image: this.image,
          command: ['node', '/workspace/solution.js'],
          tmpDir,
          timeoutMs: input.timeoutMs,
          memoryMb: input.memoryMb,
          stdin: testCase.input,
          networkDisabled: true,
          readOnly: true,
          pidsLimit: 64,
          user: 'node',
          dropPrivileges: true,
          cpus: 1,
        });

        const runtimeMs = runOutput.executionTimeMs ?? Date.now() - start;
        totalRuntimeMs += runtimeMs;

        const actualOutput = runOutput.stdout.trim();
        const expectedOutput = testCase.expectedOutput.trim();
        const status = this.determineStatus(
          runOutput.timeoutTriggered,
          runOutput.exitCode,
          actualOutput,
          expectedOutput
        );

        testCaseResults.push({
          testCaseId: testCase.id,
          passed: status === 'success',
          input: testCase.input,
          expectedOutput,
          actualOutput,
          runtimeMs,
          status,
        });
      }

      return {
        testCaseResults,
        totalRuntimeMs,
        peakMemoryMb: 0,
      };
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  }

  private determineStatus(
    timeoutTriggered: boolean,
    exitCode: number,
    actualOutput: string,
    expectedOutput: string
  ): TestCaseResult['status'] {
    if (timeoutTriggered) return 'time_limit_exceeded';
    if (exitCode !== 0) return 'runtime_error';
    return actualOutput === expectedOutput ? 'success' : 'wrong_answer';
  }
}
