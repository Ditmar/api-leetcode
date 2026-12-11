export const courseSchemas = {
  CourseResponse: {
    type: 'object',
    properties: {
      id: { type: 'string' },
      title: { type: 'string' },
      description: { type: 'string' },
      numberOfLessons: {
        type: 'integer',
        description: 'Número real de lecciones del curso',
      },
      isActive: { type: 'boolean' },
      createdAt: { type: 'string', format: 'date-time' },
    },
  },
  LessonResponse: {
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      title: { type: 'string' },
      content: { type: 'string', description: 'Contenido en Markdown' },
      order: { type: 'integer' },
      problemId: { type: 'string', format: 'uuid', nullable: true },
      completed: { type: 'boolean' },
    },
  },
  LessonsResponse: {
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      data: {
        type: 'array',
        items: { $ref: '#/components/schemas/LessonResponse' },
      },
      meta: {
        type: 'object',
        properties: {
          enrolled: { type: 'boolean' },
          totalLessons: { type: 'integer' },
        },
      },
    },
  },
  CompleteLessonResponse: {
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      data: {
        type: 'object',
        properties: {
          lessonId: { type: 'string', format: 'uuid' },
          completed: { type: 'boolean' },
          progress: {
            type: 'object',
            properties: {
              completedLessons: { type: 'integer' },
              totalLessons: { type: 'integer' },
              percentage: { type: 'integer', minimum: 0, maximum: 100 },
            },
          },
        },
      },
    },
  },
  EnrollRequest: {
    type: 'object',
    properties: {},
  },
  EnrolledCourse: {
    type: 'object',
    properties: {
      id: { type: 'string' },
      title: { type: 'string' },
      description: { type: 'string' },
      numberOfLessons: { type: 'integer' },
      completedLessons: { type: 'integer' },
      progressPercentage: { type: 'integer', minimum: 0, maximum: 100 },
      enrolledAt: { type: 'string', format: 'date-time', nullable: true },
    },
  },
  EnrolledCoursesResponse: {
    type: 'object',
    properties: {
      data: {
        type: 'array',
        items: { $ref: '#/components/schemas/EnrolledCourse' },
      },
      meta: { $ref: '#/components/schemas/PageMetadata' },
      pagination: { $ref: '#/components/schemas/PaginationMeta' },
    },
  },
};
