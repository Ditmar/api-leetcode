import {
  TestRepository,
  GetTestsParams,
} from '../../domain/repositories/TestRepository';

export class GetTestsUseCase {
  constructor(private testRepo: TestRepository) {}

  async execute(params: GetTestsParams) {
    const page = params.page < 1 ? 1 : params.page;

    const limit =
      params.limit < 1 ? 10 : params.limit > 100 ? 100 : params.limit;

    const result = await this.testRepo.getAll({
      ...params,
      page,
      limit,
    });

    const formattedData = result.data.map(test => ({
      id: test.id,
      name: test.name,
      description: test.description,
      company: test.company ?? null,
      difficulty: test.difficulty,
      duration: test.duration,
      isActive: test.isActive,
      totalQuestions: test.totalQuestions,
      questionsByType: test.questionsByType,
      createdAt: test.createdAt,
      updatedAt: test.updatedAt,
    }));

    return {
      data: formattedData,
      pagination: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      },
    };
  }
}
