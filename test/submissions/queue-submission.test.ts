import { describe, expect, it, vi } from 'vitest';
import {
  QueueSubmission,
  type SubmissionIntakeStore,
} from '../../src/submissions/application/queue-submission';
import { InMemoryJobQueue } from '../../src/submissions/infrastructure/services/in-memory-job-queue';

const payload = {
  problemId: '11111111-1111-4111-8111-111111111111',
  language: 'python',
  code: 'def solve(x): return x',
};
const accepted = () => ({
  accept: vi
    .fn<SubmissionIntakeStore['accept']>()
    .mockResolvedValue('accepted'),
});

describe('queued submission intake', () => {
  it('creates a pending submission and a small job, without executing code', async () => {
    const store = accepted();
    const now = new Date('2026-12-03T12:00:00Z');
    const response = await new QueueSubmission(store, () => now).execute(
      'owner',
      'submit',
      payload
    );
    const input = store.accept.mock.calls[0]![0];
    expect(response).toEqual({
      submissionId: input.submission.id,
      status: 'pending',
    });
    expect(input.submission).toMatchObject({
      ...payload,
      userId: 'owner',
      status: 'pending',
      mode: 'submit',
    });
    expect(input.job).toEqual({
      jobId: expect.any(String),
      submissionId: response.submissionId,
      mode: 'submit',
      attempt: 0,
      requestedAt: now.toISOString(),
    });
    expect(input.maximumPending).toBe(3);
    expect(input.maximumPerMinute).toBe(10);
    expect(JSON.stringify(input.job)).not.toContain(payload.code);
  });
  it('rejects missing identity, tampered ownership and invalid payloads before persistence', async () => {
    const store = accepted();
    const intake = new QueueSubmission(store);
    await expect(
      intake.execute(undefined, 'run', payload)
    ).rejects.toMatchObject({ statusCode: 401 });
    for (const body of [
      { ...payload, userId: 'victim' },
      { ...payload, problemId: '../x' },
      { ...payload, language: 'shell' },
      { ...payload, code: ' ' },
      { ...payload, code: 'é'.repeat(11000) },
      { ...payload, status: 'accepted' },
    ]) {
      await expect(intake.execute('owner', 'run', body)).rejects.toMatchObject({
        statusCode: 400,
      });
    }
    expect(store.accept).not.toHaveBeenCalled();
  });
  it.each([
    ['pending_limit', 429],
    ['rate_limit', 429],
    ['problem_not_found', 404],
    ['unavailable', 503],
  ] as const)('maps atomic-store outcome %s', async (outcome, statusCode) => {
    const store: SubmissionIntakeStore = {
      async accept() {
        return outcome;
      },
    };
    await expect(
      new QueueSubmission(store).execute('owner', 'run', payload)
    ).rejects.toMatchObject({ statusCode });
  });
  it('fails closed without disclosing storage errors', async () => {
    const store: SubmissionIntakeStore = {
      async accept() {
        throw new Error('database password');
      },
    };
    await expect(
      new QueueSubmission(store).execute('owner', 'run', payload)
    ).rejects.toMatchObject({
      statusCode: 503,
      message: 'Submission queue unavailable',
    });
  });
  it('fake publication is idempotent and snapshots cannot mutate queued work', async () => {
    const queue = new InMemoryJobQueue();
    const job = {
      jobId: 'job',
      submissionId: 'submission',
      mode: 'run' as const,
      attempt: 0,
      requestedAt: '2026-12-03T12:00:00Z',
    };
    await queue.publish(job);
    job.attempt = 2;
    await queue.publish(job);
    const snapshot = queue.snapshot();
    snapshot[0]!.attempt = 9;
    expect(queue.snapshot()).toEqual([{ ...job, attempt: 0 }]);
  });
});
