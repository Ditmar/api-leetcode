import { z } from 'zod';

/** Zod schemas for the admin routes (API-034). Unknown fields are rejected. */

export const idParam = z.object({ id: z.uuid('id must be a UUID') });

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(100).optional(),
});

const atLeastOneField = (value: object) => Object.keys(value).length > 0;
const NOTHING_TO_UPDATE = { message: 'Send at least one field to update' };

// ---------- Tags ----------

export const tagBody = z.strictObject({
  name: z.string().trim().min(1).max(50),
});

// ---------- Companies ----------

const companyName = z.string().trim().min(1).max(120);
const companyLogo = z.url().max(500).nullable();

export const createCompanyBody = z.strictObject({
  name: companyName,
  logo: companyLogo.optional(),
});

export const updateCompanyBody = z
  .strictObject({
    name: companyName.optional(),
    logo: companyLogo.optional(),
  })
  .refine(atLeastOneField, NOTHING_TO_UPDATE);

// ---------- Courses ----------

const courseTitle = z.string().trim().min(3).max(150);
const courseDescription = z.string().trim().min(1).max(5000);

export const createCourseBody = z.strictObject({
  title: courseTitle,
  description: courseDescription,
  isActive: z.boolean().optional(),
});

export const updateCourseBody = z
  .strictObject({
    title: courseTitle.optional(),
    description: courseDescription.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(atLeastOneField, NOTHING_TO_UPDATE);

// ---------- Tests ----------

/** `easy`, `Easy` and `EASY` are the same; stored in upper case like the seed data. */
const difficulty = z.preprocess(
  value => (typeof value === 'string' ? value.trim().toUpperCase() : value),
  z.enum(['EASY', 'MEDIUM', 'HARD'])
);

const testFields = {
  name: z.string().trim().min(3).max(150),
  description: z.string().trim().min(1).max(5000),
  companyId: z.uuid('companyId must be a UUID').nullable(),
  difficulty,
  /** Minutes. */
  duration: z.number().int().min(1).max(600),
  isActive: z.boolean(),
};

export const createTestBody = z.strictObject({
  ...testFields,
  companyId: testFields.companyId.optional(),
  isActive: testFields.isActive.optional(),
});

export const updateTestBody = z
  .strictObject(testFields)
  .partial()
  .refine(atLeastOneField, NOTHING_TO_UPDATE);

export const copyTestBody = z.strictObject({
  name: testFields.name.optional(),
});

// ---------- Questions ----------

export const questionParams = z.object({
  testId: z.uuid('testId must be a UUID'),
  questionId: z.uuid('questionId must be a UUID'),
});

export const testIdParam = questionParams.pick({ testId: true });

/** Same rule as the grader (`grade-selection.ts`): trim, ASCII upper case. */
const optionId = z
  .string()
  .trim()
  .min(1)
  .max(20)
  .transform(id => id.replace(/[a-z]/g, letter => letter.toUpperCase()));

const questionFields = {
  text: z.string().trim().min(1).max(10000),
  difficulty,
  points: z.number().int().min(1).max(100).default(1),
  /** Seconds. */
  timeLimit: z.number().int().min(5).max(7200).nullable().default(null),
  order: z.number().int().min(0).max(10000).optional(),
};

const duplicates = (ids: string[]) =>
  ids.filter((id, index) => ids.indexOf(id) !== index);

const mcqQuestion = z
  .strictObject({
    ...questionFields,
    type: z.literal('MCQ'),
    selectionMode: z.enum(['SINGLE', 'MULTIPLE']),
    options: z
      .array(
        z.strictObject({
          id: optionId,
          text: z.string().trim().min(1).max(1000),
        })
      )
      .min(2, 'An MCQ question needs at least 2 options')
      .max(10),
    correctAnswer: z
      .array(optionId)
      .min(1, 'An MCQ question needs at least 1 correct answer'),
  })
  .superRefine((question, ctx) => {
    const optionIds = question.options.map(option => option.id);
    const repeatedOptions = duplicates(optionIds);
    if (repeatedOptions.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: `Option ids must be unique: ${repeatedOptions.join(', ')}`,
      });
    }
    if (duplicates(question.correctAnswer).length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['correctAnswer'],
        message: 'Correct answers must be unique',
      });
    }
    const unknown = question.correctAnswer.filter(
      id => !optionIds.includes(id)
    );
    if (unknown.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['correctAnswer'],
        message: `Not an option id: ${unknown.join(', ')}`,
      });
    }
    if (
      question.selectionMode === 'SINGLE' &&
      question.correctAnswer.length !== 1
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['correctAnswer'],
        message: 'A SINGLE question has exactly 1 correct answer',
      });
    }
  });

const programmingQuestion = z.strictObject({
  ...questionFields,
  type: z.literal('PROGRAMMING'),
  programmingData: z.strictObject({
    starterCode: z.string().max(20000).nullable().optional(),
    testCases: z
      .array(
        z.strictObject({
          input: z.string().max(10000),
          expectedOutput: z.string().max(10000),
          explanation: z.string().max(2000).nullable().optional(),
          isExample: z.boolean().optional(),
        })
      )
      .min(1, 'A programming question needs at least 1 test case')
      .max(100),
    expectedOutput: z.unknown().optional(),
  }),
});

/** Create and replace use the full question; `type` picks the rules. */
export const questionBody = z.discriminatedUnion('type', [
  mcqQuestion,
  programmingQuestion,
]);

// ---------- Problem test cases ----------

export const testCaseParams = z.object({
  problemId: z.uuid('problemId must be a UUID'),
  testCaseId: z.uuid('testCaseId must be a UUID'),
});

export const problemIdParam = testCaseParams.pick({ problemId: true });

/** Create and replace use the full test case (same fields as `POST /api/problems`). */
export const testCaseBody = z
  .strictObject({
    /** JSON argument list for the student's function, e.g. `[[2, 7, 11, 15], 9]`. */
    input: z.array(z.json()).max(20),
    /** Any JSON value, `null` included, but the field is required. */
    expectedOutput: z.json(),
    explanation: z.string().trim().max(2000).nullable().optional(),
    isExample: z.boolean().optional(),
    isHidden: z.boolean().optional(),
    order: z.number().int().min(0).max(10000).optional(),
  })
  .refine(body => !(body.isExample && body.isHidden), {
    path: ['isHidden'],
    message: 'An example test case cannot be hidden',
  })
  .refine(body => JSON.stringify(body).length <= 100_000, {
    path: ['_'],
    message: 'The test case is too large (max 100 KB)',
  });
