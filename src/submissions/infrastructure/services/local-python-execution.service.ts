import { Prisma, PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import logger from '@logger';
import type { LanguageExecutor } from '../../../worker/executor/executor.interface';

type SubmissionMode = 'run' | 'submit';
type FinalStatus =
  | 'accepted'
  | 'wrong_answer'
  | 'runtime_error'
  | 'time_limit_exceeded'
  | 'compile_error'
  | 'system_error';

export class SubmissionRequestError extends Error {
  constructor(
    message: string,
    public readonly statusCode: 400 | 404 | 429 | 503
  ) {
    super(message);
    this.name = 'SubmissionRequestError';
  }
}

export class LocalPythonExecutionService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly executor: LanguageExecutor,
    private readonly timeoutMs = 3000,
    private readonly memoryMb = 128
  ) {}

  run(input: {
    problemId: string;
    language: string;
    code: string;
    userId: string;
  }): Promise<{ submissionId: string; status: 'pending' }> {
    return this.enqueue(input, 'run');
  }

  submit(input: {
    problemId: string;
    language: string;
    code: string;
    userId: string;
  }): Promise<{ submissionId: string; status: 'pending' }> {
    return this.enqueue(input, 'submit');
  }

  async getById(
    submissionId: string,
    userId: string
  ): Promise<Record<string, unknown> | null> {
    const submission = await this.prisma.problemSubmission.findFirst({
      where: { id: submissionId, userId },
      include: {
        executionResult: true,
        problem: {
          select: {
            testCases: {
              select: { id: true, isExample: true },
            },
          },
        },
      },
    });

    if (!submission) return null;

    const visibleTestCaseIds = new Set(
      submission.problem.testCases
        .filter(testCase => testCase.isExample)
        .map(testCase => testCase.id)
    );

    return {
      submissionId: submission.id,
      problemId: submission.problemId,
      language: submission.language,
      mode: submission.mode,
      status: submission.status,
      runtimeMs: submission.runtimeMs,
      memoryMb: submission.memoryMb,
      score: submission.score,
      createdAt: submission.createdAt,
      result: submission.executionResult
        ? {
            compileError: submission.executionResult.compileError,
            testCaseResults: this.redactHiddenResults(
              submission.executionResult.testCaseResults,
              visibleTestCaseIds
            ),
          }
        : null,
    };
  }

  private async enqueue(
    input: {
      problemId: string;
      language: string;
      code: string;
      userId: string;
    },
    mode: SubmissionMode
  ): Promise<{ submissionId: string; status: 'pending' }> {
    if (process.env.NODE_ENV === 'production') {
      throw new SubmissionRequestError(
        'Local Docker execution is unavailable in production',
        503
      );
    }

    if (input.language !== this.executor.language) {
      throw new SubmissionRequestError(
        `Unsupported language "${input.language}". Supported language: ${this.executor.language}`,
        400
      );
    }

    const problem = await this.prisma.problem.findFirst({
      where: { id: input.problemId, isActive: true },
      include: {
        testCases: {
          orderBy: { order: 'asc' },
        },
      },
    });

    if (!problem) {
      throw new SubmissionRequestError('Problem not found', 404);
    }

    const testCases =
      mode === 'run'
        ? problem.testCases.filter(testCase => testCase.isExample)
        : problem.testCases;

    if (testCases.length === 0) {
      throw new SubmissionRequestError(
        'Problem has no test cases for this operation',
        400
      );
    }

    const pendingCount = await this.prisma.problemSubmission.count({
      where: {
        userId: input.userId,
        status: { in: ['pending', 'running'] },
      },
    });
    if (pendingCount >= 3) {
      throw new SubmissionRequestError(
        'Too many code executions are already pending',
        429
      );
    }

    const submissionId = uuidv4();
    await this.prisma.problemSubmission.create({
      data: {
        id: submissionId,
        problemId: input.problemId,
        userId: input.userId,
        language: input.language,
        code: input.code,
        mode,
        status: 'pending',
      },
    });

    setImmediate(() => {
      void this.process(submissionId);
    });

    return { submissionId, status: 'pending' };
  }

  private async process(submissionId: string): Promise<void> {
    try {
      const submission = await this.prisma.problemSubmission.findUnique({
        where: { id: submissionId },
        include: {
          problem: {
            include: {
              testCases: {
                orderBy: { order: 'asc' },
              },
            },
          },
        },
      });

      if (!submission || submission.status !== 'pending') return;

      await this.prisma.problemSubmission.update({
        where: { id: submissionId },
        data: { status: 'running' },
      });

      const testCases =
        submission.mode === 'run'
          ? submission.problem.testCases.filter(testCase => testCase.isExample)
          : submission.problem.testCases;
      const output = await this.executor.execute({
        submissionId,
        code: submission.code,
        timeoutMs: this.timeoutMs,
        memoryMb: this.memoryMb,
        testCases: testCases.map(testCase => ({
          id: testCase.id,
          input: testCase.input,
          expectedOutput: testCase.expectedOutput,
        })),
      });

      const status = this.getFinalStatus(output);
      const passedCount = output.testCaseResults.filter(
        result => result.passed
      ).length;
      const score =
        output.testCaseResults.length === 0
          ? 0
          : (passedCount / output.testCaseResults.length) * 100;
      const persistedResults: Prisma.InputJsonValue =
        output.testCaseResults.map(result => ({
          testCaseId: result.testCaseId,
          passed: result.passed,
          input: result.input,
          expectedOutput: result.expectedOutput,
          actualOutput: result.actualOutput,
          runtimeMs: result.runtimeMs,
          status: result.status ?? null,
        }));

      await this.prisma.$transaction(async transaction => {
        await transaction.problemSubmission.update({
          where: { id: submissionId },
          data: {
            status,
            runtimeMs: output.totalRuntimeMs,
            memoryMb: output.peakMemoryMb || null,
            score,
          },
        });
        await transaction.executionResult.upsert({
          where: { problemSubmissionId: submissionId },
          create: {
            problemSubmissionId: submissionId,
            compileError: output.compileError ?? null,
            testCaseResults: persistedResults,
          },
          update: {
            compileError: output.compileError ?? null,
            testCaseResults: persistedResults,
          },
        });

        if (submission.mode === 'submit') {
          await transaction.problem.update({
            where: { id: submission.problemId },
            data: {
              submissionCount: { increment: 1 },
              acceptedCount: { increment: status === 'accepted' ? 1 : 0 },
            },
          });
        }
      });
    } catch (error) {
      logger.error(
        { error, submissionId },
        'Local code execution failed; marking submission as a system error'
      );
      try {
        await this.prisma.$transaction(async transaction => {
          await transaction.problemSubmission.update({
            where: { id: submissionId },
            data: { status: 'system_error' },
          });
          await transaction.executionResult.upsert({
            where: { problemSubmissionId: submissionId },
            create: {
              problemSubmissionId: submissionId,
              compileError: null,
              testCaseResults: [],
            },
            update: {
              compileError: null,
              testCaseResults: [],
            },
          });
        });
      } catch (persistenceError) {
        logger.error(
          { error: persistenceError, submissionId },
          'Failed to persist the local execution system error'
        );
      }
    }
  }

  private getFinalStatus(output: {
    compileError?: string;
    testCaseResults: { passed: boolean; status?: string }[];
  }): FinalStatus {
    if (output.compileError) return 'compile_error';
    if (
      output.testCaseResults.some(result => result.status === 'runtime_error')
    ) {
      return 'runtime_error';
    }
    if (
      output.testCaseResults.some(
        result => result.status === 'time_limit_exceeded'
      )
    ) {
      return 'time_limit_exceeded';
    }
    return output.testCaseResults.every(result => result.passed)
      ? 'accepted'
      : 'wrong_answer';
  }

  private redactHiddenResults(
    value: Prisma.JsonValue,
    visibleTestCaseIds: Set<string>
  ): Prisma.JsonArray {
    if (!Array.isArray(value)) return [];

    return value.flatMap(result => {
      if (
        typeof result !== 'object' ||
        result === null ||
        Array.isArray(result)
      ) {
        return [];
      }

      const resultObject = result as Prisma.JsonObject;
      const testCaseId = resultObject.testCaseId;
      if (typeof testCaseId !== 'string') return [];
      if (visibleTestCaseIds.has(testCaseId)) return [resultObject];

      return [
        {
          testCaseId,
          passed:
            typeof resultObject.passed === 'boolean'
              ? resultObject.passed
              : false,
          status:
            typeof resultObject.status === 'string'
              ? resultObject.status
              : null,
          runtimeMs:
            typeof resultObject.runtimeMs === 'number'
              ? resultObject.runtimeMs
              : null,
        },
      ];
    });
  }
}
