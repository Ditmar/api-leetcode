import { describe, expect, it } from 'vitest';
import { workerSettingsSchema } from '../../src/submissions/worker/worker-settings';

describe('worker startup gate', () => {
  it('refuses implicit or malformed activation even if HTTP intake is enabled', () => {
    for (const enabled of [undefined, 'false', '1', 'TRUE']) {
      expect(
        workerSettingsSchema.safeParse({
          CODE_EXECUTION_QUEUE_ENABLED: 'true',
          CODE_EXECUTION_WORKER_ENABLED: enabled,
          RABBITMQ_URL: 'amqp://broker',
        }).success
      ).toBe(false);
    }
  });
  it('requires an AMQP destination and a safe dedicated queue name', () => {
    expect(
      workerSettingsSchema.safeParse({
        CODE_EXECUTION_WORKER_ENABLED: 'true',
        RABBITMQ_URL: 'https://example.test',
      }).success
    ).toBe(false);
    expect(
      workerSettingsSchema.safeParse({
        CODE_EXECUTION_WORKER_ENABLED: 'true',
        RABBITMQ_URL: 'amqp://broker',
        SUBMISSION_QUEUE_NAME: 'bad queue',
      }).success
    ).toBe(false);
    expect(
      workerSettingsSchema.parse({
        CODE_EXECUTION_WORKER_ENABLED: 'true',
        RABBITMQ_URL: 'amqps://broker',
      }).SUBMISSION_QUEUE_NAME
    ).toBe('leetcode.submissions.v1');
  });
});
