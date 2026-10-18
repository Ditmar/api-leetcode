
import { Router } from 'express';
import { ExpressAuthController } from '../controller/express-auth-controller';
import { AuthMiddleware } from '../middleware/auth-middleware';
import {
  loginLimiter,
  refreshLimiter,
  signupLimiter,
} from '../../../share/infrastructure/middleware/rate-limit.middleware';

export const createAuthRoutes = (
  authController: ExpressAuthController
): Router => {
  const authRoutes = Router();

  // Public routes

  /**
   * @swagger
   * /api/auth/signup:
   *   post:
   *     summary: Registrar un nuevo usuario
   *     description: Crea una nueva cuenta de usuario.
   *     tags:
   *       - Auth
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/SignupRequest'
   *     responses:
   *       201:
   *         description: Usuario registrado correctamente
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/SignupResponse'
   *       400:
   *         description: Datos inválidos
   *       409:
   *         description: El usuario ya existe
   */
  authRoutes.post('/signup', signupLimiter, (req, res) =>
    authController.signup(req, res)
  );

  /**
   * @swagger
   * /api/auth/login:
   *   post:
   *     summary: Iniciar sesión
   *     description: Autentica un usuario y devuelve un Access Token y Refresh Token.
   *     tags:
   *       - Auth
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/LoginRequest'
   *     responses:
   *       200:
   *         description: Inicio de sesión exitoso
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/LoginResponse'
   *       401:
   *         description: Credenciales inválidas
   */
  authRoutes.post('/login', loginLimiter, (req, res) =>
    authController.login(req, res)
  );

  /**
   * @swagger
   * /api/auth/refresh:
   *   post:
   *     summary: Renovar Access Token
   *     description: Genera un nuevo Access Token utilizando un Refresh Token válido.
   *     tags:
   *       - Auth
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/RefreshTokenRequest'
   *     responses:
   *       200:
   *         description: Token renovado correctamente
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/RefreshResponse'
   *       401:
   *         description: Refresh Token inválido
   */
  authRoutes.post('/refresh', refreshLimiter, (req, res) =>
    authController.refreshToken(req, res)
  );

  /**
   * @swagger
   * /api/auth/logout:
   *   post:
   *     summary: Cerrar sesión
   *     description: Invalida el Refresh Token del usuario.
   *     tags:
   *       - Auth
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/RefreshTokenRequest'
   *     responses:
   *       204:
   *         description: Sesión cerrada correctamente (sin contenido)
   *       401:
   *         description: No autorizado
   */
  authRoutes.post('/logout', (req, res) =>
    authController.logout(req, res)
  );

  /**
   * @swagger
   * /api/auth/logout-all:
   *   post:
   *     summary: Cerrar todas las sesiones
   *     description: Invalida todos los refresh tokens del usuario autenticado.
   *     tags:
   *       - Auth
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       204:
   *         description: Todas las sesiones cerradas correctamente
   *       401:
   *         description: No autorizado
   */
  authRoutes.post('/logout-all', AuthMiddleware.validateToken, (req, res) =>
    authController.logoutAll(req, res)
  );

  /**
   * @swagger
   * /api/auth/me:
   *   get:
   *     summary: Obtener usuario autenticado
   *     description: Devuelve la información del usuario autenticado mediante JWT.
   *     tags:
   *       - Auth
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Información del usuario
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/MeResponse'
   *       401:
   *         description: Token inválido o expirado
   */
  authRoutes.get('/me', AuthMiddleware.validateToken, (req, res) =>
    authController.getMe(req, res)
  );

  return authRoutes;
};
