import { describe, it, expect } from 'vitest';

import {
  toProblemDetailDto,
  toProblemSummaryDto,
} from '../../../../src/problems/application/dtos/problem-response.dto';
import {
  Problem,
  StarterCode,
  TestCase,
} from '../../../../src/problems/domain/entities/problem.entity';

const SECRET_EXAMPLE_OUTPUT = 'SECRET_EXAMPLE_OUTPUT_9f3a';
const SECRET_HIDDEN_INPUT = 'SECRET_HIDDEN_INPUT_9f3a';
const SECRET_HIDDEN_OUTPUT = 'SECRET_HIDDEN_OUTPUT_9f3a';
const SECRET_VISIBLE_NOT_EXAMPLE = 'SECRET_VISIBLE_NOT_EXAMPLE_9f3a';

const buildProblem = (): Problem =>
  new Problem(
    'p-1',
    'two-sum',
    'Two Sum',
    'Descripción',
    'EASY',
    ['Array'],
    ['1 <= n <= 10'],
    true,
    3,
    4,
    [
      new TestCase(
        'tc-2',
        'p-1',
        [SECRET_HIDDEN_INPUT],
        SECRET_HIDDEN_OUTPUT,
        null,
        false,
        2
      ),
      new TestCase(
        'tc-1',
        'p-1',
        [1, 2],
        SECRET_EXAMPLE_OUTPUT,
        'ejemplo',
        true,
        1
      ),
      // Not hidden but not an example either: the judge uses it, the student does not see it.
      new TestCase(
        'tc-3',
        'p-1',
        [SECRET_VISIBLE_NOT_EXAMPLE],
        0,
        null,
        false,
        3,
        false
      ),
    ],
    [new StarterCode('sc-1', 'p-1', 'typescript', 'function f() {}')],
    7,
    true,
    { functionName: 'twoSum', outputTolerance: 0.001, ignoreOrder: true }
  );

describe('toProblemDetailDto - no filtra datos privados (API-016)', () => {
  it('la respuesta JSON no contiene expectedOutput, test cases ocultos ni ajustes del juez', () => {
    const json = JSON.stringify(toProblemDetailDto(buildProblem()));

    expect(json).not.toContain('expectedOutput');
    expect(json).not.toContain(SECRET_EXAMPLE_OUTPUT);
    expect(json).not.toContain(SECRET_HIDDEN_INPUT);
    expect(json).not.toContain(SECRET_HIDDEN_OUTPUT);
    expect(json).not.toContain(SECRET_VISIBLE_NOT_EXAMPLE);
    expect(json).not.toContain('outputTolerance');
    expect(json).not.toContain('ignoreOrder');
  });

  it('sí devuelve el ejemplo (solo input y explicación) y el código inicial', () => {
    const dto = toProblemDetailDto(buildProblem(), 'solved');

    expect(dto.examples).toEqual([
      { id: 'tc-1', input: [1, 2], explanation: 'ejemplo', order: 1 },
    ]);
    expect(dto.starterCodes).toEqual([
      { language: 'typescript', code: 'function f() {}' },
    ]);
    expect(dto).toMatchObject({
      number: 7,
      functionName: 'twoSum',
      status: 'solved',
    });
  });
});

describe('toProblemSummaryDto (ADR-003)', () => {
  it('usa dificultad en minúsculas, número, tasa redondeada y status por defecto', () => {
    expect(toProblemSummaryDto(buildProblem())).toEqual({
      id: 'p-1',
      number: 7,
      slug: 'two-sum',
      title: 'Two Sum',
      difficulty: 'easy',
      tags: ['Array'],
      acceptanceRate: 75,
      status: 'unsolved',
    });
  });
});
