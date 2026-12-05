export class PostNotFoundError extends Error {
  constructor() {
    super('Post not found');
    this.name = 'PostNotFoundError';
  }
}

export class DiscussForbiddenError extends Error {
  constructor() {
    super('You are not allowed to perform this action');
    this.name = 'DiscussForbiddenError';
  }
}

export class DiscussValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DiscussValidationError';
  }
}

export class DiscussProblemNotFoundError extends Error {
  constructor() {
    super('Associated problem not found');
    this.name = 'DiscussProblemNotFoundError';
  }
}
