
import { Problem } from '../../../src/problems/domain/entities/problem.entity';

import {
  ProblemRepository,
  type ProblemFilters,
} from '../../../src/problems/domain/repositories/problem.repository';

export class InMemoryProblemRepository
  extends ProblemRepository {
  public problems: Problem[] = [];

  public stats = {
    solved: 0,
    attempted: 0,
    total: 0,
  };

  async findMany(
    filters: ProblemFilters
  ): Promise<{ problems: Problem[]; total: number }> {
    let result = this.problems.filter(
      problem => problem.isActive
    );

    if (filters.search) {
      const search = filters.search.toLowerCase();

      result = result.filter(problem =>
        problem.title.toLowerCase().includes(search)
      );
    }

    if (filters.difficulty) {
      result = result.filter(
        problem =>
          problem.difficulty === filters.difficulty
      );
    }

    if (filters.tag) {
      result = result.filter(problem =>
        problem.tags.includes(filters.tag!)
      );
    }

    const total = result.length;

    const start =
      (filters.page - 1) * filters.pageSize;

    return {
      problems: result.slice(
        start,
        start + filters.pageSize
      ),
      total,
    };
  }

  async findById(id: string): Promise<Problem | null> {
    return (
      this.problems.find(problem => problem.id === id) ??
      null
    );
  }

  async findBySlug(
    slug: string
  ): Promise<Problem | null> {
    return (
      this.problems.find(
        problem => problem.slug === slug
      ) ?? null
    );
  }

  async findAllTags(): Promise<string[]> {
    return [
      ...new Set(
        this.problems.flatMap(problem => problem.tags)
      ),
    ];
  }

  async save(problem: Problem): Promise<Problem> {
    this.problems.push(problem);

    return problem;
  }

  async update(
    id: string,
    data: Partial<Problem>
  ): Promise<Problem> {
    const index = this.problems.findIndex(
      problem => problem.id === id
    );

    const existing = this.problems[index];

    if (!existing) {
      throw new Error(`Problem with id ${id} not found`);
    }

    const updated = new Problem(
      existing.id,
      data.slug ?? existing.slug,
      data.title ?? existing.title,
      data.description ?? existing.description,
      data.difficulty ?? existing.difficulty,
      data.tags ?? existing.tags,
      data.constraints ?? existing.constraints,
      data.isActive ?? existing.isActive,
      data.acceptedCount ?? existing.acceptedCount,
      data.submissionCount ?? existing.submissionCount,
      data.testCases ?? existing.testCases,
      data.starterCodes ?? existing.starterCodes
    );

    this.problems[index] = updated;

    return updated;
  }

  async softDelete(id: string): Promise<void> {
    await this.update(id, { isActive: false });
  }

  async findStatsByUser(
    _userId: string
  ): Promise<{
    solved: number;
    attempted: number;
    total: number;
  }> {
    return { ...this.stats };
  }
}
