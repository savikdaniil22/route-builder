import { createDraftRepository } from './draftRepository';
import { emptyDraft } from '../../domain/routeRules';
test('corrupt data is rejected without overwriting it', async () => {
  let value = '{bad';
  const storage = {
    getItem: async () => value,
    setItem: async (_: string, v: string) => {
      value = v;
    },
    removeItem: async () => {
      value = '';
    },
  };
  await expect(createDraftRepository(storage).read()).rejects.toThrow();
  expect(value).toBe('{bad');
});
test('restores a valid saved draft', async () => {
  let value = '';
  const storage = {
    getItem: async () => value || null,
    setItem: async (_: string, v: string) => {
      value = v;
    },
    removeItem: async () => {
      value = '';
    },
  };
  const repo = createDraftRepository(storage);
  await repo.write(emptyDraft());
  expect(await repo.read()).toEqual(emptyDraft());
});

const stops = ['a', 'b'].map((id) => ({
  stop: { id, name: id, address: 'Road', phone: '123', packagesMax: 4 },
  packages: 1,
  instructions: ' Door ',
}));
const a = { stop_id: 'a', packages: 1, instructions: 'Door' };
const b = { ...a, stop_id: 'b' };
function readSaved(submission: unknown) {
  const raw = JSON.stringify({ ...emptyDraft(), mode: 'multi', stops, submission });
  return createDraftRepository({
    getItem: async () => raw,
    setItem: async () => {},
    removeItem: async () => {},
  }).read();
}
test.each([
  ['submitting', [b, a]],
  ['unknown', [a]],
  ['unknown', [a, { ...b, stop_id: 'c' }]],
  ['unknown', [a, { ...b, packages: 2 }]],
  ['submitting', [a, { ...b, instructions: 'Different' }]],
])('rejects %s payload inconsistent with displayed draft %j', async (status, items) => {
  await expect(readSaved({ status, payload: { stops: items } })).rejects.toThrow(
    'Invalid saved draft',
  );
});
test('rejects a malformed unknown cooldown', async () => {
  await expect(
    readSaved({ status: 'unknown', payload: { stops: [a, b] }, retryAt: 'later' }),
  ).rejects.toThrow('Invalid saved draft');
});
test('accepts original schema and trimmed payload with optional deadline', async () => {
  for (const retryAt of [undefined, 2100]) {
    const submission = { status: 'unknown', payload: { stops: [a, b] }, retryAt };
    expect((await readSaved(submission))?.submission).toEqual(submission);
  }
});
