import { AppError } from '../../../share/domain/errors';

type SessionErrorCode =
  | 'NOT_FOUND'
  | 'EXPIRED'
  | 'CLOSED'
  | 'UNAVAILABLE'
  | 'INVALID_ANSWERS';
const statusByCode: Record<SessionErrorCode, number> = {
  NOT_FOUND: 404,
  EXPIRED: 403,
  CLOSED: 409,
  UNAVAILABLE: 503,
  INVALID_ANSWERS: 400,
};

export class TestSessionError extends AppError {
  declare readonly code: SessionErrorCode;
  constructor(code: SessionErrorCode, message: string) {
    super(message, statusByCode[code], code);
  }
}
