import { Router, RequestHandler } from 'express';
import multer from 'multer';
import { AuthMiddleware } from '../../../auth/infrastructure/middleware/auth-middleware';
import { UserInputError } from '../../application/user-service';
import { UserController } from '../controller/user.controller';

const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AVATAR_SIZE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_AVATAR_TYPES.includes(file.mimetype)) {
      callback(
        new UserInputError('Only JPEG, PNG, and WEBP images are allowed.')
      );
      return;
    }
    callback(null, true);
  },
});

const handleAvatarUpload: RequestHandler = (req, res, next) => {
  avatarUpload.single('avatar')(req, res, error => {
    if (error instanceof multer.MulterError) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      res.status(status).json({
        error: status === 413 ? 'Avatar too large' : 'Invalid avatar upload',
        message: error.message,
      });
      return;
    }
    if (error instanceof UserInputError) {
      res
        .status(400)
        .json({ error: 'Validation error', message: error.message });
      return;
    }
    if (error) {
      next(error);
      return;
    }
    next();
  });
};

export const createUserRoutes = (controller: UserController): Router => {
  const routes = Router();

  /**
   * @swagger
   * /api/users/me:
   *   get:
   *     summary: Get the authenticated user's profile
   *     tags: [Users]
   *     security: [{ bearerAuth: [] }]
   *     responses:
   *       200:
   *         description: Private profile, including the authenticated user's email
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/UserProfile' }
   *       401: { description: Authentication required }
   *       404: { description: User not found }
   */
  routes.get('/me', AuthMiddleware.validateToken, (req, res) =>
    controller.getMe(req, res)
  );

  /**
   * @swagger
   * /api/users/me:
   *   put:
   *     summary: Update the authenticated user's display name and bio
   *     tags: [Users]
   *     security: [{ bearerAuth: [] }]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/UpdateUserProfileRequest' }
   *     responses:
   *       200: { description: Updated profile }
   *       400: { description: Invalid or privileged profile fields }
   *       401: { description: Authentication required }
   */
  routes.put('/me', AuthMiddleware.validateToken, (req, res) =>
    controller.updateMe(req, res)
  );

  /**
   * @swagger
   * /api/users/me/preferences:
   *   get:
   *     summary: Get the authenticated user's editor preferences
   *     tags: [Users]
   *     security: [{ bearerAuth: [] }]
   *     responses:
   *       200:
   *         description: Persisted preferences
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/UserPreferences' }
   *       401: { description: Authentication required }
   */
  routes.get('/me/preferences', AuthMiddleware.validateToken, (req, res) =>
    controller.getPreferences(req, res)
  );

  /**
   * @swagger
   * /api/users/me/preferences:
   *   put:
   *     summary: Update the authenticated user's editor preferences
   *     tags: [Users]
   *     security: [{ bearerAuth: [] }]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/UpdateUserPreferencesRequest' }
   *     responses:
   *       200: { description: Updated preferences }
   *       400: { description: Invalid preference values }
   *       401: { description: Authentication required }
   */
  routes.put('/me/preferences', AuthMiddleware.validateToken, (req, res) =>
    controller.updatePreferences(req, res)
  );

  /**
   * @swagger
   * /api/users/me/avatar:
   *   post:
   *     summary: Upload a JPEG, PNG, or WEBP avatar up to 2 MB
   *     tags: [Users]
   *     security: [{ bearerAuth: [] }]
   *     requestBody:
   *       required: true
   *       content:
   *         multipart/form-data:
   *           schema:
   *             type: object
   *             required: [avatar]
   *             properties:
   *               avatar: { type: string, format: binary }
   *     responses:
   *       200:
   *         description: Persisted avatar URL
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/UploadAvatarResponse' }
   *       400: { description: Invalid image type or content }
   *       401: { description: Authentication required }
   *       413: { description: Avatar exceeds 2 MB }
   */
  routes.post(
    '/me/avatar',
    AuthMiddleware.validateToken,
    handleAvatarUpload,
    (req, res) => controller.uploadAvatar(req, res)
  );

  /**
   * @swagger
   * /api/users/me:
   *   delete:
   *     summary: Delete the authenticated user's account
   *     tags: [Users]
   *     security: [{ bearerAuth: [] }]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/DeleteUserRequest' }
   *     responses:
   *       204: { description: Account and related records deleted }
   *       400: { description: Missing or invalid password confirmation }
   *       401: { description: Invalid confirmation password }
   */
  routes.delete('/me', AuthMiddleware.validateToken, (req, res) =>
    controller.deleteMe(req, res)
  );

  /**
   * @swagger
   * /api/users/{id}/avatar:
   *   get:
   *     summary: Retrieve a user's public avatar
   *     tags: [Users]
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string, format: uuid }
   *     responses:
   *       200: { description: Avatar image }
   *       400: { description: Invalid user ID }
   *       404: { description: Avatar not found }
   */
  routes.get('/:id/avatar', (req, res) => controller.getAvatar(req, res));

  /**
   * @swagger
   * /api/users/{id}:
   *   get:
   *     summary: Get a public user profile
   *     description: Never returns email, password, tokens, or other private fields.
   *     tags: [Users]
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string, format: uuid }
   *     responses:
   *       200: { description: Public profile }
   *       400: { description: Invalid user ID }
   *       404: { description: User not found }
   */
  routes.get('/:id', (req, res) => controller.getById(req, res));

  return routes;
};
