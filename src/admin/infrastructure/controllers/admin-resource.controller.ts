import type { Request, Response } from 'express';
import type { z } from 'zod';
import type { Page, PageQuery } from '../../domain/admin-content';
import { idParam, pageQuery } from '../admin.schemas';
import { pageMeta, parseOr400, sendAdminError } from '../admin-http';

/** What every admin resource (tags, companies, courses...) offers. */
export interface AdminResourceService<T, Create, Update> {
  list(query: PageQuery): Promise<Page<T>>;
  get(id: string): Promise<T>;
  create(input: Create): Promise<T>;
  update(id: string, input: Update): Promise<T>;
  delete(id: string): Promise<void>;
}

export interface AdminResourceSchemas<
  C extends z.ZodType,
  U extends z.ZodType,
> {
  create: C;
  update: U;
}

/**
 * HTTP adapter for one admin resource (API-034). Responses follow ADR-003:
 * success `{ data, meta? }`, errors `{ code, message, details? }`.
 */
export class AdminResourceController<
  T,
  C extends z.ZodType,
  U extends z.ZodType,
> {
  constructor(
    protected readonly name: string,
    protected readonly service: AdminResourceService<T, z.infer<C>, z.infer<U>>,
    private readonly schemas: AdminResourceSchemas<C, U>
  ) {}

  async list(req: Request, res: Response): Promise<void> {
    const query = parseOr400(
      res,
      pageQuery,
      req.query,
      'Invalid query parameters'
    );
    if (!query) return;

    try {
      const page = await this.service.list(query);
      res.json({
        data: page.items,
        meta: pageMeta(query.page, query.pageSize, page.total),
      });
    } catch (error) {
      sendAdminError(res, error, `listing ${this.name}s`);
    }
  }

  async get(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, idParam, req.params);
    if (!params) return;

    try {
      res.json({ data: await this.service.get(params.id) });
    } catch (error) {
      sendAdminError(res, error, `reading a ${this.name}`);
    }
  }

  async create(req: Request, res: Response): Promise<void> {
    const body = parseOr400(res, this.schemas.create, req.body);
    if (!body) return;

    try {
      res.status(201).json({ data: await this.service.create(body) });
    } catch (error) {
      sendAdminError(res, error, `creating a ${this.name}`);
    }
  }

  async update(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, idParam, req.params);
    if (!params) return;
    const body = parseOr400(res, this.schemas.update, req.body);
    if (!body) return;

    try {
      res.json({ data: await this.service.update(params.id, body) });
    } catch (error) {
      sendAdminError(res, error, `updating a ${this.name}`);
    }
  }

  async remove(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, idParam, req.params);
    if (!params) return;

    try {
      await this.service.delete(params.id);
      res.status(204).send();
    } catch (error) {
      sendAdminError(res, error, `deleting a ${this.name}`);
    }
  }
}
