import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

describe('X-009 - Swagger en producción', () => {
  it('does not expose /docs in production', async () => {
    vi.resetModules();

    vi.doMock('@config', () => ({
      config: {
        app: {
          nodeEnv: 'production',
        },
        security: {
          trustProxy: false,
          corsOrigin: [],
          requestTimeoutMs: 30000,
        },
      },
    }));

    const { createApp } = await import('../../src/app');

    const controllers = {
      auth: {},
      tests: {},
      course: {},
      contests: {},
      problems: {},
      submissions: {},
    };

    const app = createApp({
      controllers: controllers as Parameters<
        typeof createApp
      >[0]['controllers'],
      checkDatabase: async () => {},
    });

    const response = await request(app).get('/docs');

    expect(response.status).toBe(404);

    vi.doUnmock('@config');
    vi.resetModules();
  });
});
