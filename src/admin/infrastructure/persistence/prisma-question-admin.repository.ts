import { Prisma, type PrismaClient, type Question } from '@prisma/client';
import type {
  AdminQuestion,
  Difficulty,
  McqOption,
  ProgrammingDataInput,
  QuestionAdminRepository,
  QuestionInput,
} from '../../domain/admin-content';

const toQuestion = (row: Question): AdminQuestion => ({
  id: row.id,
  testId: row.testId,
  type: row.type as AdminQuestion['type'],
  text: row.text,
  difficulty: row.difficulty as Difficulty,
  points: row.points,
  timeLimit: row.timeLimit,
  order: row.order,
  selectionMode: row.selectionMode,
  options: (row.options as McqOption[] | null) ?? null,
  correctAnswer: (row.correctAnswer as string[] | null) ?? null,
  programmingData: (row.programmingData as ProgrammingDataInput | null) ?? null,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

/**
 * Every column of a question, so a replace also clears the fields of the other
 * type (an MCQ turned into PROGRAMMING loses its options, and the opposite).
 */
const columns = (input: QuestionInput) => {
  const common = {
    type: input.type,
    text: input.text,
    difficulty: input.difficulty,
    points: input.points,
    timeLimit: input.timeLimit,
    order: input.order,
  };
  if (input.type === 'MCQ') {
    return {
      ...common,
      selectionMode: input.selectionMode,
      options: input.options as unknown as Prisma.InputJsonValue,
      correctAnswer: input.correctAnswer,
      programmingData: Prisma.JsonNull,
    };
  }
  return {
    ...common,
    selectionMode: null,
    options: Prisma.JsonNull,
    correctAnswer: Prisma.JsonNull,
    programmingData: input.programmingData as unknown as Prisma.InputJsonValue,
  };
};

export class PrismaQuestionAdminRepository implements QuestionAdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listByTest(testId: string): Promise<AdminQuestion[]> {
    const rows = await this.prisma.question.findMany({
      where: { testId },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toQuestion);
  }

  async findById(
    testId: string,
    questionId: string
  ): Promise<AdminQuestion | null> {
    const row = await this.prisma.question.findFirst({
      where: { id: questionId, testId },
    });
    return row ? toQuestion(row) : null;
  }

  async nextOrder(testId: string): Promise<number> {
    const { _max } = await this.prisma.question.aggregate({
      where: { testId },
      _max: { order: true },
    });
    return (_max.order ?? 0) + 1;
  }

  async create(testId: string, input: QuestionInput): Promise<AdminQuestion> {
    return toQuestion(
      await this.prisma.question.create({
        data: { testId, ...columns(input) },
      })
    );
  }

  async replace(
    questionId: string,
    input: QuestionInput
  ): Promise<AdminQuestion> {
    return toQuestion(
      await this.prisma.question.update({
        where: { id: questionId },
        data: columns(input),
      })
    );
  }

  async delete(questionId: string): Promise<void> {
    await this.prisma.question.delete({ where: { id: questionId } });
  }
}
