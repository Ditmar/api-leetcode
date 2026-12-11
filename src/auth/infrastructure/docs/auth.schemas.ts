export const authSchemas = {
  SignupRequest: {
    type: 'object',
    required: ['username', 'email', 'password'],
    properties: {
      username: {
        type: 'string',
        example: 'Juan Perez',
      },
      email: {
        type: 'string',
        example: 'juan@gmail.com',
      },
      password: {
        type: 'string',
        example: '12345678',
      },
    },
  },

  LoginRequest: {
    type: 'object',
    required: ['email', 'password'],
    properties: {
      email: {
        type: 'string',
        example: 'juan@gmail.com',
      },
      password: {
        type: 'string',
        example: '12345678',
      },
    },
  },

  RefreshTokenRequest: {
    type: 'object',
    required: ['refreshToken'],
    properties: {
      refreshToken: {
        type: 'string',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
      },
    },
  },

  LoginResponse: {
    type: 'object',
    properties: {
      data: {
        type: 'object',
        properties: {
          accessToken: {
            type: 'string',
            example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
          },
          refreshToken: {
            type: 'string',
            example: '550e8400-e29b-41d4-a716-446655440000',
          },
          expiresAt: {
            type: 'number',
            description: 'Unix time in milliseconds',
            example: 1792147200000,
          },
          user: { $ref: '#/components/schemas/AuthUser' },
        },
      },
    },
  },

  RefreshResponse: {
    type: 'object',
    properties: {
      data: {
        type: 'object',
        properties: {
          accessToken: {
            type: 'string',
            example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
          },
          refreshToken: {
            type: 'string',
            example: '550e8400-e29b-41d4-a716-446655440000',
          },
          expiresAt: {
            type: 'number',
            description: 'Unix time in milliseconds',
            example: 1792147200000,
          },
          user: { $ref: '#/components/schemas/AuthUser' },
        },
      },
    },
  },

  AuthUser: {
    type: 'object',
    properties: {
      id: {
        type: 'string',
        example: '550e8400-e29b-41d4-a716-446655440000',
      },
      username: {
        type: 'string',
        example: 'juanperez',
      },
      email: {
        type: 'string',
        example: 'juan@gmail.com',
      },
      role: {
        type: 'string',
        enum: ['user', 'admin'],
        example: 'user',
      },
      createdAt: {
        type: 'string',
        example: '2026-11-30T12:00:00.000Z',
      },
    },
  },

  MeResponse: {
    type: 'object',
    properties: {
      data: {
        type: 'object',
        properties: {
          user: { $ref: '#/components/schemas/AuthUser' },
        },
      },
    },
  },

  SignupResponse: {
    type: 'object',
    properties: {
      data: {
        type: 'object',
        properties: {
          user: { $ref: '#/components/schemas/AuthUser' },
        },
      },
    },
  },
};
