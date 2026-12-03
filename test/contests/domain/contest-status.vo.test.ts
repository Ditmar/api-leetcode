
import { describe, it, expect } from 'vitest';

import {
  ContestStatus,
  type ContestStatusType,
} from '../../../src/contests/domain/value-objects/contest-status.vo';

describe('ContestStatus', () => {
  it.each<ContestStatusType>([
    'upcoming',
    'active',
    'past',
  ])('accepts a valid status: %s', status => {
    expect(
      new ContestStatus(status).getValue()
    ).toBe(status);
  });

  it('creates an upcoming status', () => {
    const status = ContestStatus.upcoming();

    expect(status.getValue()).toBe('upcoming');
    expect(status.isUpcoming()).toBe(true);
    expect(status.isActive()).toBe(false);
    expect(status.isPast()).toBe(false);
  });

  it('creates an active status', () => {
    const status = ContestStatus.active();

    expect(status.getValue()).toBe('active');
    expect(status.isUpcoming()).toBe(false);
    expect(status.isActive()).toBe(true);
    expect(status.isPast()).toBe(false);
  });

  it('creates a past status', () => {
    const status = ContestStatus.past();

    expect(status.getValue()).toBe('past');
    expect(status.isUpcoming()).toBe(false);
    expect(status.isActive()).toBe(false);
    expect(status.isPast()).toBe(true);
  });

  it.each(['upcoming', 'active', 'past'])(
    'creates a status from a string: %s',
    value => {
      expect(
        ContestStatus.from(value).getValue()
      ).toBe(value);
    }
  );

  it.each(['', 'invalid', 'ACTIVE', 'cancelled'])(
    'rejects an invalid status: %s',
    value => {
      expect(
        () => ContestStatus.from(value)
      ).toThrow(`Invalid contest status: ${value}`);
    }
  );
});
