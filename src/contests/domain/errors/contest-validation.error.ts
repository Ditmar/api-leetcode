export class ContestValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContestValidationError';
  }
}
