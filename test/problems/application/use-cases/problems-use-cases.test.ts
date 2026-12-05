import { beforeEach, describe, expect, it } from 'vitest';
import { CreateProblemUseCase } from '../../../../src/problems/application/use-cases/create-problem.use-case';
import { GetProblemByIdUseCase } from '../../../../src/problems/application/use-cases/get-problem-by-id.use-case';
import { GetProblemsUseCase } from '../../../../src/problems/application/use-cases/get-problems.use-case';
import { GetStatsUseCase } from '../../../../src/problems/application/use-cases/get-stats.use-case';
import { normalizeTags } from '../../../../src/problems/application/use-cases/normalize-tags';
import { Problem } from '../../../../src/problems/domain/entities/problem.entity';
import {
  ProblemNotFoundError,
  ProblemSlugTakenError,
  ProblemValidationError,
} from '../../../../src/problems/domain/errors/problem-errors';
import { Difficulty } from '../../../../src/problems/domain/value-objects/difficulty.vo';
import { InMemoryProblemRepository } from '../../helpers/in-memory-problem-repository';
import type { CreateProblemDto } from '../../../../src/problems/application/dtos/create-problem.dto';

const problem = (
  id: string,
  extra: { isActive?: boolean; isPublished?: boolean } = {}
) =>
  new Problem(
    id,
    `p-${id}`,
    `P ${id}`,
    'd',
    'EASY',
    [],
    [],
    extra.isActive ?? true,
    0,
    0,
    [],
    [],
    1,
    extra.isPublished ?? true
  );

const createDto = (patch: Partial<CreateProblemDto> = {}): CreateProblemDto =>
  ({
    slug: 'two-sum',
    title: ' Two Sum ',
    description: 'd',
    difficulty: 'EASY',
    tags: ['Array', ' array ', 'Hash  Table'],
    constraints: [],
    functionName: 'twoSum',
    testCases: [
      { input: [[2, 7], 9], expectedOutput: [0, 1], isExample: true, order: 1 },
      { input: [[3, 3], 6], expectedOutput: [0, 1], order: 2 },
    ],
    starterCodes: [{ language: 'python', code: 'def twoSum(): pass' }],
    ...patch,
  }) as CreateProblemDto;

describe('problems use cases (API-029)', () => {
  let repo: InMemoryProblemRepository;
  beforeEach(() => {
    repo = new InMemoryProblemRepository();
  });

  describe('GetProblemsUseCase', () => {
    it('anonymous users get no solved/attempted problems, without a query', async () => {
      repo.problems.push(problem('1'));
      const result = await new GetProblemsUseCase(repo).execute({
        status: 'solved',
      });
      expect(result).toEqual({
        data: [],
        meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      });
      expect(repo.lastFilters).toBeUndefined();
    });

    it('anonymous "unsolved" is every problem (no status filter is sent)', async () => {
      repo.problems.push(problem('1'));
      const result = await new GetProblemsUseCase(repo).execute({
        status: 'unsolved',
      });
      expect(result.data).toHaveLength(1);
      expect(repo.lastFilters?.status).toBeUndefined();
    });

    it('adds the viewer status and clamps the page size to 100', async () => {
      repo.problems.push(problem('1'), problem('2'));
      repo.statuses.set('1', 'solved');
      const result = await new GetProblemsUseCase(repo).execute({
        viewerId: 'u1',
        pageSize: 500,
      });
      expect(result.data.map(p => p.status)).toEqual(['solved', 'unsolved']);
      expect(result.meta.pageSize).toBe(100);
    });
  });

  describe('GetProblemByIdUseCase', () => {
    it.each([
      ['unknown', undefined],
      ['draft', problem('1', { isPublished: false })],
      ['deleted', problem('1', { isActive: false })],
    ])(
      'throws ProblemNotFoundError for a %s problem',
      async (_label, stored) => {
        if (stored) repo.problems.push(stored);
        await expect(
          new GetProblemByIdUseCase(repo).execute('1')
        ).rejects.toBeInstanceOf(ProblemNotFoundError);
      }
    );
  });

  describe('GetStatsUseCase', () => {
    it('anonymous: only public totals', async () => {
      expect(await new GetStatsUseCase(repo).execute()).toEqual({
        total: 3,
        byDifficulty: { easy: 1, medium: 1, hard: 1 },
      });
    });

    it('logged in: adds solved, attempted and unsolved', async () => {
      expect(await new GetStatsUseCase(repo).execute('u1')).toMatchObject({
        solved: 1,
        attempted: 1,
        unsolved: 1,
      });
    });
  });

  describe('CreateProblemUseCase', () => {
    it('creates the problem: trims, cleans tags, hides non-examples', async () => {
      const result = await new CreateProblemUseCase(repo).execute(createDto());
      expect(result).toMatchObject({
        title: 'Two Sum',
        tags: ['Array', 'Hash Table'],
        isPublished: true,
      });
      expect(repo.problems[0]!.testCases.map(tc => tc.isHidden)).toEqual([
        false,
        true,
      ]);
      expect(repo.problems[0]!.judge.functionName).toBe('twoSum');
    });

    it.each([
      ['a bad slug', { slug: 'Two Sum' }],
      [
        'a hidden example',
        {
          testCases: [
            {
              input: [1],
              expectedOutput: 1,
              isExample: true,
              isHidden: true,
              order: 1,
            },
          ],
        },
      ],
      [
        'no visible example',
        { testCases: [{ input: [1], expectedOutput: 1, order: 1 }] },
      ],
      [
        'a repeated language',
        {
          starterCodes: [
            { language: 'python', code: 'a' },
            { language: 'python', code: 'b' },
          ],
        },
      ],
    ])('rejects %s with ProblemValidationError', async (_label, patch) => {
      await expect(
        new CreateProblemUseCase(repo).execute(
          createDto(patch as Partial<CreateProblemDto>)
        )
      ).rejects.toBeInstanceOf(ProblemValidationError);
      expect(repo.problems).toHaveLength(0);
    });

    it('passes on ProblemSlugTakenError from the repository', async () => {
      await new CreateProblemUseCase(repo).execute(createDto());
      await expect(
        new CreateProblemUseCase(repo).execute(createDto())
      ).rejects.toBeInstanceOf(ProblemSlugTakenError);
    });
  });
});

describe('normalizeTags', () => {
  it('trims, collapses spaces and removes empty and repeated tags (case-insensitive)', () => {
    expect(
      normalizeTags([' Array', 'array', '', 'Hash   Table', 'HASH TABLE'])
    ).toEqual(['Array', 'Hash Table']);
  });
});

describe('Difficulty', () => {
  it('parses any case and maps to the lowercase API value', () => {
    expect(Difficulty.parse('easy')).toBe('EASY');
    expect(Difficulty.parse(' Hard ')).toBe('HARD');
    expect(Difficulty.parse('impossible')).toBeNull();
    expect(Difficulty.parse(3)).toBeNull();
    expect(Difficulty.toApi('MEDIUM')).toBe('medium');
  });
});
