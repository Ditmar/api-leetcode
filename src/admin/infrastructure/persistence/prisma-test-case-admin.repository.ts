import { Prisma, type PrismaClient, type TestCase } from '@prisma/client';
import type {
  AdminTestCase,
  JsonValue,
  TestCaseAdminRepository,
  TestCaseInput,
} from '../../domain/admin-content';

const toTestCase = (row: TestCase): AdminTestCase => ({
  id: row.id,
  problemId: row.problemId,
  input: row.input as JsonValue[],
  expectedOutput: row.expectedOutput as JsonValue,
  explanation: row.explanation,
  isExample: row.isExample,
  isHidden: row.isHidden,
  order: row.order,
});

/** JSON `null` is a valid expected output; Prisma writes it as `JsonNull`. */
const columns = (input: TestCaseInput) => ({
  input: input.input as Prisma.InputJsonValue,
  expectedOutput:
    input.expectedOutput === null
      ? Prisma.JsonNull
      : (input.expectedOutput as Prisma.InputJsonValue),
  explanation: input.explanation,
  isExample: input.isExample,
  isHidden: input.isHidden,
  order: input.order,
});

export class PrismaTestCaseAdminRepository implements TestCaseAdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async problemExists(problemId: string): Promise<boolean> {
    const found = await this.prisma.problem.findUnique({
      where: { id: problemId },
      select: { id: true },
    });
    return found !== null;
  }

  async listByProblem(problemId: string): Promise<AdminTestCase[]> {
    // Same order as the judge.
    const rows = await this.prisma.testCase.findMany({
      where: { problemId },
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toTestCase);
  }

  async findById(
    problemId: string,
    testCaseId: string
  ): Promise<AdminTestCase | null> {
    const row = await this.prisma.testCase.findFirst({
      where: { id: testCaseId, problemId },
    });
    return row ? toTestCase(row) : null;
  }

  async create(
    problemId: string,
    input: TestCaseInput
  ): Promise<AdminTestCase> {
    return toTestCase(
      await this.prisma.testCase.create({
        data: { problemId, ...columns(input) },
      })
    );
  }

  async replace(
    testCaseId: string,
    input: TestCaseInput
  ): Promise<AdminTestCase> {
    return toTestCase(
      await this.prisma.testCase.update({
        where: { id: testCaseId },
        data: columns(input),
      })
    );
  }

  async delete(testCaseId: string): Promise<void> {
    await this.prisma.testCase.delete({ where: { id: testCaseId } });
  }
}
