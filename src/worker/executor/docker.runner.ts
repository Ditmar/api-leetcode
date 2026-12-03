import { spawn } from 'child_process';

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
  outputLimitBytes?: number;
}

export interface DockerRunOutput {
  stdout: string;
  stderr: string;
  exitCode: number;
  timeoutTriggered?: boolean;
  outputLimitTriggered?: boolean;
}

export class DockerRunner {
  private readonly defaultOutputLimitBytes = 64 * 1024;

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
      dropPrivileges,
      cpus,
      outputLimitBytes = this.defaultOutputLimitBytes,
    } = input;

    const dockerArgs = ['run', '--rm', '-i'];

    // Apply rigorous security controls
    if (networkDisabled) dockerArgs.push('--network', 'none');
    if (readOnly) dockerArgs.push('--read-only');
    if (dropPrivileges) dockerArgs.push('--security-opt=no-new-privileges');
    if (pidsLimit > 0) dockerArgs.push('--pids-limit', pidsLimit.toString());
    if (user) dockerArgs.push('--user', user);
    if (memoryMb > 0) dockerArgs.push('--memory', `${memoryMb}m`);
    if (cpus > 0) dockerArgs.push('--cpus', cpus.toString());

    dockerArgs.push(
      '-v',
      `${tmpDir}:/workspace${readOnly ? ':ro' : ''}`,
      '-w',
      '/workspace'
    );

    dockerArgs.push(image, ...command);

    return new Promise((resolve, reject) => {
      const child = spawn('docker', dockerArgs);

      let stdout = '';
      let stderr = '';
      let outputBytes = 0;
      let timeoutTriggered = false;
      let outputLimitTriggered = false;

      const captureOutput = (target: 'stdout' | 'stderr', data: Buffer) => {
        const remainingBytes = Math.max(0, outputLimitBytes - outputBytes);
        const captured = data.subarray(0, remainingBytes);
        outputBytes += captured.length;
        if (target === 'stdout') stdout += captured.toString();
        else stderr += captured.toString();

        if (data.length > remainingBytes && !outputLimitTriggered) {
          outputLimitTriggered = true;
          child.kill('SIGKILL');
        }
      };

      const timer = setTimeout(() => {
        timeoutTriggered = true;
        child.kill('SIGKILL');
      }, timeoutMs);

      child.stdout.on('data', data => captureOutput('stdout', data));
      child.stderr.on('data', data => captureOutput('stderr', data));

      if (stdin) {
        child.stdin.write(stdin);
        child.stdin.end();
      }

      child.on('error', err => {
        clearTimeout(timer);
        reject(err);
      });

      child.on('close', code => {
        clearTimeout(timer);
        resolve({
          stdout,
          stderr,
          exitCode: code ?? 128,
          timeoutTriggered,
          outputLimitTriggered,
        });
      });
    });
  }
}
