import type {
  AdminQuestion,
  QuestionAdminRepository,
  QuestionDraft,
  QuestionInput,
  TestAdminRepository,
} from '../domain/admin-content';
import {
  QuestionNotFoundError,
  TestLockedError,
  TestNotFoundError,
} from '../domain/admin-errors';

/**
 * Questions of one test (API-034).
 *
 * Decision: once a user has started the test (it has at least one session), its
 * questions cannot be created, replaced or deleted (409 TEST_LOCKED). Answers and
 * scores point to those questions, so changing them would rewrite old results.
 * To change a used test, copy it (`ManageTests.copy`) and edit the copy.
 */
export class ManageQuestions {
  constructor(
    private readonly tests: TestAdminRepository,
    private readonly questions: QuestionAdminRepository
  ) {}

  async list(testId: string): Promise<AdminQuestion[]> {
    await this.findTest(testId);
    return this.questions.listByTest(testId);
  }

  async get(testId: string, questionId: string): Promise<AdminQuestion> {
    await this.findTest(testId);
    return this.findQuestion(testId, questionId);
  }

  async create(testId: string, draft: QuestionDraft): Promise<AdminQuestion> {
    await this.findEditableTest(testId);
    return this.questions.create(testId, await this.withOrder(testId, draft));
  }

  async replace(
    testId: string,
    questionId: string,
    draft: QuestionDraft
  ): Promise<AdminQuestion> {
    await this.findEditableTest(testId);
    const current = await this.findQuestion(testId, questionId);
    return this.questions.replace(questionId, {
      ...draft,
      order: draft.order ?? current.order,
    } as QuestionInput);
  }

  async delete(testId: string, questionId: string): Promise<void> {
    await this.findEditableTest(testId);
    await this.findQuestion(testId, questionId);
    await this.questions.delete(questionId);
  }

  private async findTest(testId: string) {
    const test = await this.tests.findById(testId);
    if (!test) throw new TestNotFoundError(testId);
    return test;
  }

  private async findEditableTest(testId: string) {
    const test = await this.findTest(testId);
    if (test.sessionCount > 0) {
      throw new TestLockedError(test.sessionCount, test.submissionCount);
    }
    return test;
  }

  private async findQuestion(testId: string, questionId: string) {
    const question = await this.questions.findById(testId, questionId);
    if (!question) throw new QuestionNotFoundError(questionId);
    return question;
  }

  private async withOrder(
    testId: string,
    draft: QuestionDraft
  ): Promise<QuestionInput> {
    const order = draft.order ?? (await this.questions.nextOrder(testId));
    return { ...draft, order } as QuestionInput;
  }
}
