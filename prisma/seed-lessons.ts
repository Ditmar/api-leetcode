import { PrismaClient } from '@prisma/client';

export const SEED_COURSE_ID = '5eed0000-0000-4000-8000-000000000001';

export const seedLessonsData = [
  {
    id: '5eed1001-0000-4000-8000-000000000001',
    order: 1,
    title: 'Why TypeScript',
    content:
      '# Why TypeScript\n\nTypeScript adds types to JavaScript. The compiler finds mistakes before the code runs.',
  },
  {
    id: '5eed1002-0000-4000-8000-000000000002',
    order: 2,
    title: 'Basic types',
    content:
      '# Basic types\n\n`string`, `number`, `boolean`, arrays and tuples.\n\n```ts\nconst age: number = 20;\n```',
  },
  {
    id: '5eed1003-0000-4000-8000-000000000003',
    order: 3,
    title: 'Functions',
    content:
      '# Functions\n\nType the parameters and the return value.\n\n```ts\nconst add = (a: number, b: number): number => a + b;\n```',
  },
  {
    id: '5eed1004-0000-4000-8000-000000000004',
    order: 4,
    title: 'Interfaces',
    content:
      '# Interfaces\n\nAn interface describes the shape of an object.\n\n```ts\ninterface User {\n  id: string;\n  name: string;\n}\n```',
  },
];

export const assertSeedAllowed = (env: NodeJS.ProcessEnv): void => {
  if (env.NODE_ENV === 'production' && env.ALLOW_SEED !== 'true') {
    throw new Error(
      'The seed does not run in production. Set ALLOW_SEED=true to allow it.'
    );
  }
};

type SeedClient = Pick<PrismaClient, 'course' | 'lesson'>;

export const seedLessons = async (prisma: SeedClient): Promise<void> => {
  await prisma.course.upsert({
    where: { id: SEED_COURSE_ID },
    update: {},
    create: {
      id: SEED_COURSE_ID,
      title: 'Introduction to TypeScript',
      description: 'A short course with lessons to learn the basics.',
    },
  });

  for (const lesson of seedLessonsData) {
    await prisma.lesson.upsert({
      where: { id: lesson.id },
      update: { title: lesson.title, content: lesson.content },
      create: { ...lesson, courseId: SEED_COURSE_ID },
    });
  }
};

const main = async (): Promise<void> => {
  assertSeedAllowed(process.env);
  const prisma = new PrismaClient();
  try {
    await seedLessons(prisma);
    process.stdout.write(
      `Seeded 1 course and ${seedLessonsData.length} lessons.\n`
    );
  } finally {
    await prisma.$disconnect();
  }
};

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${String(error)}\n`);
    process.exit(1);
  });
}
