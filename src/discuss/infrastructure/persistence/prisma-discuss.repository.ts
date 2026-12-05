import { Prisma } from '@prisma/client';
import type { PrismaClient } from '@prisma/client';

import type {
  DiscussRepository,
  CreatePostData,
  UpdatePostData,
  PostFilters,
  PaginatedPosts,
} from '../../domain/repositories/discuss.repository';

import type { VoteValue, Vote } from '../../domain/entities/vote.entity';

import {
  PostNotFoundError,
  DiscussValidationError,
} from '../../domain/errors/discuss.errors';

export class PrismaDiscussRepository implements DiscussRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findPosts(filters: PostFilters): Promise<PaginatedPosts> {
    const conditions: Prisma.Sql[] = [Prisma.sql`p.is_hidden = false`];

    if (filters.problemId) {
      conditions.push(Prisma.sql`p.problem_id = ${filters.problemId}`);
    }

    if (filters.authorId) {
      conditions.push(Prisma.sql`p.author_id = ${filters.authorId}`);
    }

    if (filters.search) {
      const search = `%${filters.search}%`;

      conditions.push(
        Prisma.sql`(p.title ILIKE ${search} OR p.body ILIKE ${search})`
      );
    }

    const where = Prisma.join(conditions, ' AND ');

    const order =
      filters.sort === 'top'
        ? Prisma.sql`score DESC, p.created_at DESC, p.id ASC`
        : Prisma.sql`p.created_at DESC, p.id ASC`;

    const offset = (filters.page - 1) * filters.limit;

    const [posts, count] = await this.prisma.$transaction([
      this.prisma.$queryRaw<PaginatedPosts['posts']>`
        SELECT
          p.id,
          p.title,
          p.body,
          p.author_id AS "authorId",
          p.problem_id AS "problemId",
          p.is_hidden AS "isHidden",
          p.created_at AS "createdAt",
          p.updated_at AS "updatedAt",
          COALESCE(v.score, 0)::int AS score,
          COALESCE(c.total, 0)::int AS "commentCount"
        FROM posts p
        LEFT JOIN (
          SELECT post_id, SUM(value) AS score
          FROM votes
          GROUP BY post_id
        ) v ON v.post_id = p.id
        LEFT JOIN (
          SELECT post_id, COUNT(*) AS total
          FROM comments
          GROUP BY post_id
        ) c ON c.post_id = p.id
        WHERE ${where}
        ORDER BY ${order}
        LIMIT ${filters.limit}
        OFFSET ${offset}
      `,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT COUNT(*)::int AS total
        FROM posts p
        WHERE ${where}
      `,
    ]);

    return {
      posts,
      total: count[0]?.total ?? 0,
    };
  }

  async findPostById(id: string) {
    return this.prisma.post.findUnique({
      where: { id },
    });
  }

  async createPost(data: CreatePostData) {
    return this.prisma.post.create({
      data,
    });
  }

  async updatePost(id: string, authorId: string, data: UpdatePostData) {
    return this.prisma.$transaction(async tx => {
      const result = await tx.post.updateMany({
        where: {
          id,
          authorId,
          isHidden: false,
        },
        data,
      });

      if (result.count === 0) {
        return null;
      }

      return tx.post.findUnique({
        where: { id },
      });
    });
  }

  async deleteOwnPost(id: string, authorId: string) {
    const result = await this.prisma.post.deleteMany({
      where: { id, authorId },
    });

    return result.count > 0;
  }

  async findComments(postId: string, page: number, limit: number) {
    return this.prisma.comment.findMany({
      where: {
        postId,
        post: { isHidden: false },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    });
  }

  async createComment(postId: string, authorId: string, body: string) {
    return this.prisma.$transaction(async tx => {
      const posts = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM posts
        WHERE id = ${postId} AND is_hidden = false
        FOR UPDATE
      `;

      if (posts.length === 0) {
        throw new PostNotFoundError();
      }

      return tx.comment.create({
        data: { postId, authorId, body },
      });
    });
  }

  async setVote(
    postId: string,
    userId: string,
    value: VoteValue
  ): Promise<Vote> {
    if (value !== -1 && value !== 1) {
      throw new DiscussValidationError('Invalid vote value');
    }

    return this.prisma.$transaction(async tx => {
      const posts = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM posts
        WHERE id = ${postId} AND is_hidden = false
        FOR UPDATE
      `;

      if (posts.length === 0) {
        throw new PostNotFoundError();
      }

      const vote = await tx.vote.upsert({
        where: {
          postId_userId: { postId, userId },
        },
        create: { postId, userId, value },
        update: { value },
      });

      return { ...vote, value };
    });
  }

  async removeVote(postId: string, userId: string) {
    await this.prisma.vote.deleteMany({
      where: {
        postId,
        userId,
        post: { isHidden: false },
      },
    });
  }

  async hidePost(id: string) {
    const result = await this.prisma.post.updateMany({
      where: { id },
      data: { isHidden: true },
    });

    return result.count > 0;
  }

  async deletePostByAdmin(id: string) {
    const result = await this.prisma.post.deleteMany({
      where: { id },
    });

    return result.count > 0;
  }

  async problemExists(id: string) {
    const problem = await this.prisma.problem.findUnique({
      where: { id },
      select: { id: true },
    });

    return problem !== null;
  }
}
