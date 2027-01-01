import type { RouteDraft, Stop } from './models';
import { emptyDraft, instructionText, packageLimit, toPayload, validateDraft } from './routeRules';

const firstStop: Stop = {
  id: 'B',
  name: 'Birch Street',
  address: '1 Birch Street',
  phone: '123',
  packagesMax: 3,
};
const secondStop: Stop = { ...firstStop, id: 'A', name: 'Ash Street', packagesMax: null };

test('packagesRespectKnownOr999Limit', () => {
  expect(packageLimit(firstStop)).toBe(3);
  expect(packageLimit(secondStop)).toBe(999);
  expect(packageLimit({ ...firstStop, packagesMax: 0 })).toBe(999);
  expect(packageLimit({ ...firstStop, packagesMax: 1.5 })).toBe(999);
});

test('emptyTrimmedInstructionHasCardError', () => {
  const draft: RouteDraft = {
    ...emptyDraft(),
    mode: 'multi',
    stops: [
      { stop: firstStop, packages: 1, instructions: ' \n\t ' },
      { stop: secondStop, packages: 1, instructions: 'Ring bell' },
    ],
  };

  const errors = validateDraft(draft);

  expect(Object.keys(errors)).toEqual(['B']);
  expect(errors.B).toEqual(expect.any(String));
});

test('rejects an empty route', () => {
  expect(validateDraft(emptyDraft())['']).toEqual(expect.any(String));
});

test('reports invalid package counts from an existing draft', () => {
  const draft: RouteDraft = {
    ...emptyDraft(),
    mode: 'multi',
    stops: [
      { stop: firstStop, packages: 4, instructions: 'Ring bell' },
      { stop: secondStop, packages: 1000, instructions: 'Use front entrance' },
    ],
  };

  expect(Object.keys(validateDraft(draft))).toEqual(['B', 'A']);
});

test('looks up validation errors for any stop ID', () => {
  const draft: RouteDraft = {
    ...emptyDraft(),
    mode: 'multi',
    stops: [
      { stop: { ...firstStop, id: 'toString' }, packages: 1, instructions: 'Ring bell' },
      { stop: { ...firstStop, id: '__proto__' }, packages: 1, instructions: '' },
    ],
  };

  const errors = validateDraft(draft);

  expect(errors.toString).toBeUndefined();
  expect(errors.__proto__).toEqual(expect.any(String));
});

test('payloadPreservesSelectionOrder', () => {
  const draft: RouteDraft = {
    ...emptyDraft(),
    mode: 'multi',
    stops: [
      { stop: firstStop, packages: 2, instructions: '  Ring bell\n' },
      { stop: secondStop, packages: 1, instructions: ' Use front entrance ' },
    ],
  };

  expect(toPayload(draft)).toEqual({
    stops: [
      { stop_id: 'B', packages: 2, instructions: 'Ring bell' },
      { stop_id: 'A', packages: 1, instructions: 'Use front entrance' },
    ],
  });
});

test('bounds instructions already present in a draft before sending', () => {
  const draft: RouteDraft = {
    ...emptyDraft(),
    stops: [{ stop: firstStop, packages: 1, instructions: 'a'.repeat(199) + '😀' }],
  };

  expect(toPayload(draft).stops[0].instructions).toBe('a'.repeat(199));
});

test('instructionDoesNotSplitEmoji', () => {
  expect(instructionText('a'.repeat(199) + '😀')).toBe('a'.repeat(199));
  expect(instructionText('a'.repeat(198) + '😀').length).toBe(200);
});
