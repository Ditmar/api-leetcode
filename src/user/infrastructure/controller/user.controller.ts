import type { Request, Response } from 'express';
import logger from '@logger';
import {
  InvalidConfirmationPasswordError,
  UserInputError,
  UserNotFoundError,
  UserService,
} from '../../application/user-service';

export class UserController {
  constructor(private readonly userService: UserService) {}

  async getMe(req: Request, res: Response): Promise<void> {
    const id = this.getAuthenticatedUserId(req, res);
    if (!id) return;
    try {
      res.status(200).json(await this.userService.getProfile(id, true));
    } catch (error) {
      this.respondError(res, error, 'get authenticated user profile');
    }
  }

  async getById(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params.id;
      res
        .status(200)
        .json(
          await this.userService.getProfile(typeof id === 'string' ? id : '')
        );
    } catch (error) {
      this.respondError(res, error, 'get public user profile');
    }
  }

  async updateMe(req: Request, res: Response): Promise<void> {
    const id = this.getAuthenticatedUserId(req, res);
    if (!id) return;
    try {
      res.status(200).json(await this.userService.updateProfile(id, req.body));
    } catch (error) {
      this.respondError(res, error, 'update user profile');
    }
  }

  async getPreferences(req: Request, res: Response): Promise<void> {
    const id = this.getAuthenticatedUserId(req, res);
    if (!id) return;
    try {
      res.status(200).json(await this.userService.getPreferences(id));
    } catch (error) {
      this.respondError(res, error, 'get user preferences');
    }
  }

  async updatePreferences(req: Request, res: Response): Promise<void> {
    const id = this.getAuthenticatedUserId(req, res);
    if (!id) return;
    try {
      res
        .status(200)
        .json(await this.userService.updatePreferences(id, req.body));
    } catch (error) {
      this.respondError(res, error, 'update user preferences');
    }
  }

  async uploadAvatar(req: Request, res: Response): Promise<void> {
    const id = this.getAuthenticatedUserId(req, res);
    if (!id) return;
    try {
      res.status(200).json(await this.userService.uploadAvatar(id, req.file));
    } catch (error) {
      this.respondError(res, error, 'upload user avatar');
    }
  }

  async getAvatar(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params.id;
      const avatar = await this.userService.getAvatar(
        typeof id === 'string' ? id : ''
      );
      if (!avatar) {
        res.status(404).json({ error: 'Avatar not found' });
        return;
      }
      res
        .status(200)
        .type(avatar.contentType)
        .set('Cache-Control', 'public, max-age=3600')
        .send(Buffer.from(avatar.data));
    } catch (error) {
      this.respondError(res, error, 'get user avatar');
    }
  }

  async deleteMe(req: Request, res: Response): Promise<void> {
    const id = this.getAuthenticatedUserId(req, res);
    if (!id) return;
    try {
      await this.userService.deleteAccount(id, req.body);
      res.status(204).end();
    } catch (error) {
      this.respondError(res, error, 'delete user account');
    }
  }

  private getAuthenticatedUserId(req: Request, res: Response): string | null {
    if (!req.userId) {
      res.status(401).json({ error: 'Authentication required' });
      return null;
    }
    return req.userId;
  }

  private respondError(res: Response, error: unknown, operation: string): void {
    if (error instanceof UserInputError) {
      res
        .status(400)
        .json({ error: 'Validation error', message: error.message });
      return;
    }
    if (error instanceof UserNotFoundError) {
      res.status(404).json({ error: 'User not found', message: error.message });
      return;
    }
    if (error instanceof InvalidConfirmationPasswordError) {
      res.status(401).json({ error: 'Invalid confirmation password' });
      return;
    }

    logger.error({ message: `Failed to ${operation}`, error });
    res.status(500).json({ error: 'Internal server error' });
  }
}
