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

export class CppExecutor implements LanguageExecutor {
  readonly language = 'cpp';
  private readonly image = 'executor-cpp:latest';

  constructor(
    private readonly dockerRunner: DockerRunner = new DockerRunner()
  ) {}

  async execute(input: ExecutorInput): Promise<ExecutorOutput> {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cpp-exec-'));
    const testCaseResults: TestCaseResult[] = [];
    let totalRuntimeMs = 0;

    try {
      const codePath = path.join(tmpDir, 'solution.cpp');
      await fs.writeFile(codePath, input.code, 'utf8');

      for (const testCase of input.testCases) {
        const start = Date.now();
        const runOutput = await this.dockerRunner.run({
          image: this.image,
          command: [
            'sh',
            '-c',
            'g++ -O2 -std=c++20 /workspace/solution.cpp -o /tmp/solution && /tmp/solution',
          ],
          tmpDir,
          timeoutMs: input.timeoutMs,
          memoryMb: input.memoryMb,
          stdin: testCase.input,
          networkDisabled: true,
          readOnly: true,
          pidsLimit: 64,
          user: 'sandbox',
          dropPrivileges: true,
          cpus: 1,
        });

        const runtimeMs = runOutput.executionTimeMs ?? Date.now() - start;
        totalRuntimeMs += runtimeMs;

        if (
          !runOutput.timeoutTriggered &&
          runOutput.exitCode !== 0 &&
          runOutput.stderr.includes('error:') &&
          !runOutput.stderr.includes('Segmentation fault')
        ) {
          return {
            testCaseResults: [],
            totalRuntimeMs,
            peakMemoryMb: 0,
            compileError: runOutput.stderr.trim(),
          };
        }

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
