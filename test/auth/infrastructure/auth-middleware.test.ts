
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

vi.mock('@config', () => ({
  config: {
    JWT: {
      secret: 'test-secret-key',
    },
  },
}));

vi.mock('@logger', () => ({
  default: {
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

import { AuthMiddleware } from '../../../src/auth/infrastructure/middleware/auth-middleware';

const createToken = (payload: Record<string, unknown>) => {
  return jwt.sign(payload, 'test-secret-key', {
    algorithm: 'HS256',
    expiresIn: '1h',
  });
};

const createRequest = (authorization?: string): Request => {
  return {
    headers: authorization ? { authorization } : {},
    path: '/api/tests/test-id',
  } as Request;
};

const createResponse = () => {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
};

describe('AuthMiddleware - User Roles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reconoce correctamente a un administrador', () => {
    const token = createToken({
      id: 'admin-id',
      email: 'admin@example.com',
      role: 'ADMIN',
    });

    const req = createRequest(`Bearer ${token}`);
    const res = createResponse();
    const next = vi.fn();

    AuthMiddleware.optionalValidateToken(req, res, next);

    expect(req.userId).toBe('admin-id');
    expect(req.userRole).toBe('ADMIN');
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('reconoce correctamente a un usuario normal', () => {
    const token = createToken({
      id: 'user-id',
      email: 'user@example.com',
      role: 'USER',
    });

    const req = createRequest(`Bearer ${token}`);
    const res = createResponse();
    const next = vi.fn();

    AuthMiddleware.optionalValidateToken(req, res, next);

    expect(req.userId).toBe('user-id');
    expect(req.userRole).toBe('USER');
    expect(next).toHaveBeenCalledOnce();
  });

  it('considera USER a los tokens antiguos que no contienen rol', () => {
    const token = createToken({
      id: 'legacy-user-id',
      email: 'legacy@example.com',
    });

    const req = createRequest(`Bearer ${token}`);
    const res = createResponse();
    const next = vi.fn();

    AuthMiddleware.optionalValidateToken(req, res, next);

    expect(req.userId).toBe('legacy-user-id');
    expect(req.userRole).toBe('USER');
    expect(next).toHaveBeenCalledOnce();
  });

  it('permite continuar a un visitante sin token', () => {
    const req = createRequest();
    const res = createResponse();
    const next = vi.fn();

    AuthMiddleware.optionalValidateToken(req, res, next);

    expect(req.userId).toBeUndefined();
    expect(req.userRole).toBeUndefined();
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('rechaza una solicitud sin token cuando la autenticación es obligatoria', () => {
    const req = createRequest();
    const res = createResponse();
    const next = vi.fn();

    AuthMiddleware.validateToken(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('rechaza un token modificado para intentar obtener ADMIN', () => {
    const token = createToken({
      id: 'user-id',
      email: 'user@example.com',
      role: 'USER',
    });

    const [header, payload, signature] = token.split('.');

    const decodedPayload = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );

    decodedPayload.role = 'ADMIN';

    const modifiedPayload = Buffer.from(
      JSON.stringify(decodedPayload)
    ).toString('base64url');

    const modifiedToken = `${header}.${modifiedPayload}.${signature}`;

    const req = createRequest(`Bearer ${modifiedToken}`);
    const res = createResponse();
    const next = vi.fn();

    AuthMiddleware.optionalValidateToken(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
    expect(req.userRole).toBeUndefined();
  });

  it('rechaza un token con un rol no permitido', () => {
    const token = createToken({
      id: 'user-id',
      email: 'user@example.com',
      role: 'SUPERADMIN',
    });

    const req = createRequest(`Bearer ${token}`);
    const res = createResponse();
    const next = vi.fn();

    AuthMiddleware.optionalValidateToken(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Invalid token',
      message: 'Invalid user role',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('rechaza un token inválido', () => {
    const req = createRequest('Bearer token-invalido');
    const res = createResponse();
    const next = vi.fn();

    AuthMiddleware.optionalValidateToken(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });
});
