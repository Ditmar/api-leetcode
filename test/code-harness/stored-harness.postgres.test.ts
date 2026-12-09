import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { Prisma, PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GradeSolution } from '../../src/code-harness/application/grade-solution';
import { GradeStoredSolution } from '../../src/code-harness/application/grade-stored-solution';
import { PrismaHarnessProblemSource } from '../../src/code-harness/infrastructure/prisma-harness-problem.source';
import {
  harnessFixtures,
  seedHarnessProblems,
} from '../../src/code-harness/infrastructure/seed-harness-problems';
import { createStoredSolutionGrader } from '../../src/code-harness/infrastructure/create-stored-solution-grader';
import { DockerCodeRunner } from './support/docker-code-runner';
import type { HarnessRunner } from '../../src/code-harness/domain/types';

const url = process.env.HARNESS_TEST_DATABASE_URL;
if (url) {
  const target = new URL(url);
  if (
    !['localhost', '127.0.0.1'].includes(target.hostname) ||
    target.pathname !== '/api044_test'
  )
    throw new Error('HARNESS_TEST_DATABASE_URL must target local api044_test');
}

// Fixed trusted fixture solutions only. Real submissions must use API-030/Piston.
const fixtureRunner: HarnessRunner = {
  async execute(request) {
    const executable =
      request.language === 'javascript'
        ? process.execPath
        : (process.env.PYTHON_BINARY ?? 'python');
    const output = spawnSync(
      executable,
      [request.language === 'javascript' ? '-e' : '-c', request.source],
      {
        input: request.stdin,
        encoding: 'utf8',
        // Allow cold interpreter startup on Windows; production limits are
        // asserted separately in the CodeRunner adapter tests.
        timeout: 10000,
        maxBuffer: request.maxOutputBytes,
      }
    );
    if (output.error) throw output.error;
    return {
      stdout: output.stdout,
      stderr: output.stderr,
      exitCode: output.status ?? 1,
    };
  },
};
const solutions = [
  {
    js: 'function twoSum(nums,target) { for(let i=0;i<nums.length;i++) for(let j=i+1;j<nums.length;j++) if(nums[i]+nums[j]===target) return [i,j]; return []; }',
    py: 'def twoSum(nums,target):\n    for i in range(len(nums)):\n        for j in range(i+1,len(nums)):\n            if nums[i]+nums[j]==target: return [i,j]\n    return []',
  },
  {
    js: 'function reverseArray(xs) { console.log("debug"); return xs.slice().reverse(); }',
    py: 'def reverseArray(xs):\n    print("debug")\n    return xs[::-1]',
  },
  {
    js: 'function isPalindrome(s) { return s===s.split("").reverse().join(""); }',
    py: 'def isPalindrome(s):\n    return s == s[::-1]',
  },
];

describe.skipIf(!url)('persisted function harness on PostgreSQL', () => {
  const prisma = new PrismaClient({
    datasources: {
      db: { url: url ?? 'postgresql://test:test@127.0.0.1:55431/api044_test' },
    },
  });
  const source = new PrismaHarnessProblemSource(prisma);
  const actualGrader = () =>
    process.env.RUN_HARNESS_DOCKER_TESTS === '1'
      ? createStoredSolutionGrader(prisma, new DockerCodeRunner())
      : new GradeStoredSolution(source, new GradeSolution(fixtureRunner));
  const extraIds: string[] = [];
  const createExtra = async (functionName: string | null) => {
    const id = randomUUID();
    extraIds.push(id);
    await prisma.problem.create({
      data: {
        id,
        slug: `fixture-${id}`,
        title: 'Fixture',
        description: 'Fixture',
        difficulty: 'EASY',
        constraints: [],
        functionName,
      },
    });
    return id;
  };
  beforeAll(async () => {
    await prisma.$connect();
    await seedHarnessProblems(prisma);
  });
  afterAll(async () => {
    await prisma.problem.deleteMany({
      where: {
        id: {
          in: [...extraIds, ...harnessFixtures.map(fixture => fixture.id)],
        },
      },
    });
    await prisma.$disconnect();
  });

  it('seeds three problems idempotently and preserves existing fixture edits', async () => {
    const before = await prisma.testCase.count({
      where: { problemId: { in: harnessFixtures.map(fixture => fixture.id) } },
    });
    await seedHarnessProblems(prisma);
    expect(
      await prisma.problem.count({
        where: { id: { in: harnessFixtures.map(fixture => fixture.id) } },
      })
    ).toBe(3);
    expect(
      await prisma.testCase.count({
        where: {
          problemId: { in: harnessFixtures.map(fixture => fixture.id) },
        },
      })
    ).toBe(before);
    const first = harnessFixtures[0]!;
    const starter = await prisma.starterCode.findUniqueOrThrow({
      where: {
        problemId_language: { problemId: first.id, language: 'javascript' },
      },
    });
    await prisma.starterCode.update({
      where: { id: starter.id },
      data: { code: '// existing edit' },
    });
    await seedHarnessProblems(prisma);
    expect(
      (
        await prisma.starterCode.findUniqueOrThrow({
          where: { id: starter.id },
        })
      ).code
    ).toBe('// existing edit');
  });
  it('loads only visible examples for run and all cases for submit', async () => {
    const id = harnessFixtures[0]!.id;
    expect((await source.load(id, 'run'))?.cases).toHaveLength(1);
    const submit = await source.load(id, 'submit');
    expect(submit?.cases.map(test => test.hidden)).toEqual([false, true]);
    expect(submit?.rules).toEqual({ numberTolerance: 0, unordered: true });
  });
  for (const language of ['javascript', 'python'] as const) {
    it(`${language}: grades both stored cases for all three seeded problems`, async () => {
      const grader = actualGrader();
      for (let index = 0; index < harnessFixtures.length; index++) {
        const fixture = harnessFixtures[index]!;
        const result = await grader.execute({
          problemId: fixture.id,
          language,
          code:
            language === 'javascript'
              ? solutions[index]!.js
              : solutions[index]!.py,
          mode: 'submit',
        });
        expect(result.status).toBe('accepted');
        expect(result.passed).toBe(2);
        expect(result.testCaseResults[0]?.input).toBe(
          JSON.stringify(fixture.cases[0]!.input)
        );
        expect(result.testCaseResults[1]).toEqual({
          testCaseId: fixture.cases[1]!.id,
          passed: true,
        });
      }
    }, 30000);
  }
  it('rejects wrong solutions without persisting hidden inputs or diagnostics', async () => {
    const result = await actualGrader().execute({
      problemId: harnessFixtures[0]!.id,
      language: 'javascript',
      code: 'function twoSum() { console.log("debug"); return []; }',
      mode: 'submit',
    });
    expect(result.status).toBe('wrong_answer');
    expect(Object.keys(result.testCaseResults[1]!).sort()).toEqual([
      'passed',
      'testCaseId',
    ]);
  });
  it('preserves legacy text and rejects unconfigured or inactive problems', async () => {
    const id = await createExtra(null);
    const legacy = await prisma.testCase.create({
      data: {
        problemId: id,
        input: 'not JSON stdin',
        expectedOutput: 'legacy output',
        isExample: true,
        isHidden: false,
      },
    });
    await expect(source.load(id, 'submit')).rejects.toThrow('configuration');
    expect(
      (await prisma.testCase.findUniqueOrThrow({ where: { id: legacy.id } }))
        .input
    ).toBe('not JSON stdin');
    await prisma.problem.update({ where: { id }, data: { isActive: false } });
    expect(await source.load(id, 'submit')).toBeNull();
  });
  it('supports JSON null and refuses incomplete argument/expected pairs', async () => {
    const id = await createExtra('answer');
    await prisma.testCase.create({
      data: {
        problemId: id,
        input: [],
        expectedOutput: Prisma.JsonNull,
        functionInput: [],
        functionExpected: Prisma.JsonNull,
      },
    });
    expect(
      (await source.load(id, 'submit'))?.cases[0]?.expectedOutput
    ).toBeNull();
    await expect(
      prisma.testCase.create({
        data: {
          problemId: id,
          input: [],
          expectedOutput: '1',
          functionInput: [],
        },
      })
    ).rejects.toThrow();
    await expect(
      prisma.testCase.create({
        data: {
          problemId: id,
          input: [],
          expectedOutput: '1',
          functionExpected: 1,
        },
      })
    ).rejects.toThrow();
  });
  it('does not send a stored expected answer to the runner', async () => {
    const id = await createExtra('answer');
    const secret = 'EXPECTED_ONLY_IN_WORKER_NOT_PROGRAM';
    await prisma.testCase.create({
      data: {
        problemId: id,
        input: [],
        expectedOutput: secret,
        functionInput: [],
        functionExpected: secret,
      },
    });
    const requests: unknown[] = [];
    const runner: HarnessRunner = {
      async execute(request) {
        requests.push(request);
        return fixtureRunner.execute(request);
      },
    };
    await new GradeStoredSolution(source, new GradeSolution(runner)).execute({
      problemId: id,
      language: 'javascript',
      code: 'function answer() { return null; }',
      mode: 'submit',
    });
    expect(JSON.stringify(requests)).not.toContain(secret);
  });
});
