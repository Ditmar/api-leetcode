import {
  Submission,
  type SubmissionStatus,
} from '../../domain/entities/submission.entity';
import type { ExecutionWorker } from '../../domain/services/execution-worker';

export class DefaultExecutionWorker implements ExecutionWorker {
  async process(submission: Submission): Promise<Submission> {
    const normalizedCode = submission.getCode().trim();

    const status: SubmissionStatus = normalizedCode ? 'pending' : 'rejected';

    // El motor de ejecución todavía no está conectado.
    // Nunca marcar una entrega como aceptada sin evaluación real.
    return new Submission(
      submission.getId(),
      submission.getProblemId(),
      submission.getUserId(),
      submission.getLanguage(),
      submission.getCode(),
      status,
      null,
      null,
      submission.getCreatedAt()
    );
  }
}
