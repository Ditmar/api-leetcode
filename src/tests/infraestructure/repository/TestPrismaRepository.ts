import type { PrismaClient, Prisma } from '@prisma/client';
import {
  TestRepository,
  GetTestsParams,
  GetTestsResult,
  TestListItem,
  AnswerInput,
  SessionWithRelations,
  SubmittedTest,
  TestHistoryEntry,
  WritableSession,
} from '../../domain/repositories/TestRepository';
import { Test } from '../../domain/entities/Test';
import { TestSession } from '../../domain/entities/TestSession';
import { TestSessionError } from '../../domain/entities/TestSessionError';
import { Question } from '../../domain/entities/Question';
import { splitProgrammingData } from '../../domain/entities/ProgrammingData';

export class TestPrismaRepository implements TestRepository {
  constructor(private prisma: PrismaClient) {}

  async getActiveSession(testId: string, userId: string, now: Date) {
    const session = await this.prisma.testSession.findFirst({
      where: {
        testId,
        userId,
        isActive: true,
        expiresAt: { gt: now },
        submission: null,
      },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      include: {
        answers: {
          where: { question: { testId } },
          select: {
            questionId: true,
            selectedOptions: true,
            code: true,
            language: true,
          },
          orderBy: { questionId: 'asc' },
        },
      },
    });

    if (!session) return null;

    return {
      ...session,
      answers: session.answers.map(answer => this.toAnswerInput(answer)),
    };
  }

  async withWritableSession<T>(
    {
      testId,
      sessionId,
      userId,
    }: { testId: string; sessionId: string; userId: string },
    operation: (session: WritableSession) => Promise<T>
  ): Promise<T> {
    return this.prisma.$transaction(
      async tx => {
        // Serialize answer writes and submission for the same session.
        const [locked] = await tx.$queryRaw<
          Array<{ isActive: boolean; expiresAt: Date }>
        >`
        SELECT is_active AS "isActive", expires_at AS "expiresAt"
        FROM test_sessions
        WHERE id = ${sessionId} AND test_id = ${testId} AND user_id = ${userId}
        FOR UPDATE
      `;

        if (!locked) {
          throw new TestSessionError('NOT_FOUND', 'Session not found');
        }

        const submission = await tx.submission.findUnique({
          where: { sessionId },
          select: { id: true },
        });

        if (submission || !locked.isActive) {
          throw new TestSessionError('CLOSED', 'Session is already closed');
        }

        const assertNotExpired = () => {
          if (locked.expiresAt.getTime() <= Date.now()) {
            throw new TestSessionError('EXPIRED', 'Session has expired');
          }
        };

        assertNotExpired();

        return operation({
          getQuestions: () => this.getQuestionsByTestId(testId, tx),

          getAnswers: async () => {
            const answers = await tx.answer.findMany({
              where: { sessionId, question: { testId } },
              select: {
                questionId: true,
                selectedOptions: true,
                code: true,
                language: true,
              },
            });

            return answers.map(answer => this.toAnswerInput(answer));
          },

          saveAnswers: async answers => {
            assertNotExpired();

            for (const answer of answers) {
              const values = {
                selectedOptions: answer.selectedOptions,
                code: answer.code ?? null,
                language: answer.language ?? null,
                isCorrect: answer.isCorrect ?? null,
                points: answer.points ?? null,
                answeredAt: new Date(),
              };

              await tx.answer.upsert({
                where: {
                  sessionId_questionId: {
                    sessionId,
                    questionId: answer.questionId,
                  },
                },
                create: {
                  sessionId,
                  questionId: answer.questionId,
                  ...values,
                },
                update: values,
              });
            }
          },

          complete: async data => {
            const created = await tx.submission.create({
              data: {
                testId,
                sessionId,
                userId,
                score: data.score,
                maxScore: data.maxScore,
                breakdown: data.breakdown as Prisma.InputJsonArray,
              },
            });

            await tx.testSession.update({
              where: { id: sessionId },
              data: { isActive: false },
            });

            return { ...created, breakdown: data.breakdown };
          },
        });
      },
      { isolationLevel: 'ReadCommitted' }
    );
  }

  private toAnswerInput(answer: {
    questionId: string;
    selectedOptions: string[];
    code: string | null;
    language: string | null;
  }): AnswerInput {
    return {
      questionId: answer.questionId,
      selectedOptions: answer.selectedOptions,
      code: answer.code ?? undefined,
      language: answer.language ?? undefined,
    };
  }

  async getOwnedSubmission(
    submissionId: string,
    userId: string
  ): Promise<SubmittedTest | null> {
    const submission = await this.prisma.submission.findUnique({
      where: { id: submissionId, userId, session: { userId } },
      select: {
        id: true,
        score: true,
        maxScore: true,
        submittedAt: true,
        test: {
          select: {
            id: true,
            name: true,
            questions: {
              orderBy: [{ order: 'asc' }, { id: 'asc' }],
              select: {
                id: true,
                type: true,
                text: true,
                points: true,
                options: true,
                correctAnswer: true,
              },
            },
          },
        },
        session: {
          select: {
            answers: {
              select: {
                questionId: true,
                selectedOptions: true,
                code: true,
                language: true,
                isCorrect: true,
                points: true,
              },
            },
          },
        },
      },
    });

    if (!submission) return null;

    const { test, session, ...result } = submission;

    return {
      ...result,
      test: { id: test.id, name: test.name },
      questions: test.questions,
      answers: session.answers,
    };
  }

  async getSubmissionHistory(
    userId: string,
    page: number,
    limit: number
  ): Promise<{ entries: TestHistoryEntry[]; total: number }> {
    const where = { userId, session: { userId } };

    const [entries, total] = await this.prisma.$transaction(
      [
        this.prisma.submission.findMany({
          where,
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true,
            test: { select: { id: true, name: true } },
            score: true,
            maxScore: true,
            submittedAt: true,
          },
        }),
        this.prisma.submission.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' }
    );

    return { entries, total };
  }

  async getAll(params: GetTestsParams): Promise<GetTestsResult> {
    const skip = (params.page - 1) * params.limit;

    const where: Prisma.TestWhereInput = {
      isActive: true,
    };

    if (params.search) {
      where.OR = [
        {
          name: {
            contains: params.search,
            mode: 'insensitive',
          },
        },
        {
          description: {
            contains: params.search,
            mode: 'insensitive',
          },
        },
      ];
    }

    if (params.companyId) {
      where.companyId = params.companyId;
    }

    if (params.difficulty) {
      where.difficulty = params.difficulty;
    }

    let orderBy: Prisma.TestOrderByWithRelationInput = {
      createdAt: 'desc',
    };

    if (params.orderBy) {
      switch (params.orderBy) {
        case 'name':
          orderBy = { name: 'asc' };
          break;

        case 'difficulty':
          orderBy = { difficulty: 'asc' };
          break;

        case 'duration':
          orderBy = { duration: 'asc' };
          break;

        default:
          orderBy = { createdAt: 'desc' };
      }
    }

    const [data, total] = await Promise.all([
      this.prisma.test.findMany({
        where,
        skip,
        take: params.limit,
        orderBy,
        include: {
          company: {
            select: {
              id: true,
              name: true,
              logo: true,
            },
          },
          _count: {
            select: {
              questions: true,
            },
          },
        },
      }),

      this.prisma.test.count({ where }),
    ]);

    const questionCounts = await this.prisma.question.groupBy({
      by: ['testId', 'type'],
      where: {
        testId: {
          in: data.map(test => test.id),
        },
      },
      _count: {
        _all: true,
      },
    });

    const countsByTest = new Map<
      string,
      {
        mcq: number;
        programming: number;
      }
    >();

    for (const question of questionCounts) {
      const counts = countsByTest.get(question.testId) ?? {
        mcq: 0,
        programming: 0,
      };

      if (question.type === 'MCQ') {
        counts.mcq = question._count._all;
      }

      if (question.type === 'PROGRAMMING') {
        counts.programming = question._count._all;
      }

      countsByTest.set(question.testId, counts);
    }

    const totalPages = Math.ceil(total / params.limit);

    const mappedData: TestListItem[] = data.map(test => {
      const counts = countsByTest.get(test.id) ?? {
        mcq: 0,
        programming: 0,
      };

      return {
        id: test.id,
        name: test.name,
        description: test.description,
        companyId: test.companyId,
        difficulty: test.difficulty,
        duration: test.duration,
        isActive: test.isActive,
        createdAt: test.createdAt,
        updatedAt: test.updatedAt,
        company: test.company,
        totalQuestions: test._count.questions,
        questionsByType: {
          mcq: counts.mcq,
          programming: counts.programming,
        },
      };
    });

    return {
      data: mappedData,
      total,
      page: params.page,
      limit: params.limit,
      totalPages,
    };
  }

  async getById(id: string): Promise<Test | null> {
    const test = await this.prisma.test.findUnique({
      where: { id },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            logo: true,
          },
        },
        questions: {
          select: {
            id: true,
            type: true,
            difficulty: true,
            points: true,
          },
        },
      },
    });

    if (!test) return null;

    return {
      id: test.id,
      name: test.name,
      description: test.description,
      companyId: test.companyId,
      difficulty: test.difficulty,
      duration: test.duration,
      isActive: test.isActive,
      createdAt: test.createdAt,
      updatedAt: test.updatedAt,
      company: test.company,
      questions: test.questions,
    };
  }

  async createSession(
    testId: string,
    userId: string,
    expiresAt: Date
  ): Promise<TestSession> {
    const session = await this.prisma.testSession.create({
      data: {
        testId,
        userId,
        expiresAt,
        isActive: true,
      },
    });

    return {
      id: session.id,
      testId: session.testId,
      userId: session.userId,
      startedAt: session.startedAt,
      expiresAt: session.expiresAt,
      isActive: session.isActive,
    };
  }

  async getQuestionsByTestId(
    testId: string,
    db: Prisma.TransactionClient = this.prisma
  ): Promise<Question[]> {
    const questions = await db.question.findMany({
      where: { testId },
      orderBy: { order: 'asc' },
    });

    return questions.map(q => {
      const programming = q.programmingData
        ? splitProgrammingData(q.programmingData)
        : null;

      return {
        id: q.id,
        testId: q.testId,
        type: q.type as 'MCQ' | 'PROGRAMMING',
        text: q.text,
        difficulty: q.difficulty as 'EASY' | 'MEDIUM' | 'HARD',
        points: q.points,
        timeLimit: q.timeLimit,
        options: q.options as Record<string, unknown> | null,
        selectionMode: q.selectionMode,
        correctAnswer: q.correctAnswer as string[] | null,
        programmingPublic: programming?.publicData ?? null,
        programmingPrivate: programming?.privateData ?? null,
        order: q.order,
        createdAt: q.createdAt,
        updatedAt: q.updatedAt,
      };
    });
  }

  async getSessionById(
    sessionId: string
  ): Promise<SessionWithRelations | null> {
    const session = await this.prisma.testSession.findUnique({
      where: { id: sessionId },
      include: {
        test: true,
        submission: { select: { id: true } },
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });

    if (!session) return null;

    return {
      id: session.id,
      testId: session.testId,
      userId: session.userId,
      startedAt: session.startedAt,
      expiresAt: session.expiresAt,
      isActive: session.isActive && !session.submission,
      test: session.test,
      user: session.user,
    };
  }
}
