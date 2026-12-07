export interface UserProfileRecord {
  id: string;
  username: string;
  name: string;
  email: string;
  bio: string | null;
  avatarUrl: string | null;
  createdAt: Date;
}

export type UserPreferences = {
  defaultLanguage: 'javascript' | 'python' | 'java' | 'cpp';
  theme: 'light' | 'dark' | 'system';
  editorFontSize: number;
  editorTabSize: 2 | 4;
};

export interface UserAvatar {
  data: Uint8Array;
  contentType: string;
}

export interface UserRepository {
  findProfile(id: string): Promise<UserProfileRecord | null>;
  updateProfile(
    id: string,
    data: { displayName?: string; bio?: string }
  ): Promise<UserProfileRecord | null>;
  getPreferences(id: string): Promise<UserPreferences | null>;
  updatePreferences(id: string, preferences: UserPreferences): Promise<boolean>;
  saveAvatar(
    id: string,
    data: Uint8Array,
    contentType: string,
    avatarUrl: string
  ): Promise<boolean>;
  getAvatar(id: string): Promise<UserAvatar | null>;
  findPasswordHash(id: string): Promise<string | null>;
  deleteUser(id: string): Promise<void>;
}
