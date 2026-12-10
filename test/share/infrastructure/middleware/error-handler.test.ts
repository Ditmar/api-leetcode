import { AddressInfo } from 'net';
import { Server } from 'http';
import express, { Application } from 'express';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

import { errorHandler } from '../../../../src/share/infrastructure/middleware/error-handler';

const listen = (app: Application): Promise<{ server: Server; url: string }> =>
  new Promise(resolve => {
    const server = app.listen(0, () => {
      const { port } = server.address() as AddressInfo;
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });

describe('errorHandler', () => {
  let server: Server;
  let url: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json({ limit: '5mb' }));
    app.post('/payload', (req, res) => res.status(200).json(req.body));
    app.use(errorHandler);
    ({ server, url } = await listen(app));
  });

  afterAll(() => server.close());

  it('returns 413 when the JSON body exceeds the configured limit', async () => {
    const response = await fetch(`${url}/payload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: 'a'.repeat(5 * 1024 * 1024) }),
    });

    expect(response.status).toBe(413);
  });

  it('keeps malformed JSON requests at 400', async () => {
    const response = await fetch(`${url}/payload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"invalid"',
    });

    expect(response.status).toBe(400);
  });
});
