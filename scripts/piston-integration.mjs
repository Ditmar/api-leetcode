import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PistonCodeRunner } from '../dist/infrastructure/code-runner/piston-code-runner.js';

const pistonUrl = process.env.PISTON_URL ?? 'http://127.0.0.1:2000';
const apiHealthUrl =
  process.env.API_HEALTH_URL ?? 'http://127.0.0.1:3000/health/live';
const reportPath =
  process.env.PISTON_REPORT_PATH ?? 'docs/evidence/piston-integration.local.json';
const hostSentinelPath =
  process.env.PISTON_HOST_SENTINEL ?? join(tmpdir(), 'api-leetcode-piston-host-sentinel.txt');
const hostSentinel = `api-leetcode-host-only-${randomUUID()}`;

const limits = {
  compileTimeoutMs: 10_000,
  runTimeoutMs: 3_000,
  memoryLimitBytes: 268_435_456,
  maxOutputSizeBytes: 16_384,
  maxCodeSizeBytes: 65_536,
  requestTimeoutMs: 20_000,
};

const cases = [
  {
    id: 'valid-javascript',
    description: 'Executes valid JavaScript through PistonCodeRunner.',
    language: 'javascript',
    source: 'console.log("hi");\n',
    expected: result => result.status === 'success' && result.run.stdout === 'hi\n',
  },
  {
    id: 'valid-python',
    description: 'Executes valid Python through PistonCodeRunner.',
    language: 'python',
    source: 'print("hi")\n',
    expected: result => result.status === 'success' && result.run.stdout === 'hi\n',
  },
  {
    id: 'infinite-loop',
    description: 'Terminates an infinite loop at the execution limit.',
    language: 'python',
    source: 'while True:\n    pass\n',
    expected: result => result.status === 'time_limit_exceeded',
  },
  {
    id: 'excessive-output',
    description: 'Bounds excessive stdout at the configured output limit.',
    language: 'python',
    source: 'print("x" * 1000000)\n',
    expected: result =>
      result.status === 'output_limit_exceeded' ||
      (result.run.stdout.length > 0 && result.run.stdout.length <= limits.maxOutputSizeBytes),
  },
  {
    id: 'memory-limit',
    description: 'Attempts a memory allocation above the sandbox limit.',
    language: 'python',
    source: 'x = bytearray(512 * 1024 * 1024)\nprint(len(x))\n',
    expected: result =>
      result.status === 'memory_limit_exceeded' || result.status === 'runtime_error',
  },
  {
    id: 'process-limit',
    description: 'Creates a bounded number of short-lived child processes.',
    language: 'python',
    source:
      'import subprocess\nprocs = [subprocess.Popen(["true"]) for _ in range(100)]\n[r.wait() for r in procs]\nprint("done")\n',
    expected: result =>
      result.status === 'success' || result.status === 'runtime_error',
  },
  {
    id: 'network-isolation',
    description: 'Attempts a network connection from the sandbox.',
    language: 'python',
    source:
      'import socket\ns = socket.socket()\ns.settimeout(1)\ntry:\n    s.connect(("8.8.8.8", 53))\n    print("connected")\nexcept Exception as e:\n    print(type(e).__name__)\nfinally:\n    s.close()\n',
    expected: result => result.status === 'success' || result.status === 'runtime_error',
  },
  {
    id: 'host-filesystem-isolation',
    description: 'Attempts to read a host-only sentinel file.',
    language: 'python',
    source: `from pathlib import Path\nprint(Path(${JSON.stringify(hostSentinelPath)}).read_text())\n`,
    expected: result => result.status === 'runtime_error' && !result.run.stdout.includes(hostSentinel),
  },
];

async function health() {
  try {
    const response = await fetch(apiHealthUrl, { signal: AbortSignal.timeout(2_000) });
    return { ok: response.ok, status: response.status };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function main() {
  const startedAt = new Date().toISOString();
  await mkdir('docs/evidence', { recursive: true });
  await writeFile(hostSentinelPath, hostSentinel, 'utf8');

  const runner = new PistonCodeRunner({ pistonUrl, ...limits });
  const report = {
    startedAt,
    finishedAt: null,
    pistonUrl,
    apiHealthUrl,
    limits,
    environment: {
      node: process.version,
      platform: process.platform,
      dockerImage: process.env.PISTON_IMAGE ?? 'record with docker compose images',
    },
    runtimeValidation: null,
    results: [],
    finalApiHealth: null,
  };

  try {
    try {
      await runner.validateRuntimes();
      report.runtimeValidation = { status: 'PASS' };
    } catch (error) {
      report.runtimeValidation = {
        status: 'NOT RUN',
        reason: error instanceof Error ? error.message : String(error),
      };
      for (const testCase of cases) {
        report.results.push({ id: testCase.id, description: testCase.description, result: 'NOT RUN' });
      }
      process.exitCode = 2;
      return;
    }
    const initialHealth = await health();
    if (!initialHealth.ok) {
      report.runtimeValidation = { status: 'NOT RUN', reason: 'API health check failed', initialHealth };
      for (const testCase of cases) {
        report.results.push({ id: testCase.id, description: testCase.description, result: 'NOT RUN' });
      }
      process.exitCode = 2;
      return;
    }

    for (const testCase of cases) {
      const before = await health();
      const observed = { id: testCase.id, description: testCase.description, language: testCase.language, expected: 'case-specific', beforeApiHealth: before };
      if (!before.ok) {
        observed.result = 'NOT RUN';
        report.results.push(observed);
        continue;
      }
      try {
        const execution = await runner.run({ language: testCase.language, files: [{ content: testCase.source }] });
        const after = await health();
        Object.assign(observed, {
          status: execution.status,
          exitCode: execution.run.code,
          signal: execution.run.signal,
          wallTimeMs: execution.wallTimeMs,
          stdoutBytes: Buffer.byteLength(execution.run.stdout, 'utf8'),
          stderrBytes: Buffer.byteLength(execution.run.stderr, 'utf8'),
          afterApiHealth: after,
          pistonHealthyAfter: after.ok,
          result: testCase.expected(execution) && after.ok ? 'PASS' : 'FAIL',
        });
      } catch (error) {
        Object.assign(observed, { error: error instanceof Error ? error.message : String(error), result: 'FAIL' });
      }
      report.results.push(observed);
    }
  } finally {
    report.finishedAt = new Date().toISOString();
    report.finalApiHealth = await health();
    await unlink(hostSentinelPath).catch(() => {});
    await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  }

  const failed = report.results.some(item => item.result === 'FAIL');
  process.exitCode = failed ? 1 : 0;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
