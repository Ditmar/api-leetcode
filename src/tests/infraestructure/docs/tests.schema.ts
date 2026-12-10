export const testSchemas = {
  TestResponse: {
    type: 'object',
    properties: {
      id: { type: 'string' },
      name: { type: 'string' },
      description: { type: 'string' },
      company: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          logo: { type: 'string', nullable: true },
        },
      },
      difficulty: { type: 'string', enum: ['EASY', 'MEDIUM', 'HARD'] },
      duration: { type: 'integer' },
      totalQuestions: { type: 'integer' },
      questionsByType: {
        type: 'object',
        properties: {
          mcq: { type: 'integer' },
          programming: { type: 'integer' },
        },
      },
      createdAt: { type: 'string', format: 'date-time' },
    },
  },
  TestDetailResponse: {
    // más detallado, con preguntas, etc.
    allOf: [{ $ref: '#/components/schemas/TestResponse' }],
    properties: {
      questions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            type: { type: 'string', enum: ['MCQ', 'PROGRAMMING'] },
            question: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } }, // para MCQ
            // otros campos
          },
        },
      },
    },
  },
  StartTestResponse: {
    type: 'object',
    properties: {
      testId: { type: 'string' },
      startedAt: { type: 'string', format: 'date-time' },
      expiresAt: { type: 'string', format: 'date-time' },
    },
  },
  PublicQuestion: {
    type: 'object',
    required: ['id', 'type', 'text', 'difficulty', 'points', 'order'],
    properties: {
      id: { type: 'string', format: 'uuid' },
      type: { type: 'string', enum: ['MCQ', 'PROGRAMMING'] },
      text: { type: 'string' },
      difficulty: { type: 'string' },
      points: { type: 'integer' },
      timeLimit: { type: 'integer', nullable: true },
      order: { type: 'integer' },
      selectionMode: {
        type: 'string',
        enum: ['SINGLE', 'MULTIPLE'],
        description: 'Present on multiple-choice questions.',
      },
      options: {
        type: 'array',
        items: {
          type: 'object',
          required: ['id', 'text'],
          properties: { id: { type: 'string' }, text: { type: 'string' } },
        },
      },
      programmingData: { type: 'object' },
    },
  },
  SubmitTestRequest: {
    type: 'object',
    required: ['sessionId', 'answers'],
    properties: {
      sessionId: { type: 'string', format: 'uuid' },
      answers: {
        type: 'array',
        maxItems: 100,
        items: {
          type: 'object',
          required: ['questionId'],
          not: { required: ['selectedOption', 'selectedOptions'] },
          properties: {
            questionId: { type: 'string', format: 'uuid' },
            selectedOptions: {
              type: 'array',
              uniqueItems: true,
              items: { type: 'string', minLength: 1, maxLength: 500 },
              example: ['A', 'C'],
              description:
                'Option IDs are trimmed. ASCII letters are uppercased and other characters are compared exactly. An empty array scores zero. SINGLE accepts at most one ID. Unknown or duplicate normalized IDs return 400.',
            },
            selectedOption: {
              type: 'string',
              minLength: 1,
              maxLength: 500,
              deprecated: true,
              description: 'Legacy representation of a one-element selection.',
            },
            code: { type: 'string', maxLength: 50000 },
            language: { type: 'string', maxLength: 50 },
          },
        },
      },
    },
  },
  SubmitTestResponse: {
    type: 'object',
    properties: {
      success: { type: 'boolean', example: true },
      data: {
        type: 'object',
        properties: {
          submissionId: { type: 'string', format: 'uuid' },
          score: { type: 'number' },
          maxScore: { type: 'number' },
          percentage: { type: 'number', nullable: true },
          passed: { type: 'boolean' },
          breakdown: {
            type: 'object',
            properties: {
              correct: { type: 'integer' },
              incorrect: { type: 'integer' },
              total: { type: 'integer' },
            },
          },
          submittedAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
};
