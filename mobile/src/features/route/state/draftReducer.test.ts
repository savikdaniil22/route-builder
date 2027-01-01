import type { Stop, Submission } from '@/domain/models';
import { emptyDraft } from '@/domain/routeRules';

import { draftReducer, type DraftAction } from './draftReducer';

const firstStop: Stop = {
  id: 'B',
  name: 'Birch Street',
  address: '1 Birch Street',
  phone: '123',
  packagesMax: 3,
};
const secondStop: Stop = { ...firstStop, id: 'A', name: 'Ash Street', packagesMax: null };

function selectedDraft(mode: 'one' | 'multi') {
  const draft = draftReducer(emptyDraft(), { type: 'setMode', mode });
  return draftReducer(draft, { type: 'select', stop: firstStop });
}

test('oneModeReplacesAndMultiDeduplicates', () => {
  const one = selectedDraft('one');
  const replacement = draftReducer(one, { type: 'select', stop: secondStop });
  expect(replacement.stops).toEqual([{ stop: secondStop, packages: 1, instructions: '' }]);

  const multi = selectedDraft('multi');
  const both = draftReducer(multi, { type: 'select', stop: secondStop });
  const toggled = draftReducer(both, { type: 'select', stop: { ...firstStop } });
  expect(both.stops.map(({ stop }) => stop.id)).toEqual(['B', 'A']);
  expect(toggled.stops.map(({ stop }) => stop.id)).toEqual(['A']);
});

test('reselecting the same ID in one mode preserves the draft stop', () => {
  const draft = draftReducer(selectedDraft('one'), {
    type: 'setInstructions', id: 'B', text: 'Ring bell',
  });

  expect(draftReducer(draft, { type: 'select', stop: { ...firstStop } })).toBe(draft);
});

test('modeSwitchKeepsFirst', () => {
  const both = draftReducer(selectedDraft('multi'), { type: 'select', stop: secondStop });
  const one = draftReducer(both, { type: 'setMode', mode: 'one' });

  expect(one.mode).toBe('one');
  expect(one.stops).toEqual([{ stop: firstStop, packages: 1, instructions: '' }]);
  expect(both.stops).toHaveLength(2);
});

test.each([
  { stop: firstStop, limit: 3 },
  { stop: secondStop, limit: 999 },
] as const)('accepts $limit packages and rejects invalid quantities for $stop.id', ({ stop, limit }) => {
  const initial = draftReducer(emptyDraft(), { type: 'select', stop });
  const atLimit = draftReducer(initial, { type: 'setPackages', id: stop.id, packages: limit });

  expect(atLimit.stops[0].packages).toBe(limit);
  expect(initial.stops[0].packages).toBe(1);
  for (const packages of [0, 1.5, limit + 1, NaN, Infinity]) {
    expect(draftReducer(atLimit, { type: 'setPackages', id: stop.id, packages })).toBe(atLimit);
  }
});

test('clearOnlyTouchesCurrentCard', () => {
  const both = draftReducer(selectedDraft('multi'), { type: 'select', stop: secondStop });
  const firstText = draftReducer(both, { type: 'setInstructions', id: 'B', text: 'Ring bell' });
  const texts = draftReducer(firstText, { type: 'setInstructions', id: 'A', text: 'Leave at door' });

  const cleared = draftReducer(texts, { type: 'clearInstructions', id: 'B' });

  expect(cleared.stops[0].instructions).toBe('');
  expect(cleared.stops[1]).toBe(texts.stops[1]);
  expect(texts.stops.map(({ instructions }) => instructions)).toEqual(['Ring bell', 'Leave at door']);
});

test('bounds instruction edits without trimming their whitespace', () => {
  const text = ' ' + 'a'.repeat(198);
  const updated = draftReducer(selectedDraft('one'), {
    type: 'setInstructions', id: 'B', text: text + '😀',
  });

  expect(updated.stops[0].instructions).toBe(text);
});

test('removes just the specified stop', () => {
  const both = draftReducer(selectedDraft('multi'), { type: 'select', stop: secondStop });
  expect(draftReducer(both, { type: 'remove', id: 'B' }).stops.map(({ stop }) => stop.id)).toEqual(['A']);
});

test('reset restores the empty single-stop draft', () => {
  expect(draftReducer(selectedDraft('multi'), { type: 'reset' })).toEqual({
    schemaVersion: 1,
    mode: 'one',
    stops: [],
    submission: { status: 'editing' },
  });
});

test.each<Submission>([
  { status: 'submitting', payload: { stops: [] } },
  { status: 'created', routeId: 'R' },
  { status: 'unknown', payload: { stops: [] } },
])('ignores edits while $status', (submission) => {
  const draft = { ...selectedDraft('one'), submission };
  const actions: DraftAction[] = [
    { type: 'select', stop: secondStop },
    { type: 'remove', id: 'B' },
    { type: 'setMode', mode: 'multi' },
    { type: 'setPackages', id: 'B', packages: 2 },
    { type: 'setInstructions', id: 'B', text: 'Ring bell' },
    { type: 'clearInstructions', id: 'B' },
    { type: 'reset' },
  ];

  for (const action of actions) {
    expect(draftReducer(draft, action)).toBe(draft);
  }
});

test('refreshing limit preserves text and quantity until user explicitly changes it',()=>{
 const s={id:'limit',name:'A',address:'B',phone:'C',packagesMax:10};
 let d=draftReducer(emptyDraft(),{type:'select',stop:s});
 d=draftReducer(d,{type:'setPackages',id:s.id,packages:8});
 d=draftReducer(d,{type:'setInstructions',id:s.id,text:'Keep this'});
 d=draftReducer(d,{type:'updateStopLimit',id:s.id,packagesMax:4});
 expect(d.stops[0].packages).toBe(8);expect(d.stops[0].instructions).toBe('Keep this');
 d=draftReducer(d,{type:'setPackages',id:s.id,packages:4});expect(d.stops[0].packages).toBe(4);
 d=draftReducer(d,{type:'updateStopLimit',id:s.id,packagesMax:12});
 d=draftReducer(d,{type:'setPackages',id:s.id,packages:11});expect(d.stops[0].packages).toBe(11);
});
