import { TestRepository } from '../../domain/repositories/TestRepository';

export class GetTestHistoryUseCase {
  constructor(private testRepo: TestRepository) {}

  async execute(userId: string, page: number, limit: number) {
    const { entries, total } = await this.testRepo.getSubmissionHistory(
      userId,
      page,
      limit
    );

    return {
      data: entries.map(({ id, test, score, maxScore, submittedAt }) => ({
        submissionId: id,
        test,
        score,
        maxScore,
        submittedAt,
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
}
