import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

type RequestPart = 'params' | 'query' | 'body';
type RequestSchemas = Partial<Record<RequestPart, ZodType>>;

export const validate = (schemas: RequestSchemas): RequestHandler => {
  return (req, res, next) => {
    const errors: { field: string; message: string }[] = [];
    const parsed: Partial<Record<RequestPart, unknown>> = {};

    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(req[part]);
      if (result.success) {
        parsed[part] = result.data;
        continue;
      }

      for (const issue of result.error.issues) {
        errors.push({
          field: [part, ...issue.path].join('.'),
          message: issue.message,
        });
      }
    }

    if (errors.length > 0) {
      res
        .status(400)
        .json({ success: false, error: 'Validation error', errors });
      return;
    }

    Object.assign(req, parsed);
    next();
  };
};
