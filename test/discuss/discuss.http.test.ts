import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '@config';

import type { DiscussRepository } from '../../src/discuss/domain/repositories/discuss.repository';
import { DiscussUseCases } from '../../src/discuss/application/use-cases/discuss.use-cases';
import { DiscussController } from '../../src/discuss/infrastructure/controllers/discuss.controller';
import { createDiscussRouter } from '../../src/discuss/infrastructure/discuss.router';

const authorId = '11111111-1111-4111-8111-111111111111';
const otherUserId = '22222222-2222-4222-8222-222222222222';
const postId = '33333333-3333-4333-8333-333333333333';

const post = {
  id: postId,
  title: 'Discuss test',
  body: '**Hello Discuss**',
  authorId,
  problemId: null,
  isHidden: false,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const repository = {
  findPosts: vi.fn<DiscussRepository['findPosts']>(),
  findPostById: vi.fn<DiscussRepository['findPostById']>(),
  createPost: vi.fn<DiscussRepository['createPost']>(),
  updatePost: vi.fn<DiscussRepository['updatePost']>(),
  deleteOwnPost: vi.fn<DiscussRepository['deleteOwnPost']>(),
  findComments: vi.fn<DiscussRepository['findComments']>(),
  createComment: vi.fn<DiscussRepository['createComment']>(),
  setVote: vi.fn<DiscussRepository['setVote']>(),
  removeVote: vi.fn<DiscussRepository['removeVote']>(),
  hidePost: vi.fn<DiscussRepository['hidePost']>(),
  deletePostByAdmin: vi.fn<DiscussRepository['deletePostByAdmin']>(),
  problemExists: vi.fn<DiscussRepository['problemExists']>(),
};

const tokenFor = (id: string): string =>
  jwt.sign({ id, email: 'discuss@example.com' }, config.JWT.secret, {
    algorithm: 'HS256',
    expiresIn: '5m',
  });

const buildApp = () => {
  const app = express();
  app.use(express.json());

  const useCases = new DiscussUseCases(repository);
  const controller = new DiscussController(useCases);

  app.use('/api/discuss', createDiscussRouter(controller));

  return app;
};

describe('Discuss HTTP endpoints', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    repository.findPostById.mockResolvedValue(post);
  });

  it('allows public access to the post list', async () => {
    repository.findPosts.mockResolvedValue({
      posts: [],
      total: 0,
    });

    const response = await request(buildApp()).get('/api/discuss/posts');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toEqual([]);
  });

  it('rejects post creation without a JWT', async () => {
    const response = await request(buildApp())
      .post('/api/discuss/posts')
      .set('x-user-id', authorId)
      .send({ title: 'Unauthorized', body: 'Test' });

    expect(response.status).toBe(401);
    expect(repository.createPost).not.toHaveBeenCalled();
  });

  it('creates a post with the authenticated author', async () => {
    repository.createPost.mockResolvedValue(post);

    const response = await request(buildApp())
      .post('/api/discuss/posts')
      .set('Authorization', `Bearer ${tokenFor(authorId)}`)
      .send({ title: post.title, body: post.body });

    expect(response.status).toBe(201);
    expect(response.body.data.authorId).toBe(authorId);
    expect(response.body.data.bodyHtml).toContain(
      '<strong>Hello Discuss</strong>'
    );

    expect(repository.createPost).toHaveBeenCalledWith(
      expect.objectContaining({ authorId })
    );
  });

  it('rejects an author supplied by the client', async () => {
    const response = await request(buildApp())
      .post('/api/discuss/posts')
      .set('Authorization', `Bearer ${tokenFor(authorId)}`)
      .send({
        title: 'Invalid author',
        body: 'Test',
        authorId: otherUserId,
      });

    expect(response.status).toBe(400);
    expect(repository.createPost).not.toHaveBeenCalled();
  });

  it('forbids editing another users post', async () => {
    const response = await request(buildApp())
      .patch(`/api/discuss/posts/${postId}`)
      .set('Authorization', `Bearer ${tokenFor(otherUserId)}`)
      .send({ title: 'Unauthorized modification' });

    expect(response.status).toBe(403);
    expect(repository.updatePost).not.toHaveBeenCalled();
  });

  it('forbids deleting another users post', async () => {
    const response = await request(buildApp())
      .delete(`/api/discuss/posts/${postId}`)
      .set('Authorization', `Bearer ${tokenFor(otherUserId)}`);

    expect(response.status).toBe(403);
    expect(repository.deleteOwnPost).not.toHaveBeenCalled();
  });

  it('allows owners to edit their posts', async () => {
    repository.updatePost.mockResolvedValue({
      ...post,
      title: 'Updated title',
    });

    const response = await request(buildApp())
      .patch(`/api/discuss/posts/${postId}`)
      .set('Authorization', `Bearer ${tokenFor(authorId)}`)
      .send({ title: 'Updated title' });

    expect(response.status).toBe(200);
    expect(response.body.data.title).toBe('Updated title');

    expect(repository.updatePost).toHaveBeenCalledWith(postId, authorId, {
      title: 'Updated title',
    });
  });

  it('allows owners to delete their posts', async () => {
    repository.deleteOwnPost.mockResolvedValue(true);

    const response = await request(buildApp())
      .delete(`/api/discuss/posts/${postId}`)
      .set('Authorization', `Bearer ${tokenFor(authorId)}`);

    expect(response.status).toBe(204);
    expect(repository.deleteOwnPost).toHaveBeenCalledWith(postId, authorId);
  });

  it('allows authenticated users to create comments', async () => {
    repository.createComment.mockResolvedValue({
      id: '44444444-4444-4444-8444-444444444444',
      postId,
      authorId: otherUserId,
      body: '**Great solution**',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const response = await request(buildApp())
      .post(`/api/discuss/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${tokenFor(otherUserId)}`)
      .send({ body: '**Great solution**' });

    expect(response.status).toBe(201);
    expect(response.body.data.authorId).toBe(otherUserId);
    expect(response.body.data.bodyHtml).toContain(
      '<strong>Great solution</strong>'
    );
  });

  it('does not expose hidden posts', async () => {
    repository.findPostById.mockResolvedValue({
      ...post,
      isHidden: true,
    });

    const response = await request(buildApp()).get(
      `/api/discuss/posts/${postId}`
    );

    expect(response.status).toBe(404);
  });

  it('limits post creation to five requests per user', async () => {
    repository.createPost.mockResolvedValue(post);

    const app = buildApp();
    const token = tokenFor(authorId);

    for (let i = 0; i < 5; i++) {
      const response = await request(app)
        .post('/api/discuss/posts')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'Rate limit test', body: 'Test' });

      expect(response.status).toBe(201);
    }

    const response = await request(app)
      .post('/api/discuss/posts')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Rate limit test', body: 'Test' });

    expect(response.status).toBe(429);
    expect(repository.createPost).toHaveBeenCalledTimes(5);
  });
});
