/** OpenAPI schemas for the problems module (API-029, ADR-003 contract). */
const difficulty = { type: 'string', enum: ['easy', 'medium', 'hard'] };
const difficultyInput = {
  type: 'string',
  enum: ['easy', 'medium', 'hard', 'EASY', 'MEDIUM', 'HARD'],
  description: 'Case-insensitive.',
};
const json = { description: 'Any JSON value' };

const problemSummary = {
  type: 'object',
  required: [
    'id',
    'number',
    'slug',
    'title',
    'difficulty',
    'tags',
    'acceptanceRate',
    'status',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    number: {
      type: 'integer',
      example: 1,
      description: 'Display number, used for ordering.',
    },
    slug: { type: 'string', example: 'two-sum' },
    title: { type: 'string', example: 'Two Sum' },
    difficulty,
    tags: {
      type: 'array',
      items: { type: 'string' },
      example: ['Array', 'Hash Table'],
    },
    acceptanceRate: { type: 'number', example: 48.5 },
    status: {
      type: 'string',
      enum: ['solved', 'attempted', 'unsolved'],
      description:
        'For the logged-in user. Always `unsolved` for anonymous users.',
    },
  },
};

export const problemSchemas = {
  ProblemSummary: problemSummary,
  ProblemDetail: {
    allOf: [
      { $ref: '#/components/schemas/ProblemSummary' },
      {
        type: 'object',
        properties: {
          description: { type: 'string', description: 'Markdown.' },
          constraints: { type: 'array', items: { type: 'string' } },
          functionName: { type: 'string', nullable: true, example: 'twoSum' },
          examples: {
            type: 'array',
            description:
              'Visible example test cases only. Expected outputs and hidden test cases are never sent (API-016).',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                input: { ...json, example: [[2, 7, 11, 15], 9] },
                explanation: { type: 'string', nullable: true },
                order: { type: 'integer' },
              },
            },
          },
          starterCodes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                language: { type: 'string' },
                code: { type: 'string' },
              },
            },
          },
        },
      },
    ],
  },
  ProblemAdmin: {
    allOf: [
      { $ref: '#/components/schemas/ProblemDetail' },
      { type: 'object', properties: { isPublished: { type: 'boolean' } } },
    ],
  },
  ProblemStats: {
    type: 'object',
    required: ['total', 'byDifficulty'],
    properties: {
      total: { type: 'integer' },
      byDifficulty: {
        type: 'object',
        properties: {
          easy: { type: 'integer' },
          medium: { type: 'integer' },
          hard: { type: 'integer' },
        },
      },
      solved: { type: 'integer', description: 'Only for a logged-in user.' },
      attempted: { type: 'integer', description: 'Only for a logged-in user.' },
      unsolved: { type: 'integer', description: 'Only for a logged-in user.' },
    },
  },
  PageMeta: {
    type: 'object',
    properties: {
      page: { type: 'integer' },
      pageSize: { type: 'integer' },
      total: { type: 'integer' },
      totalPages: { type: 'integer' },
    },
  },
  ApiError: {
    type: 'object',
    required: ['code', 'message'],
    properties: {
      code: { type: 'string', example: 'PROBLEM_NOT_FOUND' },
      message: { type: 'string' },
      details: { type: 'object', additionalProperties: true },
    },
  },
  CreateProblemRequest: {
    type: 'object',
    required: [
      'slug',
      'title',
      'description',
      'difficulty',
      'tags',
      'constraints',
      'functionName',
      'testCases',
      'starterCodes',
    ],
    properties: {
      slug: {
        type: 'string',
        example: 'two-sum',
        pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
      },
      title: { type: 'string' },
      description: { type: 'string', description: 'Markdown.' },
      difficulty: difficultyInput,
      tags: { type: 'array', items: { type: 'string' } },
      constraints: { type: 'array', items: { type: 'string' } },
      functionName: { type: 'string', example: 'twoSum' },
      outputTolerance: { type: 'number', minimum: 0 },
      ignoreOrder: { type: 'boolean', default: false },
      isPublished: { type: 'boolean', default: true },
      testCases: {
        type: 'array',
        description:
          'At least one visible example. An example cannot be hidden.',
        items: {
          type: 'object',
          required: ['input', 'expectedOutput', 'order'],
          properties: {
            input: { type: 'array', items: {}, example: [[2, 7, 11, 15], 9] },
            expectedOutput: { ...json, example: [0, 1] },
            explanation: { type: 'string' },
            isExample: { type: 'boolean', default: false },
            isHidden: {
              type: 'boolean',
              description: 'Default: true for non-examples.',
            },
            order: { type: 'integer', minimum: 0 },
          },
        },
      },
      starterCodes: {
        type: 'array',
        description: 'One per language.',
        items: {
          type: 'object',
          required: ['language', 'code'],
          properties: {
            language: {
              type: 'string',
              enum: [
                'javascript',
                'typescript',
                'python',
                'java',
                'cpp',
                'c',
                'go',
                'rust',
              ],
            },
            code: { type: 'string' },
          },
        },
      },
    },
  },
  UpdateProblemRequest: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      description: { type: 'string' },
      difficulty: difficultyInput,
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'Replaces all tags.',
      },
      constraints: { type: 'array', items: { type: 'string' } },
      isPublished: { type: 'boolean' },
      functionName: { type: 'string' },
      outputTolerance: { type: 'number', minimum: 0 },
      ignoreOrder: { type: 'boolean' },
    },
  },
};
