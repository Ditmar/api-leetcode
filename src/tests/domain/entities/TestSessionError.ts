export class TestSessionError extends Error {
  constructor(
    public readonly code:
      | 'NOT_FOUND'
      | 'EXPIRED'
      | 'CLOSED'
      | 'INVALID_ANSWERS',
    message: string
  ) {
    super(message);
  }
}
