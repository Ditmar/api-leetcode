import type { ComparisonRules, HarnessCase } from './types';

export interface StoredHarnessCase extends HarnessCase {
  id: string;
}
export interface HarnessProblem {
  id: string;
  functionName: string;
  rules: ComparisonRules;
  cases: StoredHarnessCase[];
}
export interface HarnessProblemSource {
  load(id: string, mode: 'run' | 'submit'): Promise<HarnessProblem | null>;
}
