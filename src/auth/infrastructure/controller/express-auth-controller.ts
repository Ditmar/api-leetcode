import { Request, Response } from 'express';
import logger from '@logger';
import { AuthSignup } from '../../application/auth-signup/auth-signup';
import { AuthLogin } from '../../application/auth-login/auth-login';
import { AuthGetMe } from '../../application/auth-get-me/auth-get-me';
import { AuthRefreshToken } from '../../application/auth-refresh-token/auth-refresh-token';
import { AuthLogout } from '../../application/auth-logout/auth-logout';

//  FIX: Use dependency injection instead of global singleton
export class ExpressAuthController {
  constructor(
    private signupUseCase: AuthSignup,
    private loginUseCase: AuthLogin,
    private getMeUseCase: AuthGetMe,
    private refreshTokenUseCase: AuthRefreshToken,
    private logoutUseCase: AuthLogout
  ) {}

  async signup(req: Request, res: Response): Promise<void> {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      res.status(400).json({
        error: 'Missing required fields',
        message: 'Name, email and password are required',
      });
      return;
    }

    const user = await this.signupUseCase.execute(name, email, password);

    logger.info(`User registered successfully: ${user.email.getValue()}`);

    res.status(201).json({
      message: 'User registered successfully',
      user: user.toJSON(),
    });
  }

  async login(req: Request, res: Response): Promise<void> {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({
        error: 'Missing required fields',
        message: 'Email and password are required',
      });
      return;
    }

    const result = await this.loginUseCase.execute(email, password);

    logger.info(`User logged in successfully: ${email}`);

    res.status(200).json(result);
  }

  async getMe(req: Request, res: Response): Promise<void> {
    const userId = req.userId;

    if (!userId) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'User ID not found in token',
      });
      return;
    }

    const user = await this.getMeUseCase.execute(userId);

    res.status(200).json(user);
  }

  async refreshToken(req: Request, res: Response): Promise<void> {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      res.status(400).json({
        error: 'Missing required fields',
        message: 'Refresh token is required',
      });
      return;
    }

    const result = await this.refreshTokenUseCase.execute(refreshToken);

    logger.info('Access token refreshed successfully');

    res.status(200).json(result);
  }

  async logout(req: Request, res: Response): Promise<void> {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      res.status(400).json({
        error: 'Missing required fields',
        message: 'Refresh token is required',
      });
      return;
    }

    await this.logoutUseCase.execute(refreshToken);

    logger.info('User logged out successfully');

    res.status(200).json({
      message: 'Logged out successfully',
    });
  }
}
