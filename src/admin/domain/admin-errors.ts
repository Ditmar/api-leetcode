import {
  ConflictError,
  NotFoundError,
} from '../../share/domain/errors/http-errors';

export class TagNotFoundError extends NotFoundError {
  constructor(id: string) {
    super(`Tag ${id} not found`, { code: 'TAG_NOT_FOUND' });
  }
}

export class TagNameTakenError extends ConflictError {
  constructor(name: string) {
    super(`A tag named "${name}" already exists`, {
      code: 'TAG_NAME_TAKEN',
      details: { name },
    });
  }
}

export class TagInUseError extends ConflictError {
  constructor(problemCount: number) {
    super('The tag is used by problems; remove it from them first', {
      code: 'TAG_IN_USE',
      details: { problemCount },
    });
  }
}

export class CompanyNotFoundError extends NotFoundError {
  constructor(id: string) {
    super(`Company ${id} not found`, { code: 'COMPANY_NOT_FOUND' });
  }
}

export class CompanyInUseError extends ConflictError {
  constructor(testCount: number) {
    super('The company has tests; move or delete them first', {
      code: 'COMPANY_IN_USE',
      details: { testCount },
    });
  }
}

export class CourseNotFoundError extends NotFoundError {
  constructor(id: string) {
    super(`Course ${id} not found`, { code: 'COURSE_NOT_FOUND' });
  }
}

export class TestNotFoundError extends NotFoundError {
  constructor(id: string) {
    super(`Test ${id} not found`, { code: 'TEST_NOT_FOUND' });
  }
}

export class QuestionNotFoundError extends NotFoundError {
  constructor(id: string) {
    super(`Question ${id} not found in this test`, {
      code: 'QUESTION_NOT_FOUND',
    });
  }
}

/**
 * Users already started this test, so its questions are frozen: their answers and
 * scores point to them. Copy the test (`POST /api/admin/tests/{id}/copy`) instead.
 */
export class TestLockedError extends ConflictError {
  constructor(sessionCount: number, submissionCount: number) {
    super(
      'Users already took this test; its questions cannot change. Copy the test to make a new version',
      { code: 'TEST_LOCKED', details: { sessionCount, submissionCount } }
    );
  }
}

export class ProblemNotFoundError extends NotFoundError {
  constructor(id: string) {
    super(`Problem ${id} not found`, { code: 'PROBLEM_NOT_FOUND' });
  }
}

export class TestCaseNotFoundError extends NotFoundError {
  constructor(id: string) {
    super(`Test case ${id} not found in this problem`, {
      code: 'TEST_CASE_NOT_FOUND',
    });
  }
}

/** Same rule as `POST /api/problems`: students need one visible example. */
export class ProblemNeedsExampleError extends ConflictError {
  constructor() {
    super('A problem must keep at least one visible example test case', {
      code: 'PROBLEM_NEEDS_EXAMPLE',
    });
  }
}

export class TooManyTestCasesError extends ConflictError {
  constructor(max: number) {
    super(`A problem can have at most ${max} test cases`, {
      code: 'TOO_MANY_TEST_CASES',
      details: { max },
    });
  }
}
