import { randomUUID } from 'node:crypto';
import type {
  AdminCompany,
  AdminCourse,
  AdminQuestion,
  AdminTag,
  AdminTest,
  AdminTestCase,
  CompanyAdminRepository,
  CompanyInput,
  CourseAdminRepository,
  CourseInput,
  Page,
  PageQuery,
  QuestionAdminRepository,
  QuestionInput,
  TagAdminRepository,
  TestAdminRepository,
  TestCaseAdminRepository,
  TestCaseInput,
  TestInput,
} from '../../src/admin/domain/admin-content';

/** In-memory adapters for the admin ports: the routes run without a database. */

function paginate<T>(
  rows: T[],
  { page, pageSize, search }: PageQuery,
  text: (row: T) => string
): Page<T> {
  const found = search
    ? rows.filter(row => text(row).toLowerCase().includes(search.toLowerCase()))
    : rows;
  const start = (page - 1) * pageSize;
  return { items: found.slice(start, start + pageSize), total: found.length };
}

export class FakeTagRepository implements TagAdminRepository {
  readonly rows: AdminTag[] = [];

  seed(name: string, problemCount = 0): AdminTag {
    const tag = { id: randomUUID(), name, problemCount, createdAt: new Date() };
    this.rows.push(tag);
    return tag;
  }

  async list(query: PageQuery) {
    return paginate(this.rows, query, tag => tag.name);
  }
  async findById(id: string) {
    return this.rows.find(tag => tag.id === id) ?? null;
  }
  async findByName(name: string) {
    const wanted = name.toLowerCase();
    return this.rows.find(tag => tag.name.toLowerCase() === wanted) ?? null;
  }
  async create(input: { name: string }) {
    return this.seed(input.name);
  }
  async update(id: string, input: { name: string }) {
    const tag = (await this.findById(id))!;
    tag.name = input.name;
    return tag;
  }
  async delete(id: string) {
    this.rows.splice(
      this.rows.findIndex(tag => tag.id === id),
      1
    );
  }
}

export class FakeCompanyRepository implements CompanyAdminRepository {
  readonly rows: AdminCompany[] = [];

  seed(name: string, testCount = 0): AdminCompany {
    const company = {
      id: randomUUID(),
      name,
      logo: null,
      testCount,
      createdAt: new Date(),
    };
    this.rows.push(company);
    return company;
  }

  async list(query: PageQuery) {
    return paginate(this.rows, query, company => company.name);
  }
  async findById(id: string) {
    return this.rows.find(company => company.id === id) ?? null;
  }
  async create(input: CompanyInput) {
    const company = this.seed(input.name);
    company.logo = input.logo ?? null;
    return company;
  }
  async update(id: string, input: Partial<CompanyInput>) {
    return Object.assign((await this.findById(id))!, input);
  }
  async delete(id: string) {
    this.rows.splice(
      this.rows.findIndex(company => company.id === id),
      1
    );
  }
}

export class FakeCourseRepository implements CourseAdminRepository {
  readonly rows: AdminCourse[] = [];

  seed(title: string, enrollmentCount = 0): AdminCourse {
    const course = {
      id: randomUUID(),
      title,
      description: `About ${title}`,
      isActive: true,
      lessonCount: 0,
      enrollmentCount,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.rows.push(course);
    return course;
  }

  async list(query: PageQuery) {
    return paginate(this.rows, query, course => course.title);
  }
  async findById(id: string) {
    return this.rows.find(course => course.id === id) ?? null;
  }
  async create(input: CourseInput) {
    const course = this.seed(input.title);
    return Object.assign(course, input);
  }
  async update(id: string, input: Partial<CourseInput>) {
    return Object.assign((await this.findById(id))!, input, {
      updatedAt: new Date(),
    });
  }
}

export class FakeTestRepository implements TestAdminRepository {
  readonly rows: AdminTest[] = [];

  constructor(private readonly questions?: FakeQuestionRepository) {}

  seed(name: string, sessionCount = 0, submissionCount = 0): AdminTest {
    const test: AdminTest = {
      id: randomUUID(),
      name,
      description: `About ${name}`,
      companyId: null,
      difficulty: 'EASY',
      duration: 30,
      isActive: true,
      questionCount: 0,
      sessionCount,
      submissionCount,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.rows.push(test);
    return test;
  }

  async list(query: PageQuery) {
    return paginate(this.rows, query, test => test.name);
  }
  async findById(id: string) {
    const test = this.rows.find(row => row.id === id);
    if (test && this.questions) {
      test.questionCount = this.questions.rows.filter(
        question => question.testId === id
      ).length;
    }
    return test ?? null;
  }
  async create(input: TestInput) {
    const test = this.seed(input.name);
    return Object.assign(test, { companyId: null, ...input });
  }
  async update(id: string, input: Partial<TestInput>) {
    return Object.assign((await this.findById(id))!, input, {
      updatedAt: new Date(),
    });
  }
  async copy(id: string, name: string) {
    const original = (await this.findById(id))!;
    const copy = this.seed(name);
    Object.assign(copy, {
      description: original.description,
      companyId: original.companyId,
      difficulty: original.difficulty,
      duration: original.duration,
      isActive: false,
    });
    for (const question of this.questions?.rows.filter(
      row => row.testId === id
    ) ?? []) {
      await this.questions!.create(copy.id, { ...question } as QuestionInput);
    }
    return (await this.findById(copy.id))!;
  }
}

export class FakeQuestionRepository implements QuestionAdminRepository {
  readonly rows: AdminQuestion[] = [];

  async listByTest(testId: string) {
    return this.rows
      .filter(question => question.testId === testId)
      .sort((a, b) => a.order - b.order);
  }
  async findById(testId: string, questionId: string) {
    return (
      this.rows.find(
        question => question.id === questionId && question.testId === testId
      ) ?? null
    );
  }
  async nextOrder(testId: string) {
    const orders = (await this.listByTest(testId)).map(q => q.order);
    return orders.length ? Math.max(...orders) + 1 : 1;
  }
  async create(testId: string, input: QuestionInput) {
    const question = toRow(randomUUID(), testId, input);
    this.rows.push(question);
    return question;
  }
  async replace(questionId: string, input: QuestionInput) {
    const index = this.rows.findIndex(question => question.id === questionId);
    this.rows[index] = toRow(questionId, this.rows[index]!.testId, input);
    return this.rows[index]!;
  }
  async delete(questionId: string) {
    this.rows.splice(
      this.rows.findIndex(question => question.id === questionId),
      1
    );
  }
}

function toRow(
  id: string,
  testId: string,
  input: QuestionInput
): AdminQuestion {
  return {
    id,
    testId,
    type: input.type,
    text: input.text,
    difficulty: input.difficulty,
    points: input.points,
    timeLimit: input.timeLimit,
    order: input.order,
    selectionMode: input.type === 'MCQ' ? input.selectionMode : null,
    options: input.type === 'MCQ' ? input.options : null,
    correctAnswer: input.type === 'MCQ' ? input.correctAnswer : null,
    programmingData:
      input.type === 'PROGRAMMING' ? input.programmingData : null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export class FakeTestCaseRepository implements TestCaseAdminRepository {
  readonly problems = new Set<string>();
  readonly rows: AdminTestCase[] = [];

  /** A problem with one visible example, like `POST /api/problems` requires. */
  seedProblem(): { problemId: string; exampleId: string } {
    const problemId = randomUUID();
    this.problems.add(problemId);
    const example = this.push(problemId, {
      input: [1, 2],
      expectedOutput: 3,
      explanation: null,
      isExample: true,
      isHidden: false,
      order: 1,
    });
    return { problemId, exampleId: example.id };
  }

  async problemExists(problemId: string) {
    return this.problems.has(problemId);
  }
  async listByProblem(problemId: string) {
    return this.rows
      .filter(row => row.problemId === problemId)
      .sort((a, b) => a.order - b.order);
  }
  async findById(problemId: string, testCaseId: string) {
    return (
      this.rows.find(
        row => row.id === testCaseId && row.problemId === problemId
      ) ?? null
    );
  }
  async create(problemId: string, input: TestCaseInput) {
    return this.push(problemId, input);
  }
  async replace(testCaseId: string, input: TestCaseInput) {
    const row = this.rows.find(testCase => testCase.id === testCaseId)!;
    return Object.assign(row, input);
  }
  async delete(testCaseId: string) {
    this.rows.splice(
      this.rows.findIndex(row => row.id === testCaseId),
      1
    );
  }

  private push(problemId: string, input: TestCaseInput): AdminTestCase {
    const row = { id: randomUUID(), problemId, ...input };
    this.rows.push(row);
    return row;
  }
}
