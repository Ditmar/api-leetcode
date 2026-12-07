import type { Response } from 'express';

interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

type LegacyPagination = Omit<PaginationMeta, 'pageSize'> & { limit: number };

export function sendData<T>(
  res: Response,
  data: T,
  meta?: PaginationMeta,
  legacyPagination?: LegacyPagination
): void {
  res.json({
    data,
    ...(meta && { meta }),
    // Preserve legacy fields for SPA clients during the ADR-003 transition.
    ...(legacyPagination && { success: true, pagination: legacyPagination }),
  });
}

export function sendPaginatedData<T>(
  res: Response,
  data: T[],
  pagination: LegacyPagination
): void {
  const { limit, ...meta } = pagination;
  sendData(res, data, { ...meta, pageSize: limit }, pagination);
}
