import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DockerRunner,
  type DockerRunInput,
} from '../../src/worker/executor/docker.runner';

vi.mock('child_process', () => ({
  spawn: vi.fn(),
}));

describe('X-009 - DockerRunner security', () => {
  const spawnMock = vi.mocked(spawn);

  const secureInput: DockerRunInput = {
    image: 'executor-python:latest',
    command: ['python3', 'main.py'],
    tmpDir: '/tmp/test-workspace',
    timeoutMs: 1000,
    memoryMb: 256,
    stdin: '',
    networkDisabled: true,
    readOnly: true,
    pidsLimit: 100,
    user: '1000',
    dropPrivileges: true,
    cpus: 1,
  };

  function createMockProcess() {
    const child = new EventEmitter() as EventEmitter & {
      stdout: EventEmitter;
      stderr: EventEmitter;
      stdin: {
        write: ReturnType<typeof vi.fn>;
        end: ReturnType<typeof vi.fn>;
      };
      kill: ReturnType<typeof vi.fn>;
    };

    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();

    child.stdin = {
      write: vi.fn(),
      end: vi.fn(),
    };

    child.kill = vi.fn();

    spawnMock.mockReturnValue(child as never);

    return child;
  }

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('applies network, filesystem and resource restrictions', async () => {
    const child = createMockProcess();

    const resultPromise = new DockerRunner().run(secureInput);
    const args = spawnMock.mock.calls[0]?.[1] ?? [];

    expect(args).toContain('--network');
    expect(args).toContain('none');
    expect(args).toContain('--read-only');

    const volumeIndex = args.indexOf('-v');
    expect(volumeIndex).toBeGreaterThanOrEqual(0);
    expect(args[volumeIndex + 1]).toBe(`${secureInput.tmpDir}:/workspace:ro`);
    expect(args).toContain('--pids-limit');
    expect(args).toContain('--memory');
    expect(args).toContain('--cpus');
    expect(args).toContain('--user');
    expect(args).toContain('--security-opt=no-new-privileges');

    child.emit('close', 0);

    const result = await resultPromise;

    expect(result.exitCode).toBe(0);
  });

  it('drops all Linux capabilities', async () => {
    const child = createMockProcess();

    const resultPromise = new DockerRunner().run(secureInput);
    const args = spawnMock.mock.calls[0]?.[1] ?? [];

    child.emit('close', 0);
    await resultPromise;

    expect(args).toContain('--cap-drop=ALL');
  });

  it('limits combined stdout and stderr to 1 MiB', async () => {
    const runProcess = createMockProcess();
    const cleanupProcess = createMockProcess();

    spawnMock
      .mockReturnValueOnce(runProcess as never)
      .mockReturnValueOnce(cleanupProcess as never);

    const resultPromise = new DockerRunner().run(secureInput);

    // Simulate excessive output without executing user code.
    runProcess.stdout.emit('data', Buffer.alloc(1024 * 1024, 'a'));
    runProcess.stderr.emit('data', Buffer.alloc(1024, 'b'));

    // Simulate successful removal of the Docker container.
    cleanupProcess.emit('close', 0);
    runProcess.emit('close', 137);

    const result = await resultPromise;

    const totalBytes =
      Buffer.byteLength(result.stdout) + Buffer.byteLength(result.stderr);

    expect(totalBytes).toBeLessThanOrEqual(1024 * 1024);
    expect(result.outputLimitTriggered).toBe(true);

    const runArgs = spawnMock.mock.calls[0]?.[1] ?? [];
    const nameIndex = runArgs.indexOf('--name');

    expect(nameIndex).toBeGreaterThanOrEqual(0);

    const containerName = runArgs[nameIndex + 1];

    expect(spawnMock).toHaveBeenCalledWith(
      'docker',
      ['rm', '-f', containerName],
      { stdio: 'ignore' }
    );

    expect(runProcess.kill).toHaveBeenCalledWith('SIGKILL');
  });

  it('force-removes the named container when execution times out', async () => {
    vi.useFakeTimers();

    try {
      const runProcess = createMockProcess();
      const cleanupProcess = createMockProcess();

      spawnMock
        .mockReturnValueOnce(runProcess as never)
        .mockReturnValueOnce(cleanupProcess as never);

      const resultPromise = new DockerRunner().run({
        ...secureInput,
        timeoutMs: 100,
      });

      await vi.advanceTimersByTimeAsync(100);

      // Simulate successful container removal.
      cleanupProcess.emit('close', 0);
      runProcess.emit('close', 137);

      const result = await resultPromise;

      const runCall = spawnMock.mock.calls.find(
        ([command, args]) => command === 'docker' && args?.[0] === 'run'
      );

      const cleanupCall = spawnMock.mock.calls.find(
        ([command, args]) => command === 'docker' && args?.[0] === 'rm'
      );

      expect(result.timeoutTriggered).toBe(true);

      const runArgs = runCall?.[1] ?? [];
      const nameIndex = runArgs.indexOf('--name');

      expect(nameIndex).toBeGreaterThanOrEqual(0);

      const containerName = runArgs[nameIndex + 1];

      expect(containerName).toBeTruthy();

      // Cleanup must target the same named container.
      expect(cleanupCall?.[1]).toEqual(['rm', '-f', containerName]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects execution when Docker container cleanup fails', async () => {
    const runProcess = createMockProcess();
    const cleanupProcess = createMockProcess();

    spawnMock
      .mockReturnValueOnce(runProcess as never)
      .mockReturnValueOnce(cleanupProcess as never);

    const resultPromise = new DockerRunner().run(secureInput);

    // Trigger container cleanup through excessive output.
    runProcess.stdout.emit('data', Buffer.alloc(1024 * 1024 + 1, 'a'));

    // Simulate a failed Docker cleanup command.
    cleanupProcess.emit('close', 1);
    runProcess.emit('close', 137);

    await expect(resultPromise).rejects.toThrow(
      'Docker container cleanup failed with exit code 1'
    );
  });

  it.each([
    { networkDisabled: false },
    { readOnly: false },
    { timeoutMs: 0 },
    { memoryMb: 0 },
    { pidsLimit: 0 },
    { cpus: 0 },
    { user: 'root' },
    { user: '0' },
  ])('rejects unsafe configuration: %j', async override => {
    await expect(
      new DockerRunner().run({
        ...secureInput,
        ...override,
      })
    ).rejects.toThrow('Unsafe Docker runner configuration');

    // Docker must never start with unsafe settings.
    expect(spawnMock).not.toHaveBeenCalled();
  });
});
