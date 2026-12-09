import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { describe, expect, it } from 'vitest';

const url = process.env.HARNESS_TEST_DATABASE_URL;
if (
  url &&
  (!['localhost', '127.0.0.1'].includes(new URL(url).hostname) ||
    new URL(url).pathname !== '/api044_test')
)
  throw new Error('Migration check requires local api044_test');
describe.skipIf(!url)('API-044 to API-029 migration compatibility', () => {
  it('preserves legacy strings, configured JSON/null, comparison rules and relational tags', async () => {
    const db = new PrismaClient({ datasources: { db: { url } } });
    const schema = 'upgrade_' + randomUUID().replace(/-/g, '');
    try {
      await db.$transaction(
        async tx => {
          await tx.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
          await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schema}"`);
          async function migrate(name: string) {
            const sql = readFileSync(
              `prisma/migrations/${name}/migration.sql`,
              'utf8'
            ).replace(/--[^\n]*/g, '');
            for (const statement of sql
              .split(';')
              .map(value => value.trim())
              .filter(Boolean))
              await tx.$executeRawUnsafe(statement);
          }
          await migrate('20261105000000_baseline');
          await migrate('20261203010000_function_harness_cases');
          await tx.$executeRawUnsafe(
            `INSERT INTO problems(id,slug,title,description,difficulty,tags,constraints,updated_at,function_name,number_tolerance,unordered_output) VALUES ('configured','configured','Configured','Fixture','EASY',ARRAY[' Array ','Array','Functions'],ARRAY[]::text[],now(),'answer',0.01,true),('legacy','legacy','Legacy','Fixture','EASY',ARRAY['Old'],ARRAY[]::text[],now(),NULL,0,false)`
          );
          await tx.$executeRawUnsafe(
            `INSERT INTO test_cases(id,problem_id,input,expected_output,is_example,function_input,function_expected) VALUES ('configured','configured','old input','old expected',true,'[null]'::jsonb,'null'::jsonb),('legacy','legacy','[1,2]','3',false,NULL,NULL)`
          );
          await migrate('20261203120000_problems_module');
          await migrate('20261206010000_canonical_function_cases');
          const rows = await tx.$queryRawUnsafe<
            Array<{
              id: string;
              input: unknown;
              expected_output: unknown;
              is_hidden: boolean;
            }>
          >(
            'SELECT id,input,expected_output,is_hidden FROM test_cases ORDER BY id'
          );
          expect(rows).toEqual([
            {
              id: 'configured',
              input: [null],
              expected_output: null,
              is_hidden: false,
            },
            {
              id: 'legacy',
              input: '[1,2]',
              expected_output: '3',
              is_hidden: true,
            },
          ]);
          const rules = await tx.$queryRawUnsafe<
            Array<{ output_tolerance: number; ignore_order: boolean }>
          >(
            "SELECT output_tolerance,ignore_order FROM problems WHERE id='configured'"
          );
          expect(rules).toEqual([
            { output_tolerance: 0.01, ignore_order: true },
          ]);
          const tags = await tx.$queryRawUnsafe<Array<{ name: string }>>(
            "SELECT t.name FROM tags t JOIN problem_tags pt ON pt.tag_id=t.id WHERE pt.problem_id='configured' ORDER BY t.name"
          );
          expect(tags).toEqual([{ name: 'Array' }, { name: 'Functions' }]);
          await tx.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
        },
        { timeout: 20000 }
      );
    } finally {
      await db.$disconnect();
    }
  });
});
