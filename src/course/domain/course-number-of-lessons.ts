export class CourseNumberOfLessons {
  constructor(private readonly value: number) {
    if (!Number.isInteger(value) || value < 0) {
      throw new Error('Number of lessons must be a non-negative integer');
    }
  }
  getValue(): number {
    return this.value;
  }
}
