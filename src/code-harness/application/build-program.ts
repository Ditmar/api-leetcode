import { randomBytes } from 'node:crypto';
import type { HarnessLanguage, Json } from '../domain/types';

export interface Program {
  source: string;
  stdin: string;
  begin: string;
  end: string;
}

export function buildProgram(
  language: HarnessLanguage,
  code: string,
  functionName: string,
  input: Json[]
): Program {
  if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(functionName))
    throw new Error('Invalid function name');
  if (Buffer.byteLength(code, 'utf8') > 20000)
    throw new Error('Source exceeds 20000 bytes');
  if (!Array.isArray(input))
    throw new Error('Input must be a JSON argument list');
  const stdin = JSON.stringify(input);
  if (Buffer.byteLength(stdin, 'utf8') > 65536)
    throw new Error('Input exceeds 65536 bytes');
  const nonce = randomBytes(24).toString('hex');
  const begin = `__RESULT_${nonce}_BEGIN__`;
  const end = `__RESULT_${nonce}_END__`;
  let source: string;
  if (language === 'javascript') {
    source = `${code}\n; (async () => {\nconst args = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));\nconst result = await ${functionName}(...args);\nconst json = JSON.stringify(result, (_key, value) => {\nif ((typeof value === 'number' && !Number.isFinite(value)) || typeof value === 'undefined' || typeof value === 'function' || typeof value === 'symbol') throw new Error('Result must be JSON');\nreturn value;\n});\nif (json === undefined) throw new Error('Result must be JSON');\nprocess.stdout.write(${JSON.stringify(begin)} + json + ${JSON.stringify(end)});\n})().catch(() => { process.exitCode = 1; });\n`;
  } else if (language === 'python') {
    source = `${code}\n\ndef __harness_${nonce}():\n    import sys, json\n    args = json.loads(sys.stdin.read())\n    result = ${functionName}(*args)\n    encoded = json.dumps(result, allow_nan=False, separators=(',', ':'))\n    sys.stdout.write(${JSON.stringify(begin)} + encoded + ${JSON.stringify(end)})\n\n__harness_${nonce}()\n`;
  } else throw new Error('Unsupported harness language');
  return { source, stdin, begin, end };
}
