export class Lesson {
  private constructor(
    public readonly id: string,
    public readonly courseId: string,
    public readonly title: string,
    public readonly content: string,
    public readonly order: number,
    public readonly problemId: string | null,
    public readonly createdAt: Date
  ) {}

  public static create(
    id: string,
    courseId: string,
    title: string,
    content: string,
    order: number,
    problemId: string | null = null,
    createdAt: Date = new Date()
  ): Lesson {
    if (!title.trim()) {
      throw new Error('Lesson title cannot be empty');
    }
    if (!Number.isInteger(order) || order < 1) {
      throw new Error('Lesson order must be a positive integer');
    }
    return new Lesson(
      id,
      courseId,
      title.trim(),
      content,
      order,
      problemId,
      createdAt
    );
  }
}
