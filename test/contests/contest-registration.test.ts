import { beforeEach, describe, expect, it } from 'vitest';
import { Contest } from '../../src/contests/domain/entities/contest.entity';
import { ContestStatus } from '../../src/contests/domain/value-objects/contest-status.vo';
import {
  ContestRepository,
  ContestStats,
} from '../../src/contests/domain/repositories/contest.repository';
import { RegisterForContestUseCase } from '../../src/contests/application/use-cases/register-for-contest.use-case';
import { UnregisterFromContestUseCase } from '../../src/contests/application/use-cases/unregister-from-contest.use-case';
import {
  ContestNotFoundError,
  ContestRegistrationClosedError,
  NotRegisteredError,
} from '../../src/contests/domain/errors/contest-errors';

// Fechas fijas para que las pruebas no dependan de la hora real.
const NOW = new Date('2026-12-10T12:00:00Z');
const HOUR = 60 * 60 * 1000;

const buildContest = (id: string, start: Date, end: Date): Contest =>
  Contest.create(
    id,
    `Contest ${id}`,
    'Descripción',
    'EASY',
    // El estado guardado se ignora: siempre se calcula con las fechas.
    'upcoming',
    start,
    end,
    60,
    true,
    null,
    NOW,
    NOW,
    [
      {
        id: 'cp-1',
        problemId: 'p-1',
        order: 0,
        points: 100,
      },
    ]
  );

class InMemoryContestRepository implements ContestRepository {
  private registrations = new Set<string>();

  constructor(private readonly contests: Contest[]) {}

  async getAll(): Promise<Contest[]> {
    return this.contests;
  }

  async getById(id: string): Promise<Contest | null> {
    return this.contests.find(c => c.getId() === id) ?? null;
  }

  async create(contest: Contest): Promise<Contest> {
    this.contests.push(contest);
    return contest;
  }

  async getStats(): Promise<ContestStats> {
    return { live: 0, upcoming: 0, past: 0, totalRegistrations: 0 };
  }

  async isRegistered(contestId: string, userId: string): Promise<boolean> {
    return this.registrations.has(`${contestId}:${userId}`);
  }

  async register(contestId: string, userId: string): Promise<void> {
    this.registrations.add(`${contestId}:${userId}`);
  }

  async unregister(contestId: string, userId: string): Promise<void> {
    this.registrations.delete(`${contestId}:${userId}`);
  }
}

describe('ContestStatus.fromDates', () => {
  const start = new Date(NOW.getTime() + HOUR);
  const end = new Date(NOW.getTime() + 2 * HOUR);

  it('es upcoming antes del inicio', () => {
    expect(ContestStatus.fromDates(start, end, NOW).getValue()).toBe(
      'upcoming'
    );
  });

  it('es active entre el inicio y el fin', () => {
    const during = new Date(start.getTime() + 1000);
    expect(ContestStatus.fromDates(start, end, during).getValue()).toBe(
      'active'
    );
  });

  it('es past desde el fin en adelante', () => {
    expect(ContestStatus.fromDates(start, end, end).getValue()).toBe('past');
  });
});

describe('Contest.canShowProblems', () => {
  it('oculta los problemas antes del inicio y los muestra al empezar', () => {
    const start = new Date(NOW.getTime() + HOUR);
    const contest = buildContest(
      'c-1',
      start,
      new Date(NOW.getTime() + 2 * HOUR)
    );

    expect(contest.canShowProblems(NOW)).toBe(false);
    expect(contest.canShowProblems(start)).toBe(true);
  });
});

describe('Inscripción a contests', () => {
  let repository: InMemoryContestRepository;
  let register: RegisterForContestUseCase;
  let unregister: UnregisterFromContestUseCase;

  beforeEach(() => {
    repository = new InMemoryContestRepository([
      // upcoming: empieza en 1 hora
      buildContest(
        'upcoming',
        new Date(NOW.getTime() + HOUR),
        new Date(NOW.getTime() + 2 * HOUR)
      ),
      // active: empezó hace 1 hora
      buildContest(
        'active',
        new Date(NOW.getTime() - HOUR),
        new Date(NOW.getTime() + HOUR)
      ),
      // past: terminó hace 1 hora
      buildContest(
        'past',
        new Date(NOW.getTime() - 2 * HOUR),
        new Date(NOW.getTime() - HOUR)
      ),
    ]);
    register = new RegisterForContestUseCase(repository);
    unregister = new UnregisterFromContestUseCase(repository);
  });

  it('permite inscribirse en un contest upcoming', async () => {
    await expect(register.execute('upcoming', 'user-1', NOW)).resolves.toEqual(
      { registered: true }
    );
    expect(await repository.isRegistered('upcoming', 'user-1')).toBe(true);
  });

  it('inscribirse dos veces no falla', async () => {
    await register.execute('upcoming', 'user-1', NOW);
    await expect(register.execute('upcoming', 'user-1', NOW)).resolves.toEqual(
      { registered: true }
    );
  });

  it('rechaza la inscripción en un contest active', async () => {
    await expect(
      register.execute('active', 'user-1', NOW)
    ).rejects.toBeInstanceOf(ContestRegistrationClosedError);
  });

  it('rechaza la inscripción en un contest past', async () => {
    await expect(register.execute('past', 'user-1', NOW)).rejects.toBeInstanceOf(
      ContestRegistrationClosedError
    );
    expect(await repository.isRegistered('past', 'user-1')).toBe(false);
  });

  it('responde not found si el contest no existe', async () => {
    await expect(
      register.execute('no-existe', 'user-1', NOW)
    ).rejects.toBeInstanceOf(ContestNotFoundError);
  });

  it('permite desinscribirse de un contest upcoming', async () => {
    await register.execute('upcoming', 'user-1', NOW);

    await expect(
      unregister.execute('upcoming', 'user-1', NOW)
    ).resolves.toEqual({ registered: false });
    expect(await repository.isRegistered('upcoming', 'user-1')).toBe(false);
  });

  it('no permite desinscribirse si no estaba inscrito', async () => {
    await expect(
      unregister.execute('upcoming', 'user-1', NOW)
    ).rejects.toBeInstanceOf(NotRegisteredError);
  });

  it('no permite desinscribirse cuando el contest ya empezó', async () => {
    await expect(
      unregister.execute('active', 'user-1', NOW)
    ).rejects.toBeInstanceOf(ContestRegistrationClosedError);
  });
});
