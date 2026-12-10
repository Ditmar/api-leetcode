import { buildProgram } from './build-program';
import { compareOutput } from '../domain/compare';
import type {
  CaseResult,
  ComparisonRules,
  HarnessCase,
  HarnessLanguage,
  HarnessRunner,
  Json,
  Verdict,
} from '../domain/types';

const MAX_OUTPUT_BYTES = 65536;
const MAX_PRINT_BYTES = 4096;
function boundedPrints(value: string): string {
  // Omit a final partial UTF-8 character instead of returning a replacement glyph.
  return new TextDecoder().decode(
    Buffer.from(value).subarray(0, MAX_PRINT_BYTES),
    { stream: true }
  );
}
const priority: Record<Verdict, number> = {
  accepted: 0,
  wrong_answer: 1,
  time_limit_exceeded: 2,
  runtime_error: 3,
  compile_error: 4,
  system_error: 5,
};

export class GradeSolution {
  constructor(private readonly runner: HarnessRunner) {}

  async execute(request: {
    language: HarnessLanguage;
    code: string;
    functionName: string;
    cases: HarnessCase[];
    rules?: ComparisonRules;
    signal?: AbortSignal;
  }): Promise<{
    status: Verdict;
    passed: number;
    total: number;
    results: CaseResult[];
  }> {
    if (request.cases.length === 0 || request.cases.length > 100)
      throw new Error('Expected 1 to 100 test cases');
    // Validate comparison settings before starting any sandbox execution.
    compareOutput(null, null, request.rules);
    let status: Verdict = 'accepted';
    let passed = 0;
    const results: CaseResult[] = [];
    for (const test of request.cases) {
      if (request.signal?.aborted) throw new Error('Grading cancelled');
      // Expected output is intentionally excluded from the generated program.
      const program = buildProgram(
        request.language,
        request.code,
        request.functionName,
        test.input
      );
      let verdict: Verdict = 'runtime_error';
      let actualOutput: Json | undefined;
      let stdout = '';
      try {
        const output = await this.runner.execute({
          language: request.language,
          source: program.source,
          stdin: program.stdin,
          maxOutputBytes: MAX_OUTPUT_BYTES,
        });
        if (request.signal?.aborted) throw new Error('Grading cancelled');
        stdout = boundedPrints(output.stdout);
        if (output.timedOut) verdict = 'time_limit_exceeded';
        else if (output.compileError) verdict = 'compile_error';
        else if (
          output.exitCode !== 0 ||
          output.outputLimitExceeded ||
          Buffer.byteLength(output.stdout) + Buffer.byteLength(output.stderr) >
            MAX_OUTPUT_BYTES
        )
          verdict = 'runtime_error';
        else {
          const start = output.stdout.indexOf(program.begin);
          const end = output.stdout.indexOf(
            program.end,
            start + program.begin.length
          );
          if (
            start >= 0 &&
            end > start &&
            output.stdout.indexOf(program.begin, start + program.begin.length) <
              0 &&
            output.stdout.indexOf(program.end, end + program.end.length) < 0
          ) {
            try {
              actualOutput = JSON.parse(
                output.stdout.slice(start + program.begin.length, end)
              ) as Json;
              verdict = compareOutput(
                actualOutput!,
                test.expectedOutput,
                request.rules
              )
                ? 'accepted'
                : 'wrong_answer';
              const prints =
                output.stdout.slice(0, start) +
                output.stdout.slice(end + program.end.length);
              stdout = boundedPrints(prints);
            } catch {
              verdict = 'runtime_error';
            }
          }
        }
      } catch {
        verdict = 'system_error';
      }
      const ok = verdict === 'accepted';
      if (ok) passed++;
      if (priority[verdict] > priority[status]) status = verdict;
      results.push(
        test.hidden
          ? { passed: ok }
          : {
              passed: ok,
              input: test.input,
              expectedOutput: test.expectedOutput,
              ...(actualOutput === undefined ? {} : { actualOutput }),
              stdout,
            }
      );
    }
    return { status, passed, total: request.cases.length, results };
  }
}
