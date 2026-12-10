import { ProblemSlugTakenError } from '../../../src/problems/domain/errors/problem-errors';
import { ProblemRepository } from '../../../src/problems/domain/repositories/problem.repository';
import type { Problem } from '../../../src/problems/domain/entities/problem.entity';
import type {
  ProblemChanges,
  ProblemCounts,
  ProblemFilters,
  UserProblemProgress,
} from '../../../src/problems/domain/repositories/problem.repository';
import type { ProblemStatus } from '../../../src/problems/domain/value-objects/problem-status.vo';

/** Small fake for use case tests. Real queries are covered by test/integration. */
export class InMemoryProblemRepository extends ProblemRepository {
  readonly problems: Problem[] = [];
  readonly statuses = new Map<string, ProblemStatus>();
  lastFilters?: ProblemFilters;

  async findMany(filters: ProblemFilters) {
    this.lastFilters = filters;
    const visible = this.problems.filter(p => p.isVisibleToStudents);
    return { problems: visible, total: visible.length };
  }
  async findById(id: string) {
    return this.problems.find(p => p.id === id) ?? null;
  }
  async findBySlug(slug: string) {
    return this.problems.find(p => p.slug === slug) ?? null;
  }
  async findAllTags() {
    return [];
  }
  async countVisible(): Promise<ProblemCounts> {
    return { total: 3, byDifficulty: { EASY: 1, MEDIUM: 1, HARD: 1 } };
  }
  async findProgressByUser(): Promise<UserProblemProgress> {
    return { solved: 1, attempted: 1 };
  }
  async findStatusesByUser(_userId: string, ids: string[]) {
    return new Map(
      ids.map(id => [id, this.statuses.get(id) ?? 'unsolved'] as const)
    );
  }
  async save(problem: Problem) {
    if (this.problems.some(p => p.slug === problem.slug)) {
      throw new ProblemSlugTakenError(problem.slug);
    }
    this.problems.push(problem);
    return problem;
  }
  async update(id: string, _changes: ProblemChanges) {
    return (await this.findById(id)) as Problem;
  }
  async softDelete() {}
}
