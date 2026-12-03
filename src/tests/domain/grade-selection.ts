import { ValidationError } from '../../share/domain/errors';

import type { Question } from './entities/Question';

export class InvalidSelectionError extends ValidationError {}

const normalizeOptionId = (id: string): string =>
  id.trim().replace(/[a-z]/g, letter => letter.toUpperCase());

export const gradeSelection = (
  question: Pick<Question, 'selectionMode' | 'options' | 'correctAnswer'>,
  selection: readonly string[]
): { selectedOptions: string[]; isCorrect: boolean } => {
  const { selectionMode, options, correctAnswer } = question;
  const optionIds: unknown[] = Array.isArray(options)
    ? options.map(option => option?.id)
    : [];
  if (
    !selectionMode ||
    optionIds.length === 0 ||
    !optionIds.every(id => typeof id === 'string' && normalizeOptionId(id)) ||
    !Array.isArray(correctAnswer) ||
    !correctAnswer.every(id => typeof id === 'string' && normalizeOptionId(id))
  ) {
    throw new Error('Invalid multiple-choice question configuration');
  }

  const available = new Set((optionIds as string[]).map(normalizeOptionId));
  const correct = new Set(correctAnswer.map(normalizeOptionId));
  if (
    available.size !== optionIds.length ||
    correct.size !== correctAnswer.length ||
    correct.size === 0 ||
    (selectionMode === 'SINGLE' && correct.size > 1) ||
    [...correct].some(id => !available.has(id))
  ) {
    throw new Error('Invalid multiple-choice question configuration');
  }

  const selectedOptions = selection.map(normalizeOptionId);
  if (selectedOptions.some(id => !id)) {
    throw new InvalidSelectionError('Option identifiers cannot be blank');
  }
  const selected = new Set(selectedOptions);
  if (selected.size !== selectedOptions.length) {
    throw new InvalidSelectionError('Duplicate option identifiers');
  }
  if (selectionMode === 'SINGLE' && selected.size > 1) {
    throw new InvalidSelectionError(
      'SINGLE questions accept at most one option'
    );
  }
  if (selectedOptions.some(id => !available.has(id))) {
    throw new InvalidSelectionError('Unknown option identifier');
  }

  return {
    selectedOptions,
    isCorrect:
      selected.size === correct.size &&
      selectedOptions.every(id => correct.has(id)),
  };
};
