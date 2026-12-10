import type { Request, Response } from 'express';
import type { ManageTests } from '../../application/manage-tests';
import {
  copyTestBody,
  createTestBody,
  idParam,
  updateTestBody,
} from '../admin.schemas';
import { parseOr400, sendAdminError } from '../admin-http';
import { AdminResourceController } from './admin-resource.controller';

/** The five resource routes for tests, plus `POST /tests/{id}/copy`. */
export class AdminTestsController extends AdminResourceController<
  Awaited<ReturnType<ManageTests['get']>>,
  typeof createTestBody,
  typeof updateTestBody
> {
  constructor(private readonly tests: ManageTests) {
    super('test', tests, { create: createTestBody, update: updateTestBody });
  }

  async copy(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, idParam, req.params);
    if (!params) return;
    const body = parseOr400(res, copyTestBody, req.body);
    if (!body) return;

    try {
      res
        .status(201)
        .json({ data: await this.tests.copy(params.id, body.name) });
    } catch (error) {
      sendAdminError(res, error, 'copying a test');
    }
  }
}
