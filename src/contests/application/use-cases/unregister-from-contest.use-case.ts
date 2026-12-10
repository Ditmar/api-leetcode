import { ContestRepository } from '../../domain/repositories/contest.repository';
import {
  ContestNotFoundError,
  ContestRegistrationClosedError,
  NotRegisteredError,
} from '../../domain/errors/contest-errors';

export class UnregisterFromContestUseCase {
  constructor(private contestRepository: ContestRepository) {}

  async execute(
    contestId: string,
    userId: string,
    now: Date = new Date()
  ): Promise<{ registered: boolean }> {
    const contest = await this.contestRepository.getById(contestId);
    if (!contest) {
      throw new ContestNotFoundError();
    }

    if (!contest.getStatus(now).isUpcoming()) {
      throw new ContestRegistrationClosedError(
        'Unregistering is only allowed while the contest is upcoming'
      );
    }

    if (!(await this.contestRepository.isRegistered(contestId, userId))) {
      throw new NotRegisteredError();
    }

    await this.contestRepository.unregister(contestId, userId);

    return { registered: false };
  }
}
