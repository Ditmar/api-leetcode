-- Reconcile existing API-044 data with API-029 without interpreting legacy text.
-- API-029 wraps legacy text as JSON strings, preserving its value. Only explicitly
-- configured argument arrays are promoted into the canonical JSON fields.
UPDATE test_cases SET input=function_input, expected_output=function_expected
 WHERE function_input IS NOT NULL AND jsonb_typeof(input)='string';
UPDATE problems p SET output_tolerance=COALESCE(p.output_tolerance,p.number_tolerance),
 ignore_order=(p.ignore_order OR p.unordered_output)
 WHERE EXISTS (SELECT 1 FROM test_cases t WHERE t.problem_id=p.id AND t.function_input IS NOT NULL);
ALTER TABLE problems ADD CONSTRAINT problems_output_tolerance_check
 CHECK (output_tolerance IS NULL OR (output_tolerance>=0 AND output_tolerance<'Infinity'::DOUBLE PRECISION));
