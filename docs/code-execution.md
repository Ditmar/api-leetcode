# Code execution: queue and worker (API-043)

The API never runs student code. It stores the submission and a job, a RabbitMQ
queue carries only the job id, and a separate worker grades it with Piston and
saves the result. This page explains how the pieces fit and how to run them
locally. The intake and privacy rules are in [submission-intake.md](./submission-intake.md).

## Flow

1. `POST` run or submit validates the body and, in one database transaction,
   saves the submission as `pending` and an outbox job. Per user, at most 3
   jobs can be pending or running and at most 10 requests per minute are
   accepted; above that the API answers 429 with `Retry-After: 60`.
2. The worker relays committed outbox jobs to RabbitMQ. The message is only
   `{ "jobId": "<uuid>" }`: it never carries code or test cases. Messages are
   persistent and the publisher waits for the broker confirmation.
3. The worker consumes the queue with manual ack. It claims the job with a
   database lease (90 s, renewed every 20 s), grades it through the Piston
   `CodeRunner` and saves the result and the counters in one transaction.
   Only after that does it ack the message.
4. The client reads the final status from the submission endpoints.

## Queues

| Queue | Purpose |
| --- | --- |
| `SUBMISSION_QUEUE_NAME` (default `leetcode.submissions.v1`) | Durable quorum queue with the jobs. |
| `<name>.dead` | Dead-letter queue. Malformed or oversized messages (over 1 KiB) go here. |

There is one queue for both modes. The mode (`run` or `submit`) is stored with
the job and the worker decides what to do with it.

## Failures and retries

- **Infrastructure failure** (Piston unavailable, timeout, worker aborted): the
  job is retried up to 3 claims, waiting 1 s, 2 s, 4 s... (max 60 s) between
  attempts. After the last one the submission ends as `system_error` with no
  partial results and no invented grade. The retries live in the database
  (`submission_outbox`), not in a RabbitMQ retry queue.
- **Duplicate message**: a second delivery of a finished or leased job is
  acknowledged without running it again. The result and counters are written once.
- **Worker killed mid-job**: its lease expires and the relay publishes the job
  again, so another worker finishes it. A stale worker cannot overwrite the
  result because its claim token no longer matches.
- **Shutdown (SIGINT/SIGTERM)**: the worker stops taking jobs, aborts the
  running ones without saving a partial success, drains and disconnects.
- **Database or broker outage**: the worker keeps retrying and reconnects.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `CODE_EXECUTION_QUEUE_ENABLED` | `false` | Enables the HTTP intake. |
| `CODE_EXECUTION_WORKER_ENABLED` | `false` | Must be `true` for the worker to start. |
| `RABBITMQ_URL` | none | `amqp://` or `amqps://` URL of the broker. |
| `SUBMISSION_QUEUE_NAME` | `leetcode.submissions.v1` | Name of the jobs queue. |
| `SUBMISSION_WORKER_CONCURRENCY` | `2` | Jobs run at the same time (1-10); it is the consumer prefetch. |

The Piston variables are in `.env.example`.

## Run it locally

1. Start PostgreSQL and RabbitMQ: `npm run db:up`. The management panel is at
   http://localhost:15672 (user `leetcode`, password `leetcode`).
2. Apply the migrations: `npx prisma migrate deploy`.
3. Make sure Piston is reachable (`PISTON_URL`).
4. Set `CODE_EXECUTION_QUEUE_ENABLED=true`, `CODE_EXECUTION_WORKER_ENABLED=true`
   and `RABBITMQ_URL=amqp://leetcode:leetcode@localhost:5672`.
5. Start the API (`npm run dev`) and, in another terminal, the worker:
   `npm run build` and then `npm run worker:submissions`.

## Tests

The worker, retry, duplicate, crash and shutdown cases are in
`test/submissions/submission-worker.postgres.test.ts` and
`test/submissions/queued-submissions.postgres.test.ts`. They need disposable
PostgreSQL and RabbitMQ instances; see submission-intake.md for the variables.
`test/submissions/worker-startup.test.ts` covers the worker settings and runs
with a plain `npm test`.