import { PrismaClient } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { RefreshToken } from '../../src/auth/domain/refresh-token';
import { RefreshTokenToken } from '../../src/auth/domain/refresh-token-token';
import { AuthUserId } from '../../src/auth/domain/auth-user-id';
import { RefreshTokenPrismaRepository } from '../../src/auth/infrastructure/repository/refresh-token-prisma-repository';
import { createUser } from './support/factories';
import { useIntegrationContext } from './support/test-context';

const ADVISORY_LOCK_KEY = 741852963;

type WaitKind = 'advisory' | 'user-row';

async function waitForActivity(
  prisma: PrismaClient,
  kind: WaitKind,
  shouldStop: () => boolean = () => false
): Promise<boolean> {
  const query =
    kind === 'advisory'
      ? `
        SELECT pid
        FROM pg_stat_activity
        WHERE datname = current_database()
          AND pid <> pg_backend_pid()
          AND wait_event = 'advisory'
          AND query ILIKE '%refresh_tokens%'
      `
      : `
        SELECT pid
        FROM pg_stat_activity
        WHERE datname = current_database()
          AND pid <> pg_backend_pid()
          AND wait_event_type = 'Lock'
          AND query ILIKE '%SELECT id FROM users%'
          AND query ILIKE '%FOR UPDATE%'
      `;

  const deadline = Date.now() + 5000;

  while (Date.now() < deadline && !shouldStop()) {
    const rows = await prisma.$queryRawUnsafe<Array<{ pid: number }>>(query);

    if (rows.length > 0) {
      return true;
    }

    await new Promise(resolve => setTimeout(resolve, 20));
  }

  return false;
}

describe('Refresh token concurrency', () => {
  const { prisma } = useIntegrationContext();

  it('revokes the replacement token when replay revocation races with rotation', async () => {
    const user = await createUser(prisma);
    const repository = new RefreshTokenPrismaRepository(prisma);
    const expiresAt = new Date(Date.now() + 60_000);

    const oldToken = new RefreshTokenToken('active-token');
    const replacementToken = new RefreshToken(
      randomUUID(),
      'replacement-token',
      user.id,
      expiresAt
    );

    await repository.create(
      new RefreshToken(randomUUID(), 'active-token', user.id, expiresAt)
    );

    let releaseBlocker!: () => void;
    let signalBlockerReady!: () => void;

    const blockerReady = new Promise<void>(resolve => {
      signalBlockerReady = resolve;
    });

    const blockerGate = new Promise<void>(resolve => {
      releaseBlocker = resolve;
    });

    let blockerPromise: Promise<void> | undefined;
    let rotationPromise: Promise<boolean> | undefined;
    let revokePromise: Promise<void> | undefined;

    try {
      await prisma.$executeRawUnsafe(`
        DROP TRIGGER IF EXISTS test_pause_refresh_token_insert
        ON refresh_tokens
      `);

      await prisma.$executeRawUnsafe(`
        DROP FUNCTION IF EXISTS test_pause_refresh_token_insert()
      `);

      await prisma.$executeRawUnsafe(`
        CREATE FUNCTION test_pause_refresh_token_insert()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $function$
        BEGIN
          PERFORM pg_advisory_xact_lock(${ADVISORY_LOCK_KEY}::bigint);
          RETURN NEW;
        END;
        $function$
      `);

      await prisma.$executeRawUnsafe(`
        CREATE TRIGGER test_pause_refresh_token_insert
        BEFORE INSERT ON refresh_tokens
        FOR EACH ROW
        EXECUTE FUNCTION test_pause_refresh_token_insert()
      `);

      // Hold the advisory lock in a separate transaction.
      blockerPromise = prisma.$transaction(
        async tx => {
          await tx.$queryRaw<Array<{ locked: string }>>`
            SELECT pg_advisory_xact_lock(${ADVISORY_LOCK_KEY}::bigint)::text AS locked
          `;

          signalBlockerReady();
          await blockerGate;
        },
        { timeout: 15_000 }
      );

      await blockerReady;

      // Rotation revokes the old token and pauses at the replacement INSERT.
      rotationPromise = repository.rotate(oldToken, replacementToken);

      const insertIsBlocked = await waitForActivity(prisma, 'advisory');
      expect(insertIsBlocked).toBe(true);

      // Start account-wide revocation while rotation still holds the user lock.
      revokePromise = repository.revokeAllByUserId(new AuthUserId(user.id));

      let revokeSettled = false;

      const revokeOutcome = revokePromise.then(
        () => {
          revokeSettled = true;
          return 'completed' as const;
        },
        () => {
          revokeSettled = true;
          return 'failed' as const;
        }
      );

      const lockOutcome = waitForActivity(
        prisma,
        'user-row',
        () => revokeSettled
      ).then(found =>
        found ? ('blocked' as const) : ('not-blocked' as const)
      );

      const outcome = await Promise.race([revokeOutcome, lockOutcome]);

      // Without the user-row lock, revocation finishes before rotation commits.
      expect(outcome).toBe('blocked');

      // Allow rotation to insert and commit the replacement.
      releaseBlocker();

      const rotated = await rotationPromise;
      expect(rotated).toBe(true);

      // Revocation must now continue and revoke the replacement too.
      await revokePromise;
    } finally {
      // Always release the blocker, even if an assertion fails.
      releaseBlocker();

      await Promise.allSettled(
        [blockerPromise, rotationPromise, revokePromise].filter(
          (promise): promise is Promise<boolean> | Promise<void> =>
            promise !== undefined
        )
      );

      await prisma.$executeRawUnsafe(`
        DROP TRIGGER IF EXISTS test_pause_refresh_token_insert
        ON refresh_tokens
      `);

      await prisma.$executeRawUnsafe(`
        DROP FUNCTION IF EXISTS test_pause_refresh_token_insert()
      `);
    }

    const activeTokens = await prisma.refreshToken.findMany({
      where: {
        userId: user.id,
        isRevoked: false,
      },
    });

    const revokedOldToken = await repository.findByToken(oldToken);

    const replacement = await repository.findByToken(
      new RefreshTokenToken('replacement-token')
    );

    expect(revokedOldToken).not.toBeNull();
    expect(revokedOldToken?.isRevoked.getValue()).toBe(true);

    // The replacement must exist; absence is not an acceptable result.
    expect(replacement).not.toBeNull();
    expect(replacement?.isRevoked.getValue()).toBe(true);

    expect(activeTokens).toHaveLength(0);
  });
});
