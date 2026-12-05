import type {
  DiscussRepository,
  PostFilters,
} from '../../domain/repositories/discuss.repository';

import type { VoteValue } from '../../domain/entities/vote.entity';

import {
  PostNotFoundError,
  DiscussForbiddenError,
  DiscussProblemNotFoundError,
} from '../../domain/errors/discuss.errors';

import type { CreatePostInput, UpdatePostInput } from '../dtos/discuss.dto';

export class DiscussUseCases {
  constructor(private readonly repository: DiscussRepository) {}

  async listPosts(filters: PostFilters) {
    return this.repository.findPosts(filters);
  }

  async getPost(id: string) {
    return this.requireVisiblePost(id);
  }

  async createPost(authorId: string, input: CreatePostInput) {
    if (input.problemId) {
      const exists = await this.repository.problemExists(input.problemId);

      if (!exists) {
        throw new DiscussProblemNotFoundError();
      }
    }

    return this.repository.createPost({
      title: input.title,
      body: input.body,
      problemId: input.problemId,
      authorId,
    });
  }

  async updatePost(id: string, authorId: string, input: UpdatePostInput) {
    const post = await this.requireVisiblePost(id);

    if (post.authorId !== authorId) {
      throw new DiscussForbiddenError();
    }

    const updated = await this.repository.updatePost(id, authorId, input);

    if (!updated) {
      throw new PostNotFoundError();
    }

    return updated;
  }

  async deleteOwnPost(id: string, authorId: string) {
    const post = await this.repository.findPostById(id);

    if (!post) {
      throw new PostNotFoundError();
    }

    if (post.authorId !== authorId) {
      throw new DiscussForbiddenError();
    }

    const deleted = await this.repository.deleteOwnPost(id, authorId);

    if (!deleted) {
      throw new PostNotFoundError();
    }
  }

  async listComments(postId: string, page: number, limit: number) {
    await this.requireVisiblePost(postId);

    return this.repository.findComments(postId, page, limit);
  }

  async createComment(postId: string, authorId: string, body: string) {
    await this.requireVisiblePost(postId);

    return this.repository.createComment(postId, authorId, body);
  }

  async vote(postId: string, userId: string, value: VoteValue) {
    await this.requireVisiblePost(postId);

    return this.repository.setVote(postId, userId, value);
  }

  async removeVote(postId: string, userId: string) {
    await this.requireVisiblePost(postId);

    await this.repository.removeVote(postId, userId);
  }

  private async requireVisiblePost(id: string) {
    const post = await this.repository.findPostById(id);

    if (!post || post.isHidden) {
      throw new PostNotFoundError();
    }

    return post;
  }
}
