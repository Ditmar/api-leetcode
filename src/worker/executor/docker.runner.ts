import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const MAX_OUTPUT_BYTES = 1024 * 1024;
const CLEANUP_TIMEOUT_MS = 5000;

export interface DockerRunInput {
  image: string;
  command: string[];
  tmpDir: string;
  timeoutMs: number;
  memoryMb: number;
  stdin: string;
  networkDisabled: boolean;
  readOnly: boolean;
  pidsLimit: number;
  user: string;
  dropPrivileges: boolean;
  cpus: number;
}

export interface DockerRunOutput {
  stdout: string;
  stderr: string;
  exitCode: number;
  timeoutTriggered?: boolean;
  outputLimitTriggered?: boolean;
}

export class DockerRunner {
  async run(input: DockerRunInput): Promise<DockerRunOutput> {
    const {
      image,
      command,
      tmpDir,
      timeoutMs,
      memoryMb,
      stdin,
      networkDisabled,
      readOnly,
      pidsLimit,
      user,
      cpus,
    } = input;

    // Fail closed: reject unsafe execution configurations.
    const validUser = /^[1-9][0-9]*(?::[1-9][0-9]*)?$/.test(user);

    if (
      networkDisabled !== true ||
      readOnly !== true ||
      !Number.isFinite(timeoutMs) ||
      timeoutMs <= 0 ||
      !Number.isFinite(memoryMb) ||
      memoryMb <= 0 ||
      !Number.isInteger(pidsLimit) ||
      pidsLimit <= 0 ||
      !Number.isFinite(cpus) ||
      cpus <= 0 ||
      !validUser
    ) {
      throw new Error('Unsafe Docker runner configuration');
    }

    const containerName = `executor-${randomUUID()}`;

    const dockerArgs = [
      'run',
      '--rm',
      '-i',
      '--name',
      containerName,
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges',
      '--network',
      'none',
      '--read-only',
      '--pids-limit',
      pidsLimit.toString(),
      '--user',
      user,
      '--memory',
      `${memoryMb}m`,
      '--cpus',
      cpus.toString(),
    ];

    dockerArgs.push(
      '-v',
      `${tmpDir}:/workspace:ro`,
      '-w',
      '/workspace',
      image,
      ...command
    );

    return new Promise<DockerRunOutput>((resolve, reject) => {
      const child = spawn('docker', dockerArgs);

      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];

      let capturedBytes = 0;
      let timeoutTriggered = false;
      let outputLimitTriggered = false;

      let cleanupPromise: Promise<void> | null = null;

      const cleanupContainer = (): Promise<void> => {
        if (cleanupPromise) {
          return cleanupPromise;
        }

        cleanupPromise = new Promise<void>((resolveCleanup, rejectCleanup) => {
          const cleanup = spawn('docker', ['rm', '-f', containerName], {
            stdio: 'ignore',
          });

          const cleanupTimer = setTimeout(() => {
            cleanup.kill('SIGKILL');

            rejectCleanup(new Error('Docker container cleanup timed out'));
          }, CLEANUP_TIMEOUT_MS);

          cleanup.once('error', (error: Error) => {
            clearTimeout(cleanupTimer);
            rejectCleanup(error);
          });

          cleanup.once('close', (code: number | null) => {
            clearTimeout(cleanupTimer);

            if (code === 0) {
              resolveCleanup();
            } else {
              rejectCleanup(
                new Error(
                  `Docker container cleanup failed with exit code ${code}`
                )
              );
            }
          });
        });

        return cleanupPromise;
      };

      const stopExecution = (): void => {
        if (cleanupPromise) {
          return;
        }

        // Remove the named container before stopping the CLI.
        // A failed cleanup must never be reported as success.
        void cleanupContainer().then(
          () => {
            child.kill('SIGKILL');
          },
          (error: Error) => {
            child.kill('SIGKILL');
            reject(error);
          }
        );
      };

      const appendOutput = (data: Buffer | string, target: Buffer[]): void => {
        if (outputLimitTriggered) {
          return;
        }

        const chunk = Buffer.isBuffer(data) ? data : Buffer.from(data);

        const remainingBytes = MAX_OUTPUT_BYTES - capturedBytes;

        if (remainingBytes > 0) {
          const acceptedChunk = Buffer.from(chunk.subarray(0, remainingBytes));

          target.push(acceptedChunk);
          capturedBytes += acceptedChunk.length;
        }

        if (chunk.length > remainingBytes) {
          outputLimitTriggered = true;
          stopExecution();
        }
      };

      const timer = setTimeout(() => {
        timeoutTriggered = true;
        stopExecution();
      }, timeoutMs);

      child.stdout.on('data', (data: Buffer) => {
        appendOutput(data, stdoutChunks);
      });

      child.stderr.on('data', (data: Buffer) => {
        appendOutput(data, stderrChunks);
      });

      child.stdin.end(stdin);

      child.once('error', (error: Error) => {
        clearTimeout(timer);
        reject(error);
      });

      child.once('close', (code: number | null) => {
        clearTimeout(timer);

        const finish = (): void => {
          resolve({
            stdout: Buffer.concat(stdoutChunks).toString('utf8'),
            stderr: Buffer.concat(stderrChunks).toString('utf8'),
            exitCode: code ?? 128,
            timeoutTriggered,
            outputLimitTriggered,
          });
        };

        if (cleanupPromise) {
          void cleanupPromise.then(finish, reject);
        } else {
          finish();
        }
      });
    });
  }
}
