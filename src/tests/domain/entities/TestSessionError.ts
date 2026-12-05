export class TestSessionError extends Error {
  constructor(
    public readonly code:
      | 'NOT_FOUND'
      | 'EXPIRED'
      | 'CLOSED'
      | 'UNAVAILABLE'
      | 'INVALID_ANSWERS',
    message: string
  ) {
    super(message);
  }
}
