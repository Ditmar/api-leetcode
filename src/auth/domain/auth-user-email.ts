export const authEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AuthUserEmail {
  constructor(private readonly value: string) {
    if (!value || value.trim() === '') {
      throw new Error('Email cannot be empty');
    }
    if (!authEmailPattern.test(value)) {
      throw new Error('Invalid email format');
    }
  }

  getValue(): string {
    return this.value;
  }
}
