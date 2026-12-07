import bcrypt from 'bcrypt';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { config } from '@config';
import { UserService } from '../../src/user/application/user-service';
import type {
  UserAvatar,
  UserPreferences,
  UserProfileRecord,
  UserRepository,
} from '../../src/user/domain/user.repository';
import { UserController } from '../../src/user/infrastructure/controller/user.controller';
import { createUserRoutes } from '../../src/user/infrastructure/routes/user.routes';

const userId = 'c0a80101-0000-4000-8000-000000000001';
const otherUserId = 'c0a80101-0000-4000-8000-000000000002';
const password = 'correct-password';

interface StoredUser extends UserProfileRecord {
  passwordHash: string;
  preferences: UserPreferences;
  avatar: UserAvatar | null;
}

class InMemoryUserRepository implements UserRepository {
  readonly users = new Map<string, StoredUser>();
  readonly relatedRecords = new Map<string, string[]>();
  readonly deletedUserIds: string[] = [];

  async findProfile(id: string): Promise<UserProfileRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;
    const {
      id: userIdValue,
      username,
      name,
      email,
      bio,
      avatarUrl,
      createdAt,
    } = user;
    return {
      id: userIdValue,
      username,
      name,
      email,
      bio,
      avatarUrl,
      createdAt,
    };
  }

  async updateProfile(
    id: string,
    data: { displayName?: string; bio?: string }
  ): Promise<UserProfileRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;
    if (data.displayName !== undefined) user.name = data.displayName;
    if (data.bio !== undefined) user.bio = data.bio;
    return this.findProfile(id);
  }

  async getPreferences(id: string): Promise<UserPreferences | null> {
    return this.users.get(id)?.preferences ?? null;
  }

  async updatePreferences(
    id: string,
    preferences: UserPreferences
  ): Promise<boolean> {
    const user = this.users.get(id);
    if (!user) return false;
    user.preferences = preferences;
    return true;
  }

  async saveAvatar(
    id: string,
    data: Uint8Array,
    contentType: string,
    avatarUrl: string
  ): Promise<boolean> {
    const user = this.users.get(id);
    if (!user) return false;
    user.avatarUrl = avatarUrl;
    user.avatar = { data, contentType };
    return true;
  }

  async getAvatar(id: string): Promise<UserAvatar | null> {
    return this.users.get(id)?.avatar ?? null;
  }

  async findPasswordHash(id: string): Promise<string | null> {
    return this.users.get(id)?.passwordHash ?? null;
  }

  async deleteUser(id: string): Promise<void> {
    this.deletedUserIds.push(id);
    this.users.delete(id);
    this.relatedRecords.delete(id);
  }
}

describe('user API routes', () => {
  let repository: InMemoryUserRepository;
  let app: express.Express;
  let authorization: string;

  beforeEach(async () => {
    repository = new InMemoryUserRepository();
    const passwordHash = await bcrypt.hash(password, 4);
    const makeUser = (
      id: string,
      email: string,
      username: string
    ): StoredUser => ({
      id,
      email,
      username,
      name: username,
      passwordHash,
      bio: null,
      avatarUrl: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      preferences: {
        defaultLanguage: 'javascript',
        theme: 'system',
        editorFontSize: 14,
        editorTabSize: 2,
      },
      avatar: null,
    });
    repository.users.set(
      userId,
      makeUser(userId, 'private@example.test', 'owner')
    );
    repository.users.set(
      otherUserId,
      makeUser(otherUserId, 'hidden@example.test', 'another-user')
    );
    repository.relatedRecords.set(userId, ['submission-1', 'token-1']);
    repository.relatedRecords.set(otherUserId, ['submission-2', 'token-2']);

    app = express();
    app.use(express.json());
    app.use(
      '/api/users',
      createUserRoutes(new UserController(new UserService(repository)))
    );
    authorization = `Bearer ${jwt.sign(
      { id: userId, email: 'private@example.test' },
      config.JWT.secret,
      { algorithm: 'HS256' }
    )}`;
  });

  it('returns private email only for the authenticated profile', async () => {
    const ownProfile = await request(app)
      .get('/api/users/me')
      .set('Authorization', authorization)
      .expect(200);
    expect(ownProfile.body.email).toBe('private@example.test');

    const publicProfile = await request(app)
      .get(`/api/users/${otherUserId}`)
      .expect(200);
    expect(publicProfile.body.email).toBeUndefined();
    expect(publicProfile.body.password).toBeUndefined();
    expect(publicProfile.body.username).toBe('another-user');
  });

  it('requires authentication and validates public profile IDs', async () => {
    await request(app).get('/api/users/me').expect(401);
    await request(app).get('/api/users/not-a-uuid').expect(400);
    await request(app)
      .get('/api/users/c0a80101-0000-4000-8000-000000000099')
      .expect(404);
  });

  it('updates only allowed profile fields and enforces length limits', async () => {
    const updated = await request(app)
      .put('/api/users/me')
      .set('Authorization', authorization)
      .send({ displayName: '  Updated name ', bio: 'A short bio' })
      .expect(200);

    expect(updated.body.displayName).toBe('Updated name');
    expect(updated.body.bio).toBe('A short bio');
    await request(app)
      .put('/api/users/me')
      .set('Authorization', authorization)
      .send({ displayName: 'x'.repeat(51) })
      .expect(400);
    await request(app)
      .put('/api/users/me')
      .set('Authorization', authorization)
      .send({ bio: 'x'.repeat(257) })
      .expect(400);
    await request(app)
      .put('/api/users/me')
      .set('Authorization', authorization)
      .send({ email: 'attacker@example.test' })
      .expect(400);
    expect(repository.users.get(userId)?.email).toBe('private@example.test');
  });

  it('persists preferences and rejects unsupported contract values', async () => {
    const response = await request(app)
      .put('/api/users/me/preferences')
      .set('Authorization', authorization)
      .send({ defaultLanguage: 'python', theme: 'dark', editorTabSize: 4 })
      .expect(200);
    expect(response.body).toEqual({
      defaultLanguage: 'python',
      theme: 'dark',
      editorFontSize: 14,
      editorTabSize: 4,
    });
    await request(app)
      .put('/api/users/me/preferences')
      .set('Authorization', authorization)
      .send({ defaultLanguage: 'ruby' })
      .expect(400);
    await request(app)
      .put('/api/users/me/preferences')
      .set('Authorization', authorization)
      .send({ editorFontSize: 25 })
      .expect(400);
    await request(app)
      .put('/api/users/me/preferences')
      .set('Authorization', authorization)
      .send({ editorTabSize: 3 })
      .expect(400);
    const stored = await request(app)
      .get('/api/users/me/preferences')
      .set('Authorization', authorization)
      .expect(200);
    expect(stored.body.defaultLanguage).toBe('python');
  });

  it('stores valid avatar bytes, serves them, and rejects invalid uploads', async () => {
    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
    ]);
    const uploaded = await request(app)
      .post('/api/users/me/avatar')
      .set('Authorization', authorization)
      .attach('avatar', png, {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect(200);

    expect(uploaded.body.avatarUrl).toBe(`/api/users/${userId}/avatar`);
    const served = await request(app).get(uploaded.body.avatarUrl).expect(200);
    expect(served.headers['content-type']).toContain('image/png');
    expect(served.body).toEqual(png);

    const additionalFormats = [
      {
        contentType: 'image/jpeg',
        data: Buffer.from([0xff, 0xd8, 0xff, 0x00]),
        filename: 'avatar.jpg',
      },
      {
        contentType: 'image/webp',
        data: Buffer.from('RIFF0000WEBP'),
        filename: 'avatar.webp',
      },
    ];
    for (const image of additionalFormats) {
      await request(app)
        .post('/api/users/me/avatar')
        .set('Authorization', authorization)
        .attach('avatar', image.data, {
          filename: image.filename,
          contentType: image.contentType,
        })
        .expect(200);
    }

    await request(app)
      .post('/api/users/me/avatar')
      .set('Authorization', authorization)
      .attach('avatar', Buffer.from('not an image'), {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect(400);
    await request(app)
      .post('/api/users/me/avatar')
      .set('Authorization', authorization)
      .attach('avatar', Buffer.alloc(2 * 1024 * 1024 + 1), {
        filename: 'large.png',
        contentType: 'image/png',
      })
      .expect(413);
  });

  it('deletes only the authenticated user after password confirmation in JSON', async () => {
    await request(app)
      .delete('/api/users/me')
      .set('Authorization', authorization)
      .set('X-Confirmation-Password', password)
      .expect(400);
    await request(app)
      .delete('/api/users/me')
      .set('Authorization', authorization)
      .send({ confirmationPassword: 'wrong-password' })
      .expect(401);
    expect(repository.users.has(userId)).toBe(true);

    await request(app)
      .delete('/api/users/me')
      .set('Authorization', authorization)
      .send({ confirmationPassword: password })
      .expect(204);
    expect(repository.deletedUserIds).toEqual([userId]);
    expect(repository.users.has(userId)).toBe(false);
    expect(repository.relatedRecords.has(userId)).toBe(false);
    expect(repository.users.has(otherUserId)).toBe(true);
    expect(repository.relatedRecords.has(otherUserId)).toBe(true);
  });
});
