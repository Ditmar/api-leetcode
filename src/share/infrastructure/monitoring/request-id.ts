import { Request } from 'express';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

export const isValidRequestId = (value: string): boolean =>
  REQUEST_ID_PATTERN.test(value);

export const getRequestId = (req: Request): string | undefined => {
  const id = (req as Request & { id?: unknown }).id;
  if (typeof id === 'string' && id) return id;
  if (typeof id === 'number') return String(id);

  const header = req.headers['x-request-id'];
  const value = Array.isArray(header) ? header[0] : header;
  return value && isValidRequestId(value) ? value : undefined;
};
