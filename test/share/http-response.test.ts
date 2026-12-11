import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  sendData,
  sendPaginatedData,
} from '../../src/share/infrastructure/http-response';

describe('API success responses', () => {
  it('wraps data and preserves the HTTP status', async () => {
    const app = express();
    app.post('/', (_req, res) => sendData(res.status(201), { id: 'item' }));

    const response = await request(app).post('/').expect(201);

    expect(response.body).toEqual({ data: { id: 'item' } });
  });

  it('serves canonical and legacy pagination during the transition', async () => {
    const app = express();
    app.get('/', (_req, res) =>
      sendPaginatedData(res, [], {
        page: 2,
        limit: 10,
        total: 15,
        totalPages: 2,
      })
    );

    const response = await request(app).get('/').expect(200);

    expect(response.body).toEqual({
      data: [],
      meta: { page: 2, pageSize: 10, total: 15, totalPages: 2 },
      success: true,
      pagination: { page: 2, limit: 10, total: 15, totalPages: 2 },
    });
  });
});
