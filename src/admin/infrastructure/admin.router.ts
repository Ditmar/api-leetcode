import { Router } from 'express';
import { AuthMiddleware } from '../../auth/infrastructure/middleware/auth-middleware';
import { requireRole } from '../../auth/infrastructure/middleware/require-role';
import type { AdminController } from './controllers/admin.controller';
import type { AdminResourceController } from './controllers/admin-resource.controller';

/**
 * Admin content routes (API-034), mounted at `/api/admin`.
 * Every route needs a valid token (401) and the `ADMIN` role (403).
 *
 * Each resource has the same five routes:
 *   GET    /{resource}       list, `?page&pageSize&search` → `{ data, meta }`
 *   GET    /{resource}/{id}  detail → `{ data }`
 *   POST   /{resource}       create → 201 `{ data }`
 *   PATCH  /{resource}/{id}  update → `{ data }`
 *   DELETE /{resource}/{id}  delete → 204
 *
 * Delete rules:
 *   - courses: soft delete (`isActive = false`); restore with PATCH `{ isActive: true }`.
 *   - companies: 409 COMPANY_IN_USE while the company has tests.
 *   - tags: 409 TAG_IN_USE while a problem uses the tag.
 *
 * @swagger
 * tags:
 *   - name: Admin
 *     description: Content management for administrators (role ADMIN)
 * /api/admin/{resource}:
 *   parameters:
 *     - { in: path, name: resource, required: true, schema: { type: string, enum: [tags, companies, courses] } }
 *   get:
 *     summary: List a resource (also inactive courses)
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *       - { in: query, name: pageSize, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
 *       - { in: query, name: search, schema: { type: string } }
 *     responses:
 *       200: { description: "`{ data, meta }`" }
 *       400: { description: VALIDATION_ERROR }
 *       401: { description: Not logged in }
 *       403: { description: Not an administrator }
 *   post:
 *     summary: Create a tag `{ name }`, company `{ name, logo? }` or course `{ title, description, isActive? }`
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: "`{ data }`" }
 *       400: { description: VALIDATION_ERROR, with `details` per field }
 *       401: { description: Not logged in }
 *       403: { description: Not an administrator }
 *       409: { description: TAG_NAME_TAKEN }
 * /api/admin/{resource}/{id}:
 *   parameters:
 *     - { in: path, name: resource, required: true, schema: { type: string, enum: [tags, companies, courses] } }
 *     - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *   get:
 *     summary: Read one item
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "`{ data }`" }
 *       404: { description: TAG_NOT_FOUND, COMPANY_NOT_FOUND or COURSE_NOT_FOUND }
 *   patch:
 *     summary: Update some fields
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "`{ data }`" }
 *       400: { description: VALIDATION_ERROR }
 *       404: { description: Not found }
 *       409: { description: TAG_NAME_TAKEN }
 *   delete:
 *     summary: Delete (courses are soft deleted)
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       204: { description: Deleted }
 *       404: { description: Not found }
 *       409: { description: TAG_IN_USE or COMPANY_IN_USE }
 */
export const createAdminRouter = (controller: AdminController): Router => {
  const router = Router();
  router.use(AuthMiddleware.validateToken, requireRole('ADMIN'));

  mountResource(router, '/tags', () => controller.tags);
  mountResource(router, '/companies', () => controller.companies);
  mountResource(router, '/courses', () => controller.courses);

  return router;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyResourceController = AdminResourceController<any, any, any>;

/** The controller is read per request, like the other routers do. */
function mountResource(
  router: Router,
  path: string,
  resource: () => AnyResourceController
): void {
  router.get(path, (req, res) => resource().list(req, res));
  router.get(`${path}/:id`, (req, res) => resource().get(req, res));
  router.post(path, (req, res) => resource().create(req, res));
  router.patch(`${path}/:id`, (req, res) => resource().update(req, res));
  router.delete(`${path}/:id`, (req, res) => resource().remove(req, res));
}
