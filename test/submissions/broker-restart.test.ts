import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import amqp from 'amqplib';
import { expect, it } from 'vitest';
import { RabbitSubmissionBroker } from '../../src/submissions/worker/rabbit-submission-broker';

// Run this file alone. Only the explicitly named disposable local broker restarts.
it.skipIf(process.env.RABBIT_TEST_RESTART !== '1')(
  'confirmed message survives a real disposable broker restart',
  async () => {
    const raw = process.env.RABBIT_TEST_URL!;
    const url = new URL(raw);
    if (url.hostname !== '127.0.0.1' || url.port !== '56731')
      throw new Error('Restart test requires the dedicated local broker');
    const queue = `api031.restart.${randomUUID()}`;
    const jobId = randomUUID();
    let broker = await RabbitSubmissionBroker.connect(raw, queue);
    try {
      await broker.publish(jobId);
      await broker.close();
      await promisify(execFile)(
        'docker',
        ['restart', 'samira-api031-test-rabbit'],
        { windowsHide: true, timeout: 30000 }
      );
      await expect
        .poll(
          async () => {
            try {
              broker = await RabbitSubmissionBroker.connect(raw, queue);
              return true;
            } catch {
              return false;
            }
          },
          { timeout: 30000, interval: 500 }
        )
        .toBe(true);
      const conn = await amqp.connect(raw);
      try {
        const ch = await conn.createChannel();
        const message = await ch.get(queue, { noAck: false });
        expect(message).not.toBe(false);
        if (!message) throw new Error('Durable message missing');
        expect(JSON.parse(message.content.toString('utf8'))).toEqual({ jobId });
        expect(message.properties.deliveryMode).toBe(2);
        ch.ack(message);
        await ch.deleteQueue(queue);
        await ch.deleteQueue(`${queue}.dead`);
      } finally {
        await conn.close();
      }
    } finally {
      await broker.close();
    }
  },
  60000
);
