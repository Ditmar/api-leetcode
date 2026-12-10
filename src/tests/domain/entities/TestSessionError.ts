import { AppError } from '../../../share/domain/errors';

const statusByCode = {
  NOT_FOUND: 404,
  EXPIRED: 403,
  CLOSED: 409,
  INVALID_ANSWERS: 400,
};

export class TestSessionError extends AppError {
  constructor(code: keyof typeof statusByCode, message: string) {
    super(message, statusByCode[code], code);
  }
}
