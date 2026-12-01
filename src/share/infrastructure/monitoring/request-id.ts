import { Request } from 'express';

export const getRequestId = (req: Request): string | undefined => {
  const id = (req as Request & { id?: unknown }).id;
  if (typeof id === 'string' && id) return id;
  if (typeof id === 'number') return String(id);

  const header = req.headers['x-request-id'];
  const value = Array.isArray(header) ? header[0] : header;
  return value || undefined;
};
