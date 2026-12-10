import { ValidationError } from '../../../share/domain/errors';

export type ContestStatusType = 'upcoming' | 'active' | 'past';

export class ContestStatus {
  constructor(private readonly value: ContestStatusType) {
    if (!['upcoming', 'active', 'past'].includes(value)) {
      throw new ValidationError(`Invalid contest status: ${value}`);
    }
  }

  getValue(): ContestStatusType {
    return this.value;
  }

  isUpcoming(): boolean {
    return this.value === 'upcoming';
  }

  isActive(): boolean {
    return this.value === 'active';
  }

  isPast(): boolean {
    return this.value === 'past';
  }

  static upcoming(): ContestStatus {
    return new ContestStatus('upcoming');
  }

  static active(): ContestStatus {
    return new ContestStatus('active');
  }

  static past(): ContestStatus {
    return new ContestStatus('past');
  }

  /**
   * API-037: the status is always calculated from the dates on the server,
   * never trusted from the database or the client.
   * - upcoming: now < startTime
   * - active:   startTime <= now < endTime
   * - past:     now >= endTime
   */
  static fromDates(
    startTime: Date,
    endTime: Date,
    now: Date = new Date()
  ): ContestStatus {
    if (now < startTime) return ContestStatus.upcoming();
    if (now < endTime) return ContestStatus.active();
    return ContestStatus.past();
  }

  static from(value: string): ContestStatus {
    return new ContestStatus(value as ContestStatusType);
  }
}
