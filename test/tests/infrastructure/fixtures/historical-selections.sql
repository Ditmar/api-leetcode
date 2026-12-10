INSERT INTO users (id, email, name, password)
VALUES ('api015-user', 'api015@example.test', 'Fixture', 'unused');

INSERT INTO tests (id, name, description, difficulty, duration, updated_at)
VALUES ('api015-test', 'Legacy test', 'API-015 fixture', 'EASY', 10, now());

INSERT INTO questions (id, test_id, type, text, difficulty, options, correct_answer, updated_at)
VALUES
    ('api015-single', 'api015-test', 'MCQ', 'Single', 'EASY',
     '[{"id":"A"},{"id":"B"}]', '[" a "]', now()),
    ('api015-multiple', 'api015-test', 'MCQ', 'Multiple', 'EASY',
     '[{"id":"A"},{"id":"B"},{"id":"C"},{"id":"\u00df"},{"id":"SS"}]', '["A","C"]', now()),
    ('api015-programming', 'api015-test', 'PROGRAMMING', 'Programming', 'EASY',
     NULL, NULL, now());

INSERT INTO test_sessions (id, test_id, user_id, expires_at)
VALUES
    ('api015-historical', 'api015-test', 'api015-user', now() + interval '1 day'),
    ('api015-new', 'api015-test', 'api015-user', now() + interval '1 day');

INSERT INTO answers (id, session_id, question_id, selected_option, code, language, is_correct, points)
VALUES
    ('api015-answer-single', 'api015-historical', 'api015-single', ' a ', NULL, NULL, true, 1),
    ('api015-answer-multiple', 'api015-historical', 'api015-multiple', 'A', NULL, NULL, true, 1),
    ('api015-answer-programming', 'api015-historical', 'api015-programming', NULL, 'return 1;', 'js', false, 0);

INSERT INTO submissions (id, test_id, session_id, user_id, score, max_score, breakdown)
VALUES ('api015-submission', 'api015-test', 'api015-historical', 'api015-user', 2, 3,
        '[{"correct":2,"incorrect":1,"total":3}]');
