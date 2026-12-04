export type Json =
  | null
  | boolean
  | number
  | string
  | Json[]
  | { [key: string]: Json };
export type HarnessLanguage = 'javascript' | 'python';
export type Verdict =
  | 'accepted'
  | 'wrong_answer'
  | 'runtime_error'
  | 'compile_error'
  | 'time_limit_exceeded'
  | 'system_error';
export interface ComparisonRules {
  numberTolerance?: number;
  unordered?: boolean;
}
export interface HarnessCase {
  input: Json[];
  expectedOutput: Json;
  hidden: boolean;
}
export interface ExecutionOutput {
  stdout: string;
  stderr: string;
  exitCode: number;
  timedOut?: boolean;
  compileError?: boolean;
  outputLimitExceeded?: boolean;
}
// Implemented by API-030. The adapter must bound time, output and resources
// before buffering, and execute only inside the isolated runner.
export interface HarnessRunner {
  execute(request: {
    language: HarnessLanguage;
    source: string;
    stdin: string;
    maxOutputBytes: number;
  }): Promise<ExecutionOutput>;
}
export interface CaseResult {
  passed: boolean;
  input?: Json[];
  expectedOutput?: Json;
  actualOutput?: Json;
  stdout?: string;
}
