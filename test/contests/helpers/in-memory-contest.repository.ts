
import type { Contest } from '../../../src/contests/domain/entities/contest.entity';

import {
  ContestRepository,
  type GetContestsParams,
  type ContestStats,
} from '../../../src/contests/domain/repositories/contest.repository';

export class InMemoryContestRepository
  extends ContestRepository {
  public contests: Contest[] = [];

  public totalRegistrations = 0;

  public lastCreatedProblemIds: string[] | undefined;

  async getAll(
    params: GetContestsParams
  ): Promise<Contest[]> {
    let result = [...this.contests];

    if (params.status) {
      result = result.filter(
        contest =>
          contest.getStatus().getValue() === params.status
      );
    }

    const skip = params.skip ?? 0;
    const take = params.take ?? 10;

    return result.slice(skip, skip + take);
  }

  async getById(id: string): Promise<Contest | null> {
    return (
      this.contests.find(
        contest => contest.getId() === id
      ) ?? null
    );
  }

  async create(
    contest: Contest,
    problemIds?: string[]
  ): Promise<Contest> {
    this.contests.push(contest);

    this.lastCreatedProblemIds = problemIds;

    return contest;
  }

  async getStats(): Promise<ContestStats> {
    return {
      live: this.contests.filter(
        contest => contest.getStatus().isActive()
      ).length,

      upcoming: this.contests.filter(
        contest => contest.getStatus().isUpcoming()
      ).length,

      past: this.contests.filter(
        contest => contest.getStatus().isPast()
      ).length,

      totalRegistrations: this.totalRegistrations,
    };
  }
}
