import { describe, expect, it, vi } from 'vitest';
import { SubmissionsController } from '../../src/submissions/infrastructure/controllers/submissions.controller';

const createResponse = () => ({
  statusCode: 200,
  body: undefined as unknown,
  status(code: number) {
    this.statusCode = code;
    return this;
  },
  json(payload: unknown) {
    this.body = payload;
    return this;
  },
});

describe('SubmissionsController', () => {
  it('queues a real run using the authenticated user and data envelope', async () => {
    const run = vi.fn().mockResolvedValue({
      submissionId: 'submission-1',
      status: 'pending',
    });
    const controller = new SubmissionsController(
      { run, submit: vi.fn(), getById: vi.fn() } as never,
      { execute: vi.fn() } as never
    );
    const response = createResponse();

    await controller.run(
      {
        body: {
          problemId: 'problem-1',
          language: 'python',
          code: 'print(5)',
        },
        userId: 'user-1',
      } as never,
      response as never
    );

    expect(response.statusCode).toBe(202);
    expect(response.body).toEqual({
      data: { submissionId: 'submission-1', status: 'pending' },
    });
    expect(run).toHaveBeenCalledWith({
      problemId: 'problem-1',
      language: 'python',
      code: 'print(5)',
      userId: 'user-1',
    });
  });

  it('rejects unsupported languages before enqueueing', async () => {
    const submit = vi.fn();
    const controller = new SubmissionsController(
      { run: vi.fn(), submit, getById: vi.fn() } as never,
      { execute: vi.fn() } as never
    );
    const response = createResponse();

    await controller.create(
      {
        body: {
          problemId: 'problem-1',
          language: 'javascript',
          code: 'console.log(5)',
        },
        userId: 'user-1',
      } as never,
      response as never
    );

    expect(response.statusCode).toBe(400);
    expect(submit).not.toHaveBeenCalled();
  });

  it('wraps submission polling responses in the SPA data envelope', async () => {
    const submission = { submissionId: 'submission-1', status: 'accepted' };
    const getById = vi.fn().mockResolvedValue(submission);
    const controller = new SubmissionsController(
      { run: vi.fn(), submit: vi.fn(), getById } as never,
      { execute: vi.fn() } as never
    );
    const response = createResponse();

    await controller.getById(
      { params: { id: 'submission-1' }, userId: 'user-1' } as never,
      response as never
    );

    expect(response.body).toEqual({ data: submission });
    expect(getById).toHaveBeenCalledWith('submission-1', 'user-1');
  });
});
