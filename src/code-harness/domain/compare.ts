import type { ComparisonRules, Json } from './types';

export function compareOutput(
  actual: Json,
  expected: Json,
  rules: ComparisonRules = {}
): boolean {
  const tolerance = rules.numberTolerance ?? 0;
  if (!Number.isFinite(tolerance) || tolerance < 0)
    throw new Error('Invalid number tolerance');
  let work = 0;
  const tick = (): void => {
    if (++work > 2000000) throw new Error('Comparison work limit exceeded');
  };
  const equal = (a: Json, b: Json, depth: number): boolean => {
    tick();
    if (depth > 64) return false;
    if (typeof a === 'number' && typeof b === 'number')
      return (
        Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance
      );
    if (a === b) return true;
    if (
      a === null ||
      b === null ||
      typeof a !== 'object' ||
      typeof b !== 'object'
    )
      return false;
    if (Array.isArray(a) || Array.isArray(b)) {
      return (
        Array.isArray(a) &&
        Array.isArray(b) &&
        a.length === b.length &&
        a.every((item, index) => equal(item, b[index]!, depth + 1))
      );
    }
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every(
        key =>
          Object.prototype.hasOwnProperty.call(b, key) &&
          equal(a[key]!, b[key]!, depth + 1)
      )
    );
  };
  // Only the outer result is unordered: nested arrays retain their meaning.
  if (rules.unordered && Array.isArray(actual) && Array.isArray(expected)) {
    if (actual.length !== expected.length || actual.length > 1000) return false;
    // Bipartite matching handles overlapping tolerance ranges and duplicates.
    const matched = new Array<number>(expected.length).fill(-1);
    const match = (index: number, seen: Set<number>): boolean => {
      for (let j = 0; j < expected.length; j++) {
        tick();
        if (seen.has(j) || !equal(actual[index]!, expected[j]!, 0)) continue;
        seen.add(j);
        if (matched[j] === -1 || match(matched[j]!, seen)) {
          matched[j] = index;
          return true;
        }
      }
      return false;
    };
    return actual.every((_, index) => match(index, new Set()));
  }
  return equal(actual, expected, 0);
}
