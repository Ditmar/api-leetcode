import { PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { ExecutorInput } from '../../src/worker/executor/executor.interface';
import { LocalPythonExecutionService } from '../../src/submissions/infrastructure/services/local-python-execution.service';

describe('LocalPythonExecutionService', () => {
  it.each([
    { mode: 'run', expectedCaseCount: 1 },
    { mode: 'submit', expectedCaseCount: 2 },
  ] as const)(
    'executes visible cases for $mode mode and persists the final status',
    async ({ mode, expectedCaseCount }) => {
      const testCases = [
        {
          id: 'visible-case',
          problemId: 'problem-1',
          input: '2 3',
          expectedOutput: '5',
          explanation: null,
          isExample: true,
          order: 1,
        },
        {
          id: 'hidden-case',
          problemId: 'problem-1',
          input: '-9 4',
          expectedOutput: '-5',
          explanation: null,
          isExample: false,
          order: 2,
        },
      ];
      const submission = {
        id: 'submission-1',
        problemId: 'problem-1',
        userId: 'user-1',
        language: 'python',
        code: 'print(5)',
        mode,
        status: 'pending',
        runtimeMs: null as number | null,
        memoryMb: null as number | null,
        score: null as number | null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        problem: { testCases },
      };
      let savedExecutionResult: {
        testCaseResults: unknown;
      } | null = null;
      const executor = {
        language: 'python',
        execute: vi.fn(async (input: ExecutorInput) => ({
          testCaseResults: input.testCases.map(testCase => ({
            testCaseId: testCase.id,
            passed: true,
            input: testCase.input,
            expectedOutput: testCase.expectedOutput,
            actualOutput: testCase.expectedOutput,
            runtimeMs: 4,
            status: 'success' as const,
          })),
          totalRuntimeMs: input.testCases.length * 4,
          peakMemoryMb: 16,
        })),
      };
      const transaction = {
        problemSubmission: {
          update: async ({ data }: { data: Partial<typeof submission> }) => {
            Object.assign(submission, data);
            return submission;
          },
        },
        executionResult: {
          upsert: async ({
            create,
            update,
          }: {
            create: { testCaseResults: unknown };
            update: { testCaseResults: unknown };
          }) => {
            savedExecutionResult = create ?? update;
            return savedExecutionResult;
          },
        },
        problem: { update: async () => ({}) },
      };
      type TestTransaction = typeof transaction;
      const prisma = {
        problem: {
          findFirst: async () => ({ testCases }),
        },
        problemSubmission: {
          count: async () => 0,
          create: async ({ data }: { data: { id: string } }) => {
            submission.id = data.id;
            return submission;
          },
          findUnique: async () => submission,
          update: async ({ data }: { data: Partial<typeof submission> }) => {
            Object.assign(submission, data);
            return submission;
          },
        },
        $transaction: async (
          callback: (transaction: TestTransaction) => Promise<unknown>
        ) => callback(transaction),
      } as unknown as PrismaClient;
      const service = new LocalPythonExecutionService(prisma, executor);

      const queued =
        mode === 'run'
          ? await service.run({
              problemId: 'problem-1',
              language: 'python',
              code: 'print(5)',
              userId: 'user-1',
            })
          : await service.submit({
              problemId: 'problem-1',
              language: 'python',
              code: 'print(5)',
              userId: 'user-1',
            });

      expect(queued).toEqual({
        submissionId: submission.id,
        status: 'pending',
      });
      await vi.waitFor(() => expect(executor.execute).toHaveBeenCalledTimes(1));
      expect(executor.execute.mock.calls[0]![0].testCases).toHaveLength(
        expectedCaseCount
      );
      await vi.waitFor(() => expect(submission.status).toBe('accepted'));
      expect(submission.score).toBe(100);
      expect(savedExecutionResult).not.toBeNull();
    }
  );

  it('redacts hidden testcase inputs and outputs when polling', async () => {
    const findFirst = vi.fn().mockResolvedValue({
      id: 'submission-1',
      problemId: 'problem-1',
      language: 'python',
      mode: 'submit',
      status: 'wrong_answer',
      runtimeMs: 8,
      memoryMb: 0,
      score: 50,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      problem: {
        testCases: [
          { id: 'visible-case', isExample: true },
          { id: 'hidden-case', isExample: false },
        ],
      },
      executionResult: {
        compileError: null,
        testCaseResults: [
          {
            testCaseId: 'visible-case',
            passed: true,
            input: 'visible input',
            expectedOutput: 'visible expected',
            actualOutput: 'visible actual',
            runtimeMs: 3,
            status: 'success',
          },
          {
            testCaseId: 'hidden-case',
            passed: false,
            input: 'secret input',
            expectedOutput: 'secret expected',
            actualOutput: 'secret actual',
            runtimeMs: 5,
            status: 'wrong_answer',
          },
        ],
      },
    });
    const prisma = {
      problemSubmission: { findFirst },
    } as unknown as PrismaClient;
    const executor = {
      language: 'python',
      execute: vi.fn(),
    };
    const service = new LocalPythonExecutionService(prisma, executor);

    const submission = await service.getById('submission-1', 'user-1');

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'submission-1', userId: 'user-1' },
      })
    );
    expect(JSON.stringify(submission)).not.toContain('secret');
    expect(submission).toMatchObject({
      submissionId: 'submission-1',
      result: {
        testCaseResults: [
          {
            testCaseId: 'visible-case',
            input: 'visible input',
            expectedOutput: 'visible expected',
            actualOutput: 'visible actual',
          },
          {
            testCaseId: 'hidden-case',
            passed: false,
            status: 'wrong_answer',
            runtimeMs: 5,
          },
        ],
      },
    });
  });
});
