export const discussSchemas = {
  DiscussPostResponse: {
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      title: { type: 'string' },
      body: {
        type: 'string',
        description: 'Markdown original no confiable',
      },
      bodyHtml: {
        type: 'string',
        description: 'HTML sanitizado por la API',
      },
      authorId: { type: 'string', format: 'uuid' },
      problemId: {
        type: 'string',
        format: 'uuid',
        nullable: true,
      },
      isHidden: { type: 'boolean' },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: { type: 'string', format: 'date-time' },
    },
  },

  DiscussPostSummary: {
    allOf: [
      { $ref: '#/components/schemas/DiscussPostResponse' },
      {
        type: 'object',
        properties: {
          score: { type: 'integer' },
          commentCount: { type: 'integer', minimum: 0 },
        },
      },
    ],
  },

  DiscussCommentResponse: {
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      body: { type: 'string' },
      bodyHtml: { type: 'string' },
      postId: { type: 'string', format: 'uuid' },
      authorId: { type: 'string', format: 'uuid' },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: { type: 'string', format: 'date-time' },
    },
  },

  DiscussVoteResponse: {
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      postId: { type: 'string', format: 'uuid' },
      userId: { type: 'string', format: 'uuid' },
      value: { type: 'integer', enum: [-1, 1] },
      createdAt: { type: 'string', format: 'date-time' },
    },
  },

  CreateDiscussPostRequest: {
    type: 'object',
    required: ['title', 'body'],
    additionalProperties: false,
    properties: {
      title: {
        type: 'string',
        minLength: 1,
        maxLength: 200,
        example: 'My Two Sum solution',
      },
      body: {
        type: 'string',
        minLength: 1,
        maxLength: 10000,
        example: '**My solution**',
      },
      problemId: { type: 'string', format: 'uuid' },
    },
  },

  UpdateDiscussPostRequest: {
    type: 'object',
    minProperties: 1,
    additionalProperties: false,
    properties: {
      title: { type: 'string', minLength: 1, maxLength: 200 },
      body: { type: 'string', minLength: 1, maxLength: 10000 },
    },
  },

  CreateDiscussCommentRequest: {
    type: 'object',
    required: ['body'],
    additionalProperties: false,
    properties: {
      body: {
        type: 'string',
        minLength: 1,
        maxLength: 2000,
        example: '**Excellent solution!**',
      },
    },
  },

  DiscussVoteRequest: {
    type: 'object',
    required: ['value'],
    additionalProperties: false,
    properties: {
      value: { type: 'integer', enum: [-1, 1], example: 1 },
    },
  },

  DiscussPagination: {
    type: 'object',
    properties: {
      page: { type: 'integer' },
      limit: { type: 'integer' },
      total: { type: 'integer' },
      totalPages: { type: 'integer' },
    },
  },

  DiscussError: {
    type: 'object',
    properties: {
      success: { type: 'boolean', example: false },
      error: { type: 'string' },
      message: { type: 'string' },
    },
  },
};
