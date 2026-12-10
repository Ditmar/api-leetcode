import logger from '@logger';
import type { Response } from 'express';
import type { z } from 'zod';
import { isAppError } from '../../share/domain/errors/app-error';

/** ADR-003 error body: `{ code, message, details? }`. */
function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: Record<string, unknown>
): void {
  res
    .status(status)
    .json(details ? { code, message, details } : { code, message });
}

/**
 * Parses `input` with a Zod schema. Returns the value, or `null` after answering
 * 400 VALIDATION_ERROR with `details: { "field.path": "message" }`.
 */
export function parseOr400<S extends z.ZodType>(
  res: Response,
  schema: S,
  input: unknown,
  message = 'Invalid request data'
): z.infer<S> | null {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;

  const details: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const path = issue.path.join('.') || '_';
    details[path] = details[path]
      ? `${details[path]}, ${issue.message}`
      : issue.message;
  }
  sendError(res, 400, 'VALIDATION_ERROR', message, details);
  return null;
}

/** Answers an `AppError` with its status and code; anything else is a plain 500. */
export function sendAdminError(
  res: Response,
  error: unknown,
  action: string
): void {
  if (isAppError(error)) {
    sendError(res, error.statusCode, error.code, error.message, error.details);
    return;
  }
  logger.error({ message: `Unexpected error while ${action}`, error });
  sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'Internal server error');
}

export function pageMeta(page: number, pageSize: number, total: number) {
  return { page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
}
