import { describe, expect, it, vi } from 'vitest';
import { useIntegrationContext } from './support/test-context';

describe('health and fallback routes', () => {
  const { prisma, api } = useIntegrationContext();

  it('GET /health and /health/live answer 200', async () => {
    for (const path of ['/health', '/health/live']) {
      const res = await api().get(path);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        status: 'OK',
        uptime: expect.any(Number),
      });
    }
  });

  it('GET /health/ready answers 200 when the database answers', async () => {
    const res = await api().get('/health/ready');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ready', database: 'connected' });
  });

  it('GET /health/ready answers 503 when the database does not answer', async () => {
    const spy = vi
      .spyOn(prisma, '$queryRaw')
      .mockRejectedValueOnce(new Error('down'));
    const res = await api().get('/health/ready');
    spy.mockRestore();
    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      status: 'unavailable',
      database: 'disconnected',
    });
  });

  it('GET / describes the API', async () => {
    const res = await api().get('/');
    expect(res.status).toBe(200);
    expect(res.body.endpoints).toMatchObject({ auth: '/api/auth' });
  });

  it('unknown routes answer 404 with the path', async () => {
    const res = await api().get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: 'Route not found',
      path: '/api/does-not-exist',
    });
  });
});
