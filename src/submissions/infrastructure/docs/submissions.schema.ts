import { submissionStatuses } from '../../application/submission-queries';

export const submissionSchemas = {
  CodeSubmissionRequest: {
    type: 'object',
    additionalProperties: false,
    required: ['problemId', 'language', 'code'],
    properties: {
      problemId: { type: 'string', format: 'uuid' },
      language: {
        type: 'string',
        enum: ['javascript', 'python'],
      },
      code: {
        type: 'string',
        minLength: 1,
        maxLength: 20000,
        description: 'Also limited to 20000 UTF-8 bytes; nonblank.',
      },
    },
  },
  QueuedCodeSubmission: {
    type: 'object',
    required: ['data'],
    properties: {
      data: {
        type: 'object',
        required: ['submissionId', 'status'],
        properties: {
          submissionId: { type: 'string', format: 'uuid' },
          status: { type: 'string', enum: ['pending'] },
        },
      },
    },
  },
  CodeSubmission: {
    type: 'object',
    required: [
      'id',
      'problemId',
      'language',
      'code',
      'status',
      'submittedAt',
      'totalTests',
      'passedTests',
      'testResults',
    ],
    properties: {
      id: { type: 'string', format: 'uuid' },
      problemId: { type: 'string', format: 'uuid' },
      language: { type: 'string' },
      code: { type: 'string' },
      status: { type: 'string', enum: [...submissionStatuses] },
      submittedAt: { type: 'string', format: 'date-time' },
      runtime: { type: 'number' },
      memory: { type: 'number' },
      totalTests: { type: 'integer' },
      passedTests: { type: 'integer' },
      testResults: {
        type: 'array',
        items: {
          oneOf: [
            {
              type: 'object',
              additionalProperties: false,
              required: ['passed'],
              properties: { passed: { type: 'boolean' } },
              description:
                'Hidden or unrecognized case: no inputs, outputs or diagnostics.',
            },
            {
              type: 'object',
              additionalProperties: false,
              required: ['passed', 'input', 'expectedOutput', 'actualOutput'],
              properties: {
                passed: { type: 'boolean' },
                input: { type: 'string' },
                expectedOutput: { type: 'string' },
                actualOutput: { type: 'string' },
                runtime: { type: 'number' },
                stdout: { type: 'string', maxLength: 4096 },
              },
            },
          ],
        },
      },
    },
  },
};
const errors = {
  '400': { description: 'Invalid payload or filters' },
  '401': { description: 'JWT required' },
  '404': {
    description:
      'Missing, unpublished or not owned; ownership is not disclosed',
  },
  '429': {
    description:
      '3 pending jobs or 10 requests/minute reached; Retry-After: 60',
  },
  '503': {
    description: 'Queue disabled or storage unavailable; no false acceptance',
  },
};
const create = (mode: string) => ({
  tags: ['Code submissions'],
  summary: `Queue a ${mode} attempt`,
  description:
    'Returns only after submission and outbox job commit atomically. CODE_EXECUTION_QUEUE_ENABLED defaults to false until API-043 relay/worker readiness is verified.',
  requestBody: {
    required: true,
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/CodeSubmissionRequest' },
      },
    },
  },
  responses: {
    '202': {
      description: 'Durably accepted',
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/QueuedCodeSubmission' },
        },
      },
    },
    ...errors,
  },
});
export const submissionPaths = {
  '/api/submissions': {
    post: create('submit'),
    get: {
      tags: ['Code submissions'],
      summary: 'List own submit history (practice runs excluded)',
      parameters: [
        {
          in: 'query',
          name: 'page',
          schema: { type: 'integer', minimum: 1, maximum: 100000, default: 1 },
        },
        {
          in: 'query',
          name: 'limit',
          schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
        },
        {
          in: 'query',
          name: 'problemId',
          schema: { type: 'string', format: 'uuid' },
        },
        {
          in: 'query',
          name: 'language',
          schema: {
            type: 'string',
            enum: ['javascript', 'python', 'java', 'cpp'],
          },
        },
        {
          in: 'query',
          name: 'status',
          schema: { type: 'string', enum: [...submissionStatuses] },
        },
      ],
      responses: {
        '200': {
          description:
            '{data:{items:CodeSubmission[],page,limit,total,totalPages},meta:{currentPage,perPage,totalCount,pageCount}}',
        },
        ...errors,
      },
    },
  },
  '/api/submissions/run': { post: create('visible-example run') },
  '/api/submissions/{id}': {
    get: {
      tags: ['Code submissions'],
      summary: 'Read own submission or practice run',
      parameters: [
        {
          in: 'path',
          name: 'id',
          required: true,
          schema: { type: 'string', format: 'uuid' },
        },
      ],
      responses: {
        '200': {
          description: 'Owned result',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/CodeSubmission' },
                },
              },
            },
          },
        },
        ...errors,
      },
    },
  },
};
