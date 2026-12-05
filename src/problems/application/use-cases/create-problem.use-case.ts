import { v4 as uuidv4 } from 'uuid';
import {
  Problem,
  StarterCode,
  TestCase,
} from '../../domain/entities/problem.entity';
import { ProblemValidationError } from '../../domain/errors/problem-errors';
import { Difficulty } from '../../domain/value-objects/difficulty.vo';
import { ProblemSlug } from '../../domain/value-objects/problem-slug.vo';
import { normalizeTags } from './normalize-tags';
import type { ProblemRepository } from '../../domain/repositories/problem.repository';
import type { CreateProblemDto } from '../dtos/create-problem.dto';
import {
  toProblemAdminDto,
  type ProblemAdminDto,
} from '../dtos/problem-response.dto';

export class CreateProblemUseCase {
  constructor(private readonly problemRepository: ProblemRepository) {}

  async execute(dto: CreateProblemDto): Promise<ProblemAdminDto> {
    const slug = this.validSlug(dto.slug);
    const difficulty = new Difficulty(dto.difficulty).getValue();
    this.checkTestCases(dto);
    this.checkStarterCodes(dto);

    const problemId = uuidv4();
    const testCases = dto.testCases.map(tc => {
      const isExample = tc.isExample ?? false;
      return new TestCase(
        uuidv4(),
        problemId,
        tc.input,
        tc.expectedOutput,
        tc.explanation ?? null,
        isExample,
        tc.order,
        tc.isHidden ?? !isExample
      );
    });

    const problem = new Problem(
      problemId,
      slug,
      dto.title.trim(),
      dto.description,
      difficulty,
      normalizeTags(dto.tags),
      dto.constraints,
      true,
      0,
      0,
      testCases,
      dto.starterCodes.map(
        sc => new StarterCode(uuidv4(), problemId, sc.language, sc.code)
      ),
      0,
      dto.isPublished ?? true,
      {
        functionName: dto.functionName,
        outputTolerance: dto.outputTolerance ?? null,
        ignoreOrder: dto.ignoreOrder ?? false,
      }
    );

    return toProblemAdminDto(await this.problemRepository.save(problem));
  }

  private validSlug(value: string): string {
    try {
      return new ProblemSlug(value).getValue();
    } catch (error) {
      throw new ProblemValidationError((error as Error).message, {
        slug: value,
      });
    }
  }

  private checkTestCases(dto: CreateProblemDto): void {
    dto.testCases.forEach((tc, index) => {
      if (tc.isExample && tc.isHidden) {
        throw new ProblemValidationError(
          'An example test case cannot be hidden',
          {
            [`testCases.${index}`]: 'isExample and isHidden are both true',
          }
        );
      }
    });

    if (!dto.testCases.some(tc => tc.isExample && !tc.isHidden)) {
      throw new ProblemValidationError(
        'At least one test case must be a visible example',
        { testCases: 'no example' }
      );
    }
  }

  private checkStarterCodes(dto: CreateProblemDto): void {
    const languages = dto.starterCodes.map(sc => sc.language);
    const repeated = languages.find((l, i) => languages.indexOf(l) !== i);
    if (repeated) {
      throw new ProblemValidationError(
        `Only one starter code per language (repeated: ${repeated})`,
        { starterCodes: repeated }
      );
    }
  }
}
