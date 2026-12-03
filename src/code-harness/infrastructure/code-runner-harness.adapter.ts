import type {
  HarnessRunner,
  ExecutionOutput,
  HarnessLanguage,
} from '../domain/types';

/** Structural subset of API-030 CodeRunner; compatible with its PR #120 port. */
export interface CodeExecutionPort {
  run(input: {
    language: string;
    files: Array<{ name?: string; content: string }>;
    stdin?: string;
    args?: string[];
    limits?: {
      compileTimeoutMs?: number;
      runTimeoutMs?: number;
      memoryLimitBytes?: number;
      maxOutputSize?: number;
    };
  }): Promise<{
    status:
      | 'success'
      | 'compile_error'
      | 'runtime_error'
      | 'time_limit_exceeded'
      | 'memory_limit_exceeded'
      | 'output_limit_exceeded';
    run: {
      stdout: string;
      stderr: string;
      code: number | null;
      signal: string | null;
    };
    compile?: {
      stdout: string;
      stderr: string;
      code: number | null;
      signal: string | null;
    };
  }>;
}

/** Delegates isolation, bounded streaming and runtime selection to API-030. */
export class CodeRunnerHarnessAdapter implements HarnessRunner {
  constructor(private readonly runner: CodeExecutionPort) {}

  async execute(request: {
    language: HarnessLanguage;
    source: string;
    stdin: string;
    maxOutputBytes: number;
  }): Promise<ExecutionOutput> {
    const result = await this.runner.run({
      language: request.language,
      files: [
        {
          name:
            request.language === 'javascript' ? 'solution.cjs' : 'solution.py',
          content: request.source,
        },
      ],
      stdin: request.stdin,
      args: [],
      limits: {
        compileTimeoutMs: 10000,
        runTimeoutMs: 2000,
        memoryLimitBytes: 128 * 1024 * 1024,
        maxOutputSize: request.maxOutputBytes,
      },
    });
    // Never upgrade a failed or incomplete runner result to success.
    const failed = result.status !== 'success' || result.run.signal !== null;
    return {
      stdout: result.run.stdout,
      stderr: result.run.stderr,
      exitCode: failed ? result.run.code || 1 : (result.run.code ?? 1),
      timedOut: result.status === 'time_limit_exceeded',
      compileError: result.status === 'compile_error',
      outputLimitExceeded: result.status === 'output_limit_exceeded',
    };
  }
}
