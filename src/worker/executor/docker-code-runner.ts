import { randomUUID } from 'crypto';
import { CppExecutor } from './cpp/cpp.executor';
import { DockerRunner } from './docker.runner';
import {
  ExecutorInput,
  ExecutorOutput,
  LanguageExecutor,
  TestCase,
} from './executor.interface';
import { JavaScriptExecutor } from './javascript/javascript.executor';
import { PythonExecutor } from './python/python.executor';

export interface CodeRunRequest {
  language: string;
  code: string;
  submissionId?: string;
  testCases?: TestCase[];
  stdin?: string;
  expectedOutput?: string;
  timeoutMs?: number;
  memoryMb?: number;
}

export interface CodeRunner {
  run(request: CodeRunRequest): Promise<ExecutorOutput>;
}

export class UnsupportedLanguageError extends Error {
  constructor(language: string) {
    super(`Unsupported language: ${language}`);
    this.name = 'UnsupportedLanguageError';
  }
}

export class DockerCodeRunner implements CodeRunner {
  private readonly executors: Record<string, LanguageExecutor>;
  private readonly defaultTimeoutMs: number;
  private readonly defaultMemoryMb: number;

  constructor(
    dockerRunner: DockerRunner = new DockerRunner(),
    options?: {
      defaultTimeoutMs?: number;
      defaultMemoryMb?: number;
      executors?: Record<string, LanguageExecutor>;
    }
  ) {
    this.defaultTimeoutMs = options?.defaultTimeoutMs ?? 5000;
    this.defaultMemoryMb = options?.defaultMemoryMb ?? 256;

    const pythonExecutor = new PythonExecutor(dockerRunner);
    const jsExecutor = new JavaScriptExecutor(dockerRunner);
    const cppExecutor = new CppExecutor(dockerRunner);

    this.executors = options?.executors ?? {
      python: pythonExecutor,
      py: pythonExecutor,
      javascript: jsExecutor,
      js: jsExecutor,
      node: jsExecutor,
      cpp: cppExecutor,
      'c++': cppExecutor,
    };
  }

  async run(request: CodeRunRequest): Promise<ExecutorOutput> {
    const normalizedLang = request.language.trim().toLowerCase();
    const executor = this.executors[normalizedLang];

    if (!executor) {
      throw new UnsupportedLanguageError(request.language);
    }

    const testCases: TestCase[] =
      request.testCases && request.testCases.length > 0
        ? request.testCases
        : [
            {
              id: 'tc-1',
              input: request.stdin ?? '',
              expectedOutput: request.expectedOutput ?? '',
            },
          ];

    const input: ExecutorInput = {
      submissionId: request.submissionId ?? randomUUID(),
      code: request.code,
      timeoutMs: request.timeoutMs ?? this.defaultTimeoutMs,
      memoryMb: request.memoryMb ?? this.defaultMemoryMb,
      testCases,
    };

    return executor.execute(input);
  }
}
