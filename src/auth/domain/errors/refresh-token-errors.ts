import { NotFoundError, UnauthorizedError } from '../../../share/domain/errors';

export class RefreshTokenNotFoundError extends NotFoundError {
  constructor(message: string = 'Refresh token not found') {
    super(message);
  }
}

export class RefreshTokenExpiredError extends UnauthorizedError {
  constructor(message: string = 'Refresh token has expired') {
    super(message);
  }
}

export class RefreshTokenRevokedError extends UnauthorizedError {
  constructor(message: string = 'Refresh token has been revoked') {
    super(message);
  }
}

export class InvalidRefreshTokenError extends UnauthorizedError {
  constructor(message: string = 'Invalid refresh token') {
    super(message);
  }
}
