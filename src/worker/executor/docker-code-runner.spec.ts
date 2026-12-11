import { EventEmitter } from 'events';
import * as childProcess from 'child_process';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  DockerCodeRunner,
  UnsupportedLanguageError,
} from './docker-code-runner';
import { DockerRunner } from './docker.runner';

vi.mock('child_process');
vi.mock('fs', async () => {
  const actual = await vi.importActual<typeof import('fs')>('fs');
  return {
    ...actual,
    promises: {
      mkdtemp: vi.fn().mockResolvedValue('/tmp/mock-sandbox-dir'),
      writeFile: vi.fn().mockResolvedValue(undefined),
      rm: vi.fn().mockResolvedValue(undefined),
    },
  };
});
vi.mock('fs/promises', () => ({
  mkdtemp: vi.fn().mockResolvedValue('/tmp/mock-sandbox-dir'),
  writeFile: vi.fn().mockResolvedValue(undefined),
  rm: vi.fn().mockResolvedValue(undefined),
}));

interface MockChildProcess extends EventEmitter {
  stdout: EventEmitter;
  stderr: EventEmitter;
  stdin: {
    write: Mock;
    end: Mock;
  };
  kill: Mock;
}

function createMockChildProcess(
  onReady?: (proc: MockChildProcess) => void
): MockChildProcess {
  const proc = new EventEmitter() as MockChildProcess;
  proc.stdout = new EventEmitter();
  proc.stderr = new EventEmitter();
  proc.stdin = {
    write: vi.fn(),
    end: vi.fn(() => {
      if (onReady) {
        queueMicrotask(() => onReady(proc));
      }
    }),
  };
  proc.kill = vi.fn(() => {
    queueMicrotask(() => proc.emit('close', null));
  });
  return proc;
}

describe('DockerCodeRunner & Sandbox Security', () => {
  const mockedSpawn = childProcess.spawn as unknown as Mock;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Language routing and execution', () => {
    it('executes Python code using executor-python:latest and returns success', async () => {
      const mockProc = createMockChildProcess(p => {
        p.stdout.emit('data', Buffer.from('42\n'));
        p.emit('close', 0);
      });
      mockedSpawn.mockReturnValueOnce(mockProc);

      const runner = new DockerCodeRunner();
      const result = await runner.run({
        language: 'python',
        code: 'print(int(input()) + 1)',
        stdin: '41\n',
        expectedOutput: '42',
      });

      expect(result.testCaseResults).toHaveLength(1);
      expect(result.testCaseResults[0]?.passed).toBe(true);
      expect(result.testCaseResults[0]?.status).toBe('success');
      expect(result.testCaseResults[0]?.actualOutput.trim()).toBe('42');

      const lastCall =
        mockedSpawn.mock.calls[mockedSpawn.mock.calls.length - 1];
      const [cmd, args] = lastCall as [string, string[]];
      expect(cmd).toBe('docker');
      expect(args).toContain('executor-python:latest');
      expect(args).toContain('--network');
      expect(args).toContain('none');
      expect(args).toContain('--read-only');
      expect(args).toContain('--cap-drop=ALL');
      expect(args).toContain('--security-opt=no-new-privileges');
    });

    it('executes JavaScript code using executor-javascript:latest', async () => {
      const mockProc = createMockChildProcess(p => {
        p.stdout.emit('data', Buffer.from('hello js\n'));
        p.emit('close', 0);
      });
      mockedSpawn.mockReturnValueOnce(mockProc);

      const runner = new DockerCodeRunner();
      const result = await runner.run({
        language: 'javascript',
        code: 'console.log("hello js")',
        expectedOutput: 'hello js',
      });

      expect(result.testCaseResults[0]?.passed).toBe(true);
      expect(result.testCaseResults[0]?.status).toBe('success');

      const lastCall =
        mockedSpawn.mock.calls[mockedSpawn.mock.calls.length - 1];
      const [, args] = lastCall as [string, string[]];
      expect(args).toContain('executor-javascript:latest');
      expect(args).toEqual(expect.arrayContaining(['--user', 'node']));
    });

    it('executes C++ code using executor-cpp:latest and detects compilation errors', async () => {
      const mockProc = createMockChildProcess(p => {
        p.stderr.emit(
          'data',
          Buffer.from(
            "/workspace/solution.cpp:1:14: error: 'broken_syntax' was not declared"
          )
        );
        p.emit('close', 1);
      });
      mockedSpawn.mockReturnValueOnce(mockProc);

      const runner = new DockerCodeRunner();
      const result = await runner.run({
        language: 'cpp',
        code: 'int main() { broken_syntax }',
        expectedOutput: '',
      });

      expect(result.compileError).toContain('broken_syntax');
      expect(result.testCaseResults).toHaveLength(0);

      const lastCall =
        mockedSpawn.mock.calls[mockedSpawn.mock.calls.length - 1];
      const [, args] = lastCall as [string, string[]];
      expect(args).toContain('executor-cpp:latest');
    });

    it('throws UnsupportedLanguageError for unknown languages', async () => {
      const runner = new DockerCodeRunner();
      await expect(
        runner.run({
          language: 'ruby',
          code: 'puts 1',
        })
      ).rejects.toThrow(UnsupportedLanguageError);
    });
  });

  describe('Abuse & Sandbox Isolation Tests', () => {
    it('enforces timeout on infinite loops and guarantees container removal via docker rm -f', async () => {
      const rmProc = createMockChildProcess();
      const runProc = createMockChildProcess();
      mockedSpawn.mockReturnValueOnce(runProc).mockReturnValue(rmProc);

      const runner = new DockerCodeRunner(new DockerRunner(), {
        defaultTimeoutMs: 25,
      });
      const result = await runner.run({
        language: 'javascript',
        code: 'while (true) {}',
        timeoutMs: 25,
      });

      expect(result.testCaseResults[0]?.status).toBe('time_limit_exceeded');
      expect(result.testCaseResults[0]?.passed).toBe(false);
      expect(runProc.kill).toHaveBeenCalledWith('SIGKILL');

      expect(mockedSpawn.mock.calls.length).toBeGreaterThanOrEqual(2);
      const [rmCmd, rmArgs] = mockedSpawn.mock.calls[1] as [string, string[]];
      expect(rmCmd).toBe('docker');
      expect(rmArgs[0]).toBe('rm');
      expect(rmArgs[1]).toBe('-f');
      expect(rmArgs[2]).toMatch(/^leetcode-sandbox-/);
    });

    it('blocks outbound network access with --network none', async () => {
      const mockProc = createMockChildProcess(p => {
        p.stderr.emit(
          'data',
          Buffer.from(
            'urllib.error.URLError: <urlopen error [Errno -3] Temporary failure in name resolution>'
          )
        );
        p.emit('close', 1);
      });
      mockedSpawn.mockReturnValueOnce(mockProc);

      const runner = new DockerCodeRunner();
      const result = await runner.run({
        language: 'python',
        code: 'import urllib.request; urllib.request.urlopen("http://example.com")',
      });

      const lastCall =
        mockedSpawn.mock.calls[mockedSpawn.mock.calls.length - 1];
      const [, args] = lastCall as [string, string[]];
      const netIdx = args.indexOf('--network');
      expect(netIdx).toBeGreaterThan(-1);
      expect(args[netIdx + 1]).toBe('none');
      expect(result.testCaseResults[0]?.status).toBe('runtime_error');
    });

    it('prevents filesystem writes outside /tmp via --read-only and :ro mount', async () => {
      const mockProc = createMockChildProcess(p => {
        p.stderr.emit(
          'data',
          Buffer.from(
            "Error: EROFS: read-only file system, open '/workspace/hack.txt'"
          )
        );
        p.emit('close', 1);
      });
      mockedSpawn.mockReturnValueOnce(mockProc);

      const runner = new DockerCodeRunner();
      const result = await runner.run({
        language: 'javascript',
        code: 'require("fs").writeFileSync("/workspace/hack.txt", "pwned")',
      });

      const lastCall =
        mockedSpawn.mock.calls[mockedSpawn.mock.calls.length - 1];
      const [, args] = lastCall as [string, string[]];
      expect(args).toContain('--read-only');
      expect(args).toContain('/tmp:rw,noexec,nosuid,size=64m');
      expect(args.some((a: string) => a.endsWith(':/workspace:ro'))).toBe(true);
      expect(result.testCaseResults[0]?.status).toBe('runtime_error');
    });

    it('mitigates fork bombs using --pids-limit and memory-swap ceiling', async () => {
      const mockProc = createMockChildProcess(p => {
        p.stderr.emit(
          'data',
          Buffer.from('Error: spawn EAGAIN (process limit reached)')
        );
        p.emit('close', 1);
      });
      mockedSpawn.mockReturnValueOnce(mockProc);

      const runner = new DockerCodeRunner();
      const result = await runner.run({
        language: 'javascript',
        code: 'const { spawn } = require("child_process"); while (true) spawn("node");',
        memoryMb: 128,
      });

      const lastCall =
        mockedSpawn.mock.calls[mockedSpawn.mock.calls.length - 1];
      const [, args] = lastCall as [string, string[]];
      expect(args).toEqual(expect.arrayContaining(['--pids-limit', '64']));
      expect(args).toEqual(expect.arrayContaining(['--memory', '128m']));
      expect(args).toEqual(expect.arrayContaining(['--memory-swap', '128m']));
      expect(result.testCaseResults[0]?.status).toBe('runtime_error');
    });
  });
});
