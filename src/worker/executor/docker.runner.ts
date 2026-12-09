import { spawn } from 'child_process';
import { randomUUID } from 'crypto';

export interface DockerRunnerInput {
  image: string;
  command: string[];
  tmpDir: string;
  timeoutMs: number;
  memoryMb: number;
  stdin?: string;
  networkDisabled?: boolean;
  readOnly?: boolean;
  pidsLimit?: number;
  user?: string;
  dropPrivileges?: boolean;
  cpus?: number | string;
}

export interface DockerRunnerOutput {
  stdout: string;
  stderr: string;
  exitCode: number;
  timeoutTriggered: boolean;
  executionTimeMs?: number;
}

export type DockerRunInput = DockerRunnerInput;
export type DockerRunOutput = DockerRunnerOutput;

export class DockerRunner {
  async run(input: DockerRunnerInput): Promise<DockerRunnerOutput> {
    const startTime = Date.now();
    const containerName = `leetcode-sandbox-${randomUUID()}`;

    const dockerArgs: string[] = ['run', '--rm', '--name', containerName, '-i'];

    if (input.networkDisabled !== false) {
      dockerArgs.push('--network', 'none');
    }

    if (input.readOnly !== false) {
      dockerArgs.push(
        '--read-only',
        '--tmpfs',
        '/tmp:rw,noexec,nosuid,size=64m'
      );
    }

    dockerArgs.push('--memory', `${input.memoryMb}m`);
    dockerArgs.push('--memory-swap', `${input.memoryMb}m`);
    dockerArgs.push('--cpus', String(input.cpus ?? 0.5));
    dockerArgs.push('--pids-limit', String(input.pidsLimit ?? 64));

    if (input.dropPrivileges !== false) {
      dockerArgs.push('--cap-drop=ALL');
      dockerArgs.push('--security-opt=no-new-privileges');
    }

    if (input.user) {
      dockerArgs.push('--user', input.user);
    }

    dockerArgs.push('-v', `${input.tmpDir}:/workspace:ro`);
    dockerArgs.push('-w', '/workspace');
    dockerArgs.push(input.image);
    dockerArgs.push(...input.command);

    return new Promise<DockerRunnerOutput>(resolve => {
      const child = spawn('docker', dockerArgs);

      let stdout = '';
      let stderr = '';
      let timeoutTriggered = false;
      let settled = false;

      const cleanupContainer = () => {
        const killer = spawn('docker', ['rm', '-f', containerName]);
        killer.on('error', () => {
          // Ignore cleanup error if container was already auto-removed by --rm
        });
      };

      const timer = setTimeout(() => {
        timeoutTriggered = true;
        child.kill('SIGKILL');
        cleanupContainer();
      }, input.timeoutMs);

      if (input.stdin) {
        child.stdin.write(input.stdin);
      }
      child.stdin.end();

      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf8');
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
      });

      child.on('error', err => {
        clearTimeout(timer);
        cleanupContainer();
        if (settled) return;
        settled = true;
        resolve({
          stdout,
          stderr: stderr || err.message,
          exitCode: 1,
          timeoutTriggered,
          executionTimeMs: Date.now() - startTime,
        });
      });

      child.on('close', code => {
        clearTimeout(timer);
        if (timeoutTriggered) {
          cleanupContainer();
        }
        if (settled) return;
        settled = true;
        resolve({
          stdout,
          stderr,
          exitCode: code ?? (timeoutTriggered ? 137 : 1),
          timeoutTriggered,
          executionTimeMs: Date.now() - startTime,
        });
      });
    });
  }
}
