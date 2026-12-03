import { z } from 'zod';
import { authEmailPattern } from '../../domain/auth-user-email';

const nonBlank = z.string().regex(/\S/, 'Expected a non-blank value');

export const loginBodySchema = z.object({
  email: z.string().regex(authEmailPattern, 'Invalid email format'),
  password: nonBlank,
});

export const signupBodySchema = z.preprocess(
  body => {
    if (typeof body !== 'object' || body === null || !('username' in body)) {
      return body;
    }

    return {
      ...body,
      name: body.username ?? ('name' in body ? body.name : undefined),
    };
  },
  loginBodySchema.extend({
    name: nonBlank.min(3),
    password: nonBlank.min(6),
  })
);

export const refreshTokenBodySchema = z.object({
  refreshToken: nonBlank,
});
