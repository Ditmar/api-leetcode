import { Prisma, PrismaClient } from '@prisma/client';
import type {
  UserAvatar,
  UserPreferences,
  UserProfileRecord,
  UserRepository,
} from '../../domain/user.repository';

const USER_PROFILE_SELECT = {
  id: true,
  username: true,
  name: true,
  email: true,
  bio: true,
  avatarUrl: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export class UserPrismaRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findProfile(id: string): Promise<UserProfileRecord | null> {
    return this.prisma.user.findUnique({
      where: { id },
      select: USER_PROFILE_SELECT,
    });
  }

  async updateProfile(
    id: string,
    data: { displayName?: string; bio?: string }
  ): Promise<UserProfileRecord | null> {
    const updateData: Prisma.UserUpdateManyMutationInput = {};
    if (data.displayName !== undefined) updateData.name = data.displayName;
    if (data.bio !== undefined) updateData.bio = data.bio;

    const result = await this.prisma.user.updateMany({
      where: { id },
      data: updateData,
    });
    if (result.count === 0) return null;
    return this.findProfile(id);
  }

  async getPreferences(id: string): Promise<UserPreferences | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { preferences: true },
    });
    if (!user) return null;

    const value = user.preferences;
    if (
      typeof value !== 'object' ||
      value === null ||
      Array.isArray(value) ||
      typeof value.defaultLanguage !== 'string' ||
      !['javascript', 'python', 'java', 'cpp'].includes(
        value.defaultLanguage
      ) ||
      typeof value.theme !== 'string' ||
      !['light', 'dark', 'system'].includes(value.theme) ||
      typeof value.editorFontSize !== 'number' ||
      !Number.isInteger(value.editorFontSize) ||
      value.editorFontSize < 12 ||
      value.editorFontSize > 24 ||
      (value.editorTabSize !== 2 && value.editorTabSize !== 4)
    ) {
      throw new Error(`Invalid preferences persisted for user ${id}.`);
    }

    return {
      defaultLanguage:
        value.defaultLanguage as UserPreferences['defaultLanguage'],
      theme: value.theme as UserPreferences['theme'],
      editorFontSize: value.editorFontSize,
      editorTabSize: value.editorTabSize as UserPreferences['editorTabSize'],
    };
  }

  async updatePreferences(
    id: string,
    preferences: UserPreferences
  ): Promise<boolean> {
    const data: Prisma.InputJsonObject = {
      defaultLanguage: preferences.defaultLanguage,
      theme: preferences.theme,
      editorFontSize: preferences.editorFontSize,
      editorTabSize: preferences.editorTabSize,
    };
    const result = await this.prisma.user.updateMany({
      where: { id },
      data: { preferences: data },
    });
    return result.count > 0;
  }

  async saveAvatar(
    id: string,
    data: Uint8Array,
    contentType: string,
    avatarUrl: string
  ): Promise<boolean> {
    const avatarBytes = new Uint8Array(new ArrayBuffer(data.byteLength));
    avatarBytes.set(data);
    const result = await this.prisma.user.updateMany({
      where: { id },
      data: {
        avatarUrl,
        avatarData: avatarBytes,
        avatarContentType: contentType,
      },
    });
    return result.count > 0;
  }

  async getAvatar(id: string): Promise<UserAvatar | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { avatarData: true, avatarContentType: true },
    });
    if (!user?.avatarData || !user.avatarContentType) return null;
    return {
      data: user.avatarData,
      contentType: user.avatarContentType,
    };
  }

  async findPasswordHash(id: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { password: true },
    });
    return user?.password ?? null;
  }

  async deleteUser(id: string): Promise<void> {
    await this.prisma.user.delete({ where: { id } });
  }
}
