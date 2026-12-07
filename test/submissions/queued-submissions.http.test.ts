import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { describe, expect, it, vi } from 'vitest';
import { config } from '@config';
import { QueueSubmission } from '../../src/submissions/application/queue-submission';
import type { SubmissionReadStore } from '../../src/submissions/application/submission-queries';
import { QueuedSubmissionsController } from '../../src/submissions/infrastructure/controllers/queued-submissions.controller';
import { createSubmissionsRouter } from '../../src/submissions/infrastructure/submissions.router';

const id = '11111111-1111-4111-8111-111111111111';
const token = jwt.sign(
  { id: 'owner', email: 'owner@example.test' },
  config.JWT.secret,
  { algorithm: 'HS256' }
);
const payload = {
  problemId: id,
  language: 'python',
  code: 'def solve(x): return x',
};
// Swagger serves this static document, not the legacy TypeScript descriptors.
const apiDocument = parse(readFileSync('openapi.yaml', 'utf8')) as {
  paths: Record<string, Record<string, { responses: Record<string, unknown> }>>;
};
function documentedResponses(path: string, method: string) {
  const operation = apiDocument.paths[path]?.[method];
  expect(
    operation,
    `Missing OpenAPI operation: ${method} ${path}`
  ).toBeDefined();
  return operation!.responses;
}
function app() {
  const accept = vi.fn().mockResolvedValue('accepted');
  const reads: SubmissionReadStore = {
    getOwned: vi.fn().mockResolvedValue(null),
    listOwned: vi.fn().mockResolvedValue({ items: [], total: 0 }),
  };
  const server = express();
  server.use(express.json());
  server.use(
    '/api',
    createSubmissionsRouter(
      new QueuedSubmissionsController(new QueueSubmission({ accept }), reads)
    )
  );
  return { server, accept, reads };
}
describe('authenticated queued submission routes', () => {
  it('requires a JWT for all intake and read endpoints', async () => {
    const { server, accept } = app();
    for (const path of ['/api/submissions', '/api/submissions/run'])
      expect((await request(server).post(path).send(payload)).status).toBe(401);
    for (const path of ['/api/submissions', `/api/submissions/${id}`])
      expect((await request(server).get(path)).status).toBe(401);
    expect(accept).not.toHaveBeenCalled();
  });
  it('returns 202 only after intake and rejects body ownership tampering', async () => {
    const { server, accept } = app();
    for (const mode of ['submit', 'run']) {
      const response = await request(server)
        .post(`/api/submissions${mode === 'run' ? '/run' : ''}`)
        .set('Authorization', `Bearer ${token}`)
        .send(payload);
      expect(response.status).toBe(202);
      const responses = documentedResponses(
        `/api/submissions${mode === 'run' ? '/run' : ''}`,
        'post'
      );
      expect(responses).toHaveProperty(String(response.status));
      expect(responses).not.toHaveProperty('201');
      expect(response.body.data).toEqual({
        submissionId: expect.any(String),
        status: 'pending',
      });
      expect(
        accept.mock.calls[accept.mock.calls.length - 1]?.[0].submission
      ).toMatchObject({
        userId: 'owner',
        mode,
      });
    }
    expect(
      (
        await request(server)
          .post('/api/submissions')
          .set('Authorization', `Bearer ${token}`)
          .send({ ...payload, userId: 'victim' })
      ).status
    ).toBe(400);
  });
  it('returns indistinguishable 404s and always scopes reads to token identity', async () => {
    const { server, reads } = app();
    const response = await request(server)
      .get(`/api/submissions/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(404);
    expect(documentedResponses('/api/submissions/{id}', 'get')).toHaveProperty(
      String(response.status)
    );
    expect(
      documentedResponses('/api/users/{id}/submissions', 'get')
    ).toHaveProperty('404');
    expect(reads.getOwned).toHaveBeenCalledWith(id, 'owner');
    expect(
      (
        await request(server)
          .get('/api/submissions/not-a-uuid')
          .set('Authorization', `Bearer ${token}`)
      ).body
    ).toEqual(response.body);
    expect(
      (
        await request(server)
          .get('/api/users/victim/submissions')
          .set('Authorization', `Bearer ${token}`)
      ).status
    ).toBe(404);
  });
  it('validates pagination/filters, provides own history and hides storage details', async () => {
    const { server, reads, accept } = app();
    for (const query of [
      '?page=0',
      '?limit=101',
      '?page=1.5',
      '?status=bogus',
      '?userId=victim',
      '?page[]=1',
    ])
      expect(
        (
          await request(server)
            .get(`/api/submissions${query}`)
            .set('Authorization', `Bearer ${token}`)
        ).status
      ).toBe(400);
    const response = await request(server)
      .get('/api/submissions?status=system_error&page=2&limit=5')
      .set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(reads.listOwned).toHaveBeenCalledWith('owner', {
      status: 'system_error',
      page: 2,
      limit: 5,
    });
    expect(response.body.meta).toMatchObject({ currentPage: 2, perPage: 5 });
    expect(documentedResponses('/api/submissions', 'get')['200']).toMatchObject(
      {
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/CodeSubmissionPage' },
          },
        },
      }
    );
    accept.mockResolvedValue('pending_limit');
    const limited = await request(server)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBe('60');
    accept.mockRejectedValue(new Error('private database details'));
    const failed = await request(server)
      .post('/api/submissions')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);
    expect(failed.status).toBe(503);
    expect(JSON.stringify(failed.body)).not.toContain('private');
  });
});
