import bcrypt from 'bcrypt';
import type {
  UserPreferences,
  UserProfileRecord,
  UserRepository,
} from '../domain/user.repository';

const LANGUAGES = ['javascript', 'python', 'java', 'cpp'] as const;
const THEMES = ['light', 'dark', 'system'] as const;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_DISPLAY_NAME_LENGTH = 50;
const MAX_BIO_LENGTH = 256;
const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024;
const AVATAR_URL = (id: string): string => `/api/users/${id}/avatar`;

export class UserInputError extends Error {}
export class UserNotFoundError extends Error {}
export class InvalidConfirmationPasswordError extends Error {}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  joinedAt: string;
  email?: string;
}

export interface UserProfileUpdate {
  displayName?: string;
  bio?: string;
}

export interface UserPreferencesUpdate {
  defaultLanguage?: UserPreferences['defaultLanguage'];
  theme?: UserPreferences['theme'];
  editorFontSize?: number;
  editorTabSize?: UserPreferences['editorTabSize'];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const assertValidId = (id: string): void => {
  if (!UUID_PATTERN.test(id)) {
    throw new UserInputError('User ID must be a valid UUID.');
  }
};

const hasUnsupportedKeys = (
  value: Record<string, unknown>,
  allowed: readonly string[]
): boolean => Object.keys(value).some(key => !allowed.includes(key));

const containsForbiddenControlCharacters = (
  value: string,
  allowLineBreaks = false
): boolean =>
  Array.from(value).some(character => {
    const code = character.charCodeAt(0);
    const isLineBreak = code === 9 || code === 10 || code === 13;
    return code === 127 || (code < 32 && !(allowLineBreaks && isLineBreak));
  });

const toProfile = (
  user: UserProfileRecord,
  includeEmail: boolean
): UserProfile => ({
  id: user.id,
  username: user.username,
  displayName: user.name,
  bio: user.bio,
  avatarUrl: user.avatarUrl,
  joinedAt: user.createdAt.toISOString(),
  ...(includeEmail ? { email: user.email } : {}),
});

const validatePreferencesUpdate = (input: unknown): UserPreferencesUpdate => {
  const allowed = [
    'defaultLanguage',
    'theme',
    'editorFontSize',
    'editorTabSize',
  ] as const;

  if (
    !isRecord(input) ||
    Object.keys(input).length === 0 ||
    hasUnsupportedKeys(input, allowed)
  ) {
    throw new UserInputError(
      'Preferences must contain at least one supported field.'
    );
  }

  const update: UserPreferencesUpdate = {};

  if (input.defaultLanguage !== undefined) {
    if (
      typeof input.defaultLanguage !== 'string' ||
      !LANGUAGES.includes(
        input.defaultLanguage as UserPreferences['defaultLanguage']
      )
    ) {
      throw new UserInputError('Invalid defaultLanguage.');
    }
    update.defaultLanguage =
      input.defaultLanguage as UserPreferences['defaultLanguage'];
  }

  if (input.theme !== undefined) {
    if (
      typeof input.theme !== 'string' ||
      !THEMES.includes(input.theme as UserPreferences['theme'])
    ) {
      throw new UserInputError('Invalid theme.');
    }
    update.theme = input.theme as UserPreferences['theme'];
  }

  if (input.editorFontSize !== undefined) {
    if (
      typeof input.editorFontSize !== 'number' ||
      !Number.isInteger(input.editorFontSize) ||
      input.editorFontSize < 12 ||
      input.editorFontSize > 24
    ) {
      throw new UserInputError(
        'editorFontSize must be an integer from 12 to 24.'
      );
    }
    update.editorFontSize = input.editorFontSize;
  }

  if (input.editorTabSize !== undefined) {
    if (input.editorTabSize !== 2 && input.editorTabSize !== 4) {
      throw new UserInputError('editorTabSize must be 2 or 4.');
    }
    update.editorTabSize = input.editorTabSize;
  }

  return update;
};

export class UserService {
  constructor(private readonly repository: UserRepository) {}

  async getProfile(id: string, includeEmail = false): Promise<UserProfile> {
    assertValidId(id);
    const user = await this.repository.findProfile(id);
    if (!user) {
      throw new UserNotFoundError('User not found.');
    }
    return toProfile(user, includeEmail);
  }

  async updateProfile(id: string, input: unknown): Promise<UserProfile> {
    assertValidId(id);
    const allowed = ['displayName', 'bio'] as const;
    if (
      !isRecord(input) ||
      Object.keys(input).length === 0 ||
      hasUnsupportedKeys(input, allowed)
    ) {
      throw new UserInputError(
        'Profile must contain at least one supported field.'
      );
    }

    const update: UserProfileUpdate = {};
    if (input.displayName !== undefined) {
      if (typeof input.displayName !== 'string') {
        throw new UserInputError('displayName must be a string.');
      }
      const displayName = input.displayName.trim();
      if (
        displayName.length === 0 ||
        Array.from(displayName).length > MAX_DISPLAY_NAME_LENGTH ||
        containsForbiddenControlCharacters(displayName)
      ) {
        throw new UserInputError(
          'displayName must contain 1 to 50 valid characters.'
        );
      }
      update.displayName = displayName;
    }

    if (input.bio !== undefined) {
      if (
        typeof input.bio !== 'string' ||
        Array.from(input.bio).length > MAX_BIO_LENGTH ||
        containsForbiddenControlCharacters(input.bio, true)
      ) {
        throw new UserInputError(
          'bio must contain at most 256 valid characters.'
        );
      }
      update.bio = input.bio;
    }

    const user = await this.repository.updateProfile(id, update);
    if (!user) {
      throw new UserNotFoundError('User not found.');
    }
    return toProfile(user, true);
  }

  async getPreferences(id: string): Promise<UserPreferences> {
    assertValidId(id);
    const preferences = await this.repository.getPreferences(id);
    if (!preferences) {
      throw new UserNotFoundError('User not found.');
    }
    return preferences;
  }

  async updatePreferences(
    id: string,
    input: unknown
  ): Promise<UserPreferences> {
    assertValidId(id);
    const update = validatePreferencesUpdate(input);
    const current = await this.repository.getPreferences(id);
    if (!current) {
      throw new UserNotFoundError('User not found.');
    }
    const preferences = { ...current, ...update };
    if (!(await this.repository.updatePreferences(id, preferences))) {
      throw new UserNotFoundError('User not found.');
    }
    return preferences;
  }

  async uploadAvatar(
    id: string,
    file: { buffer: Buffer; mimetype: string } | undefined
  ): Promise<{ avatarUrl: string }> {
    assertValidId(id);
    if (!file) {
      throw new UserInputError(
        'An avatar image is required in the avatar field.'
      );
    }
    if (file.buffer.length > MAX_AVATAR_SIZE_BYTES) {
      throw new UserInputError('Avatar file must not exceed 2 MB.');
    }

    const contentType = this.detectAvatarType(file.buffer);
    if (!contentType || contentType !== file.mimetype) {
      throw new UserInputError(
        'Avatar must be a valid JPEG, PNG, or WEBP image.'
      );
    }

    const avatarUrl = AVATAR_URL(id);
    if (
      !(await this.repository.saveAvatar(
        id,
        file.buffer,
        contentType,
        avatarUrl
      ))
    ) {
      throw new UserNotFoundError('User not found.');
    }
    return { avatarUrl };
  }

  async getAvatar(id: string) {
    assertValidId(id);
    return this.repository.getAvatar(id);
  }

  async deleteAccount(id: string, input: unknown): Promise<void> {
    assertValidId(id);
    if (
      !isRecord(input) ||
      hasUnsupportedKeys(input, ['confirmationPassword']) ||
      typeof input.confirmationPassword !== 'string' ||
      input.confirmationPassword.trim().length < 6
    ) {
      throw new UserInputError(
        'confirmationPassword must be provided in the JSON body and contain at least 6 characters.'
      );
    }

    const passwordHash = await this.repository.findPasswordHash(id);
    if (!passwordHash) {
      throw new UserNotFoundError('User not found.');
    }
    if (!(await bcrypt.compare(input.confirmationPassword, passwordHash))) {
      throw new InvalidConfirmationPasswordError(
        'Confirmation password is incorrect.'
      );
    }
    await this.repository.deleteUser(id);
  }

  private detectAvatarType(buffer: Buffer): string | null {
    if (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    ) {
      return 'image/jpeg';
    }
    if (
      buffer.length >= 8 &&
      buffer
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ) {
      return 'image/png';
    }
    if (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return 'image/webp';
    }
    return null;
  }
}
