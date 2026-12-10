import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { config } from '@config';

import type { Prisma, PrismaClient, Role } from '@prisma/client';

/**
 * Factories: each test creates only the rows it needs (API-024 allows factories
 * until the seed of API-027 exists). Every value can be overridden.
 */

export const DEFAULT_PASSWORD = 'Password123!';

export interface TestUser {
  id: string;
  email: string;
  name: string;
  password: string;
  role: Role;
  /** Valid access token for `Authorization: Bearer <token>`. */
  token: string;
}

export async function createUser(
  prisma: PrismaClient,
  overrides: Partial<{
    email: string;
    name: string;
    password: string;
    role: Role;
  }> = {}
): Promise<TestUser> {
  const password = overrides.password ?? DEFAULT_PASSWORD;
  const user = await prisma.user.create({
    data: {
      email: overrides.email ?? `user-${randomUUID()}@test.dev`,
      name: overrides.name ?? 'Test User',
      // Low cost: the hash format is the same, the tests are faster.
      password: await bcrypt.hash(password, 4),
      role: overrides.role ?? 'USER',
    },
  });

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    password,
    role: user.role,
    token: signAccessToken(user.id, user.email, {}, user.role),
  };
}

/** Same payload and algorithm as `AuthLogin`. */
export function signAccessToken(
  id: string,
  email: string,
  options: jwt.SignOptions = {},
  role: Role = 'USER'
): string {
  return jwt.sign({ id, email, role }, config.JWT.secret, {
    algorithm: 'HS256',
    expiresIn: 3600,
    ...options,
  });
}

export const bearer = (user: Pick<TestUser, 'token'>) => `Bearer ${user.token}`;

export function createCourse(
  prisma: PrismaClient,
  data: Partial<Prisma.CourseCreateInput> = {}
) {
  return prisma.course.create({
    data: {
      title: 'Algorithms 101',
      description: 'Learn the basics of algorithms.',
      ...data,
    },
  });
}

export function createCompany(prisma: PrismaClient, name = 'Acme') {
  return prisma.company.create({ data: { name } });
}

/** A test with one MCQ question (correct answer "B") and one programming question. */
export async function createTestWithQuestions(
  prisma: PrismaClient,
  data: Partial<Prisma.TestUncheckedCreateInput> = {}
) {
  const test = await prisma.test.create({
    data: {
      name: 'Frontend interview',
      description: 'A short timed test.',
      difficulty: 'EASY',
      duration: 30,
      ...data,
    },
  });

  const mcq = await prisma.question.create({
    data: {
      testId: test.id,
      type: 'MCQ',
      selectionMode: 'SINGLE',
      text: 'What is 1 + 1?',
      difficulty: 'EASY',
      points: 2,
      order: 1,
      options: [
        { id: 'A', text: '1' },
        { id: 'B', text: '2' },
      ],
      correctAnswer: ['B'],
    },
  });

  const programming = await prisma.question.create({
    data: {
      testId: test.id,
      type: 'PROGRAMMING',
      text: 'Return the sum of a and b.',
      difficulty: 'EASY',
      points: 3,
      order: 2,
      programmingData: {
        starterCode: 'function sum(a, b) {}',
        testCases: [{ input: '1 2', expectedOutput: '3' }],
      },
    },
  });

  return { test, mcq, programming };
}

export interface ProblemFactoryInput
  extends Partial<Omit<Prisma.ProblemCreateInput, 'tags'>> {
  /** Tag names; created on first use. */
  tags?: string[];
}

/**
 * A published problem with one visible example and one hidden test case.
 * The hidden values are easy to search for in a response body.
 */
export const HIDDEN_INPUT = [[3, 3], 6];
export const HIDDEN_OUTPUT = 'HIDDEN_OUTPUT_7f2c';
export const EXAMPLE_OUTPUT = 'EXAMPLE_OUTPUT_7f2c';

export async function createProblem(
  prisma: PrismaClient,
  { tags = ['Array', 'Hash Table'], ...data }: ProblemFactoryInput = {}
) {
  const slug = data.slug ?? `two-sum-${randomUUID().slice(0, 8)}`;
  return prisma.problem.create({
    data: {
      slug,
      title: 'Two Sum',
      description: 'Find two numbers that add up to a target.',
      difficulty: 'EASY',
      constraints: ['2 <= nums.length <= 10^4'],
      functionName: 'twoSum',
      ...data,
      tags: {
        create: tags.map(name => ({
          tag: { connectOrCreate: { where: { name }, create: { name } } },
        })),
      },
      testCases: {
        create: [
          {
            input: [[2, 7, 11, 15], 9],
            expectedOutput: EXAMPLE_OUTPUT,
            explanation: 'nums[0] + nums[1] == 9',
            isExample: true,
            isHidden: false,
            order: 1,
          },
          {
            input: HIDDEN_INPUT,
            expectedOutput: HIDDEN_OUTPUT,
            isExample: false,
            isHidden: true,
            order: 2,
          },
        ],
      },
      starterCodes: {
        create: [{ language: 'typescript', code: 'function twoSum() {}' }],
      },
    },
  });
}

/** A submission row, to give a user a status on a problem. */
export function createProblemSubmission(
  prisma: PrismaClient,
  userId: string,
  problemId: string,
  status: 'accepted' | 'wrong_answer' = 'accepted'
) {
  return prisma.problemSubmission.create({
    data: {
      userId,
      problemId,
      language: 'typescript',
      code: 'return [0, 1];',
      mode: 'submit',
      status,
    },
  });
}

export function createContest(
  prisma: PrismaClient,
  data: Partial<Prisma.ContestCreateInput> = {}
) {
  const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return prisma.contest.create({
    data: {
      title: 'Weekly Contest 1',
      description: 'Four problems in 90 minutes.',
      difficulty: 'MEDIUM',
      status: 'upcoming',
      startTime: start,
      endTime: new Date(start.getTime() + 90 * 60 * 1000),
      durationMins: 90,
      ...data,
    },
  });
}
