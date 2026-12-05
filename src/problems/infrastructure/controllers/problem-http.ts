import logger from '@logger';
import { plainToInstance } from 'class-transformer';
import { validate, type ValidationError } from 'class-validator';
import {
  ProblemError,
  ProblemNotFoundError,
  ProblemSlugTakenError,
} from '../../domain/errors/problem-errors';
import type { Response } from 'express';

/** ADR-003 error body: `{ code, message, details? }`. The status is only in HTTP. */
export function sendError(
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

export function sendValidationError(
  res: Response,
  message: string,
  details?: Record<string, unknown>
): void {
  sendError(res, 400, 'VALIDATION_ERROR', message, details);
}

/** Maps module errors; anything else is a 500 without internal details. */
export function sendProblemError(
  res: Response,
  error: unknown,
  action: string
): void {
  if (error instanceof ProblemNotFoundError) {
    sendError(res, 404, error.code, error.message);
    return;
  }
  if (error instanceof ProblemSlugTakenError) {
    sendError(res, 409, error.code, error.message, error.details);
    return;
  }
  if (error instanceof ProblemError) {
    sendError(res, 400, error.code, error.message, error.details);
    return;
  }

  logger.error({ message: `Unexpected error while ${action}`, error });
  sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'Internal server error');
}

/**
 * Validates a request body with class-validator.
 * Returns the DTO, or `null` after answering 400 with `details: { "field.path": "message" }`.
 */
export async function validBody<T extends object>(
  res: Response,
  dtoClass: new () => T,
  body: unknown
): Promise<T | null> {
  const dto = plainToInstance(dtoClass, body ?? {});
  const errors = await validate(dto, { forbidUnknownValues: false });
  if (errors.length === 0) return dto;

  sendValidationError(res, 'Invalid request data', flatten(errors));
  return null;
}

function flatten(
  errors: ValidationError[],
  parent = ''
): Record<string, string> {
  const details: Record<string, string> = {};
  for (const error of errors) {
    const path = parent ? `${parent}.${error.property}` : error.property;
    if (error.constraints) {
      details[path] = Object.values(error.constraints).join(', ');
    }
    if (error.children?.length) {
      Object.assign(details, flatten(error.children, path));
    }
  }
  return details;
}
