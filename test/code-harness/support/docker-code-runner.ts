import { spawn, execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type {
  CodeRunner,
  RunCodeInput,
  RunCodeResult,
} from '../../../src/domain/code-runner/code-runner.interface';

const images = {
  javascript:
    'node@sha256:4e5e4d771c83a7427bf92fa7706b43a3bb0e0374ff2583319a4af2e46e05e694',
  python:
    'python@sha256:9ef1a599f863231c3d91e941389bfdc4a2d6070557243d54df1a4e57015b960e',
};

/** Local integration fixture only. Production uses PistonCodeRunner. */
export class DockerCodeRunner implements CodeRunner {
  async validateRuntimes() {
    /* Images are pulled explicitly before the local test. */
  }
  async run(input: RunCodeInput): Promise<RunCodeResult> {
    if (process.env.RUN_HARNESS_DOCKER_TESTS !== '1')
      throw new Error('Local Docker fixture is disabled');
    const language = input.language as keyof typeof images;
    if (!images[language] || input.files.length !== 1)
      throw new Error('Unsupported local fixture request');
    const name = `samira-api044-run-${randomUUID()}`;
    const source = input.files[0]!.content;
    const started = performance.now();
    let output = Buffer.alloc(0);
    let errors = Buffer.alloc(0);
    let limited = false;
    let timedOut = false;
    const cap = input.limits?.maxOutputSize ?? 65536;
    try {
      const code = await new Promise<number>((resolve, reject) => {
        const child = spawn(
          'docker',
          [
            'run',
            '--pull=never',
            '--rm',
            '--name',
            name,
            '--interactive',
            '--network',
            'none',
            '--read-only',
            '--cap-drop',
            'ALL',
            '--security-opt',
            'no-new-privileges',
            '--pids-limit',
            '32',
            '--memory',
            String(input.limits?.memoryLimitBytes ?? 134217728),
            '--cpus',
            '1',
            '--user',
            '65534:65534',
            '--tmpfs',
            '/tmp:rw,exec,size=16m',
            images[language],
            ...(language === 'python'
              ? ['python', '-c', source]
              : ['node', '-e', source]),
          ],
          { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
        );
        const timer = setTimeout(
          () => {
            timedOut = true;
            // SIGTERM is proxied by docker run to the guest on Linux and may
            // leave the CLI attached forever. Kill the CLI, then remove the
            // exact guest container in finally on every platform.
            child.kill('SIGKILL');
          },
          (input.limits?.runTimeoutMs ?? 2000) + 2000
        );
        const collect = (chunk: Buffer, stderr: boolean) => {
          const current = stderr ? errors : output;
          const remaining = Math.max(0, cap - output.length - errors.length);
          const next = Buffer.concat([current, chunk.subarray(0, remaining)]);
          if (stderr) errors = next;
          else output = next;
          if (chunk.length > remaining) {
            limited = true;
            child.kill('SIGKILL');
          }
        };
        child.stdout.on('data', chunk => collect(chunk, false));
        child.stderr.on('data', chunk => collect(chunk, true));
        child.once('error', error => {
          clearTimeout(timer);
          reject(error);
        });
        child.once('close', value => {
          clearTimeout(timer);
          resolve(value ?? 1);
        });
        child.stdin.on('error', () => undefined);
        child.stdin.end(input.stdin ?? '');
      });
      if (code === 125 || code === 126 || code === 127)
        throw new Error('Docker fixture infrastructure failed');
      return {
        status: timedOut
          ? 'time_limit_exceeded'
          : limited
            ? 'output_limit_exceeded'
            : code === 0
              ? 'success'
              : 'runtime_error',
        run: {
          stdout: output.toString('utf8'),
          stderr: errors.toString('utf8'),
          code,
          signal: timedOut ? 'SIGKILL' : null,
        },
        wallTimeMs: performance.now() - started,
      };
    } finally {
      if (!/^samira-api044-run-[a-f0-9-]{36}$/.test(name))
        throw new Error('Invalid fixture container name');
      await new Promise<void>(resolve =>
        execFile(
          'docker',
          ['rm', '--force', name],
          { windowsHide: true, timeout: 5000 },
          () => resolve()
        )
      );
    }
  }
}
