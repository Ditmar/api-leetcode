import { describe, it, expect, beforeEach } from 'vitest';
import { GetTopicsUseCase } from '../../src/explore/application/use-cases/get-topics.use-case';
import { GetTopicByIdUseCase } from '../../src/explore/application/use-cases/get-topic-by-id.use-case';
import { GetExploreMetadataUseCase } from '../../src/explore/application/use-cases/get-explore-metadata.use-case';
import { UpdateTopicProgressUseCase } from '../../src/explore/application/use-cases/update-topic-progress.use-case';
import { ExploreError } from '../../src/explore/application/errors/explore.errors';
import {
  FakeTopicRepository,
  PROBLEM_A,
  PROBLEM_B,
  TOPIC_ARRAYS,
  TOPIC_GRAPHS,
  USER_ID,
} from './fake-topic.repository';

const UNKNOWN_ID = '99999999-9999-4999-8999-999999999999';

let repository: FakeTopicRepository;

beforeEach(() => {
  repository = new FakeTopicRepository();
});

describe('GetTopicsUseCase', () => {
  it('lists topics with lowercase difficulty and total problems', async () => {
    const topics = await new GetTopicsUseCase(repository).execute({});

    expect(topics).toHaveLength(2);
    expect(topics[0]).toEqual({
      id: TOPIC_ARRAYS,
      title: 'Arrays 101',
      description: 'Start here',
      category: 'Data Structures',
      difficulty: 'beginner',
      icon: 'array',
      totalProblems: 3,
      progress: 0,
    });
  });

  it('gives progress 0 to anonymous users', async () => {
    await repository.markCompleted(USER_ID, TOPIC_ARRAYS, PROBLEM_A);

    const topics = await new GetTopicsUseCase(repository).execute({});

    expect(topics.every(topic => topic.progress === 0)).toBe(true);
  });

  it('gives each user their own progress', async () => {
    await repository.markCompleted(USER_ID, TOPIC_ARRAYS, PROBLEM_A);
    await repository.markCompleted('other-user', TOPIC_ARRAYS, PROBLEM_B);

    const topics = await new GetTopicsUseCase(repository).execute({}, USER_ID);

    expect(topics.find(t => t.id === TOPIC_ARRAYS)?.progress).toBe(33);
    expect(topics.find(t => t.id === TOPIC_GRAPHS)?.progress).toBe(0);
  });

  it('applies the filters', async () => {
    const topics = await new GetTopicsUseCase(repository).execute({
      difficulty: 'ADVANCED',
    });

    expect(topics.map(t => t.id)).toEqual([TOPIC_GRAPHS]);
  });
});

describe('GetTopicByIdUseCase', () => {
  it('returns the problems with completed flags for the user', async () => {
    await repository.markCompleted(USER_ID, TOPIC_ARRAYS, PROBLEM_B);

    const topic = await new GetTopicByIdUseCase(repository).execute(
      TOPIC_ARRAYS,
      USER_ID
    );

    expect(topic.progress).toBe(33);
    expect(
      topic.problems.map(p => [p.title, p.difficulty, p.completed])
    ).toEqual([
      ['Two Sum', 'easy', false],
      ['Three Sum', 'medium', true],
      ['Trapping Rain Water', 'hard', false],
    ]);
  });

  it('shows every problem as not completed for anonymous users', async () => {
    await repository.markCompleted(USER_ID, TOPIC_ARRAYS, PROBLEM_B);

    const topic = await new GetTopicByIdUseCase(repository).execute(
      TOPIC_ARRAYS
    );

    expect(topic.problems.some(p => p.completed)).toBe(false);
  });

  it('throws TOPIC_NOT_FOUND for an unknown topic', async () => {
    await expect(
      new GetTopicByIdUseCase(repository).execute(UNKNOWN_ID)
    ).rejects.toMatchObject({ status: 404, code: 'TOPIC_NOT_FOUND' });
  });
});

describe('GetExploreMetadataUseCase', () => {
  it('returns sorted categories without duplicates and all difficulties', async () => {
    repository.topics.push({
      ...repository.topics[0]!,
      topic: { ...repository.topics[0]!.topic, id: UNKNOWN_ID },
    });

    const metadata = await new GetExploreMetadataUseCase(repository).execute();

    expect(metadata).toEqual({
      categories: ['Algorithms', 'Data Structures'],
      difficulties: ['beginner', 'intermediate', 'advanced'],
    });
  });
});

describe('UpdateTopicProgressUseCase', () => {
  const update = (completed: boolean, problemId = PROBLEM_A) =>
    new UpdateTopicProgressUseCase(repository).execute({
      userId: USER_ID,
      topicId: TOPIC_ARRAYS,
      problemId,
      completed,
    });

  it('marks a problem and returns the new progress', async () => {
    expect(await update(true)).toEqual({
      topicId: TOPIC_ARRAYS,
      problemId: PROBLEM_A,
      completed: true,
      completedProblems: 1,
      totalProblems: 3,
      progress: 33,
    });
  });

  it('is safe to call twice', async () => {
    await update(true);
    const result = await update(true);

    expect(result.completedProblems).toBe(1);
  });

  it('unmarks a problem', async () => {
    await update(true);
    const result = await update(false);

    expect(result.completed).toBe(false);
    expect(result.progress).toBe(0);
  });

  it('throws TOPIC_NOT_FOUND for an unknown topic', async () => {
    await expect(
      new UpdateTopicProgressUseCase(repository).execute({
        userId: USER_ID,
        topicId: UNKNOWN_ID,
        problemId: PROBLEM_A,
        completed: true,
      })
    ).rejects.toMatchObject({ status: 404, code: 'TOPIC_NOT_FOUND' });
  });

  it('throws TOPIC_PROBLEM_NOT_FOUND for a problem of another topic', async () => {
    const error = await update(true, UNKNOWN_ID).catch(e => e);

    expect(error).toBeInstanceOf(ExploreError);
    expect(error).toMatchObject({
      status: 404,
      code: 'TOPIC_PROBLEM_NOT_FOUND',
    });
    expect(repository.progress.size).toBe(0);
  });
});
