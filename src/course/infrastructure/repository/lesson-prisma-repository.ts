import { PrismaClient } from '@prisma/client';
import { LessonRepository } from '../../domain/repository/lesson-repository';
import { Lesson } from '../../domain/lesson';

export class LessonPrismaRepository implements LessonRepository {
  constructor(private prisma: PrismaClient) {}

  async getByCourseId(courseId: string): Promise<Lesson[]> {
    const lessons = await this.prisma.lesson.findMany({
      where: { courseId },
      orderBy: { order: 'asc' },
    });
    return lessons.map(l => this.toDomain(l));
  }

  async findInCourse(
    courseId: string,
    lessonId: string
  ): Promise<Lesson | null> {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, courseId },
    });
    return lesson ? this.toDomain(lesson) : null;
  }

  async getCompletedLessonIds(
    userId: string,
    courseId: string
  ): Promise<string[]> {
    const completions = await this.prisma.lessonCompletion.findMany({
      where: { userId, lesson: { courseId } },
      select: { lessonId: true },
    });
    return completions.map(c => c.lessonId);
  }

  async markCompleted(userId: string, lessonId: string): Promise<void> {
    await this.prisma.lessonCompletion.upsert({
      where: { userId_lessonId: { userId, lessonId } },
      update: {},
      create: { userId, lessonId },
    });
  }

  async countCompletedByCourse(
    userId: string,
    courseIds: string[]
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (courseIds.length === 0) return counts;

    const completions = await this.prisma.lessonCompletion.findMany({
      where: { userId, lesson: { courseId: { in: courseIds } } },
      select: { lesson: { select: { courseId: true } } },
    });
    for (const completion of completions) {
      const courseId = completion.lesson.courseId;
      counts.set(courseId, (counts.get(courseId) ?? 0) + 1);
    }
    return counts;
  }

  private toDomain(l: {
    id: string;
    courseId: string;
    title: string;
    content: string;
    order: number;
    problemId: string | null;
    createdAt: Date;
  }): Lesson {
    return Lesson.create(
      l.id,
      l.courseId,
      l.title,
      l.content,
      l.order,
      l.problemId,
      l.createdAt
    );
  }
}
