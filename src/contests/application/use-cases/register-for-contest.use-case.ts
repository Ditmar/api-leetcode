import { ContestRepository } from '../../domain/repositories/contest.repository';
import {
  ContestNotFoundError,
  ContestRegistrationClosedError,
} from '../../domain/errors/contest-errors';

export class RegisterForContestUseCase {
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

    // API-037: the server checks the status, never the client.
    if (!contest.getStatus(now).isUpcoming()) {
      throw new ContestRegistrationClosedError();
    }

    await this.contestRepository.register(contestId, userId);

    return { registered: true };
  }
}
