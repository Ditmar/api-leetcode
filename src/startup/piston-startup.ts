import type { CodeRunner } from '../domain/code-runner/code-runner.interface';

export interface PistonStartupLogger {
  warn(message: string): void;
  error(message: string): void;
}

export interface PistonStartupOptions {
  codeRunner: Pick<CodeRunner, 'validateRuntimes'>;
  required: boolean;
  logger: PistonStartupLogger;
  exit?: (code: number) => never | void;
}

/**
 * Validates Piston only when the deployment explicitly requires it.
 * API-043 will make the runner part of the request path; until then, local
 * environments can start without a Piston service.
 */
export const validatePistonAtStartup = async ({
  codeRunner,
  required,
  logger,
  exit = process.exit,
}: PistonStartupOptions): Promise<boolean> => {
  if (!required) {
    logger.warn(
      'PISTON_REQUIRED=false: starting without Piston runtime validation; code execution is unavailable until Piston is configured.'
    );
    return true;
  }

  try {
    await codeRunner.validateRuntimes();
    return true;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    logger.error(`Piston runtime validation failed: ${detail}`);
    exit(1);
    return false;
  }
};
