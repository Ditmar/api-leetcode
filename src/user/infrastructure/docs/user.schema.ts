export const userSchemas = {
  UserResponse: {
    type: 'object',
    properties: {
      id: { type: 'string', example: 'c0a80101-0000-4000-8000-000000000001' },
      name: { type: 'string', example: 'Juan Pérez' },
      email: { type: 'string', format: 'email', example: 'juan@example.com' },
      createdAt: { type: 'string', format: 'date-time' },
    },
  },
  UserProfile: {
    type: 'object',
    required: ['id', 'username', 'displayName', 'joinedAt'],
    properties: {
      id: { type: 'string', format: 'uuid' },
      username: { type: 'string' },
      displayName: { type: 'string', maxLength: 50 },
      bio: { type: 'string', nullable: true, maxLength: 256 },
      avatarUrl: { type: 'string', nullable: true },
      joinedAt: { type: 'string', format: 'date-time' },
      email: {
        type: 'string',
        format: 'email',
        description: 'Included only in the authenticated user profile.',
      },
    },
  },
  UserPreferences: {
    type: 'object',
    required: ['defaultLanguage', 'theme', 'editorFontSize', 'editorTabSize'],
    properties: {
      defaultLanguage: {
        type: 'string',
        enum: ['javascript', 'python', 'java', 'cpp'],
      },
      theme: { type: 'string', enum: ['light', 'dark', 'system'] },
      editorFontSize: { type: 'integer', minimum: 12, maximum: 24 },
      editorTabSize: { type: 'integer', enum: [2, 4] },
    },
  },
  UpdateUserProfileRequest: {
    type: 'object',
    minProperties: 1,
    additionalProperties: false,
    properties: {
      displayName: { type: 'string', maxLength: 50 },
      bio: { type: 'string', maxLength: 256 },
    },
  },
  UpdateUserPreferencesRequest: {
    type: 'object',
    minProperties: 1,
    additionalProperties: false,
    properties: {
      defaultLanguage: {
        type: 'string',
        enum: ['javascript', 'python', 'java', 'cpp'],
      },
      theme: { type: 'string', enum: ['light', 'dark', 'system'] },
      editorFontSize: { type: 'integer', minimum: 12, maximum: 24 },
      editorTabSize: { type: 'integer', enum: [2, 4] },
    },
  },
  DeleteUserRequest: {
    type: 'object',
    required: ['confirmationPassword'],
    additionalProperties: false,
    properties: {
      confirmationPassword: { type: 'string', minLength: 6 },
    },
  },
  UploadAvatarResponse: {
    type: 'object',
    required: ['avatarUrl'],
    properties: {
      avatarUrl: { type: 'string' },
    },
  },
};
