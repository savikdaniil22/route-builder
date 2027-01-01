import { ApiError } from '../../../data/api/apiError';
import { createSubmissionCoordinator } from './submissionCoordinator';
import { createDraftStore } from './draftStore';
import { emptyDraft } from '../../../domain/routeRules';
const stop = { id: 'a', name: 'A', address: 'Address', phone: '1', packagesMax: 5 };
test('double tap creates one route after saving submission', async () => {
  const write = jest.fn().mockResolvedValue(undefined);
  const store = createDraftStore({ read: async () => null, write, clear: async () => {} });
  await store.hydrate();
  await store.dispatch({ type: 'select', stop });
  await store.dispatch({ type: 'setInstructions', id: 'a', text: 'Hi' });
  let resolve!: (x: any) => void;
  const create = jest.fn(
    () =>
      new Promise<any>((r) => {
        resolve = r;
      }),
  );
  const c = createSubmissionCoordinator({ store, routesRepository: { create } });
  const first = c.submit();
  const second = c.submit();
  await new Promise((r) => setTimeout(r, 0));
  expect(create).toHaveBeenCalledTimes(1);
  expect(write.mock.calls.at(-1)?.[0].submission.status).toBe('submitting');
  resolve({ id: 'rt', status: 'draft', stops: [] });
  await Promise.all([first, second]);
  expect(store.snapshot().draft.submission).toEqual({ status: 'created', routeId: 'rt' });
});
test('does not send if saving submitting fails', async () => {
  const store = createDraftStore({
    read: async () => ({ ...emptyDraft(), stops: [{ stop, packages: 1, instructions: 'Hi' }] }),
    write: async () => {
      throw Error('disk');
    },
    clear: async () => {},
  });
  await store.hydrate();
  const create = jest.fn();
  const c = createSubmissionCoordinator({ store, routesRepository: { create } });
  await expect(c.submit()).rejects.toThrow();
  expect(create).not.toHaveBeenCalled();
});

test('unknown is never retried without confirmation and uses saved payload', async () => {
  const payload = { stops: [{ stop_id: 'a', packages: 1, instructions: 'Hi' }] };
  const original = {
    ...emptyDraft(),
    stops: [{ stop, packages: 1, instructions: 'Hi' }],
    submission: { status: 'unknown' as const, payload },
  };
  const store = createDraftStore({
    read: async () => original,
    write: async () => {},
    clear: async () => {},
  });
  await store.hydrate();
  const create = jest.fn().mockResolvedValue({ id: 'rt', status: 'draft', stops: payload.stops });
  const c = createSubmissionCoordinator({ store, routesRepository: { create } });
  await c.submit();
  await c.retryUnknown(false);
  expect(create).not.toHaveBeenCalled();
  await c.retryUnknown(true);
  expect(create).toHaveBeenCalledWith(payload);
  expect(store.snapshot().draft.submission.status).toBe('created');
});
test('network failure is unknown and never automatically retried', async () => {
  const store = createDraftStore({
    read: async () => ({ ...emptyDraft(), stops: [{ stop, packages: 1, instructions: 'Hi' }] }),
    write: async () => {},
    clear: async () => {},
  });
  await store.hydrate();
  const create = jest.fn().mockRejectedValue(Error('timeout'));
  const c = createSubmissionCoordinator({ store, routesRepository: { create } });
  await c.submit();
  expect(create).toHaveBeenCalledTimes(1);
  expect(store.snapshot().draft.submission.status).toBe('unknown');
  await c.submit();
  expect(create).toHaveBeenCalledTimes(1);
});
test('created remains locked even when writing success fails', async () => {
  let calls = 0;
  const store = createDraftStore({
    read: async () => ({ ...emptyDraft(), stops: [{ stop, packages: 1, instructions: 'Hi' }] }),
    write: async () => {
      if (++calls === 2) throw Error('disk');
    },
    clear: async () => {},
  });
  await store.hydrate();
  const create = jest.fn().mockResolvedValue({ id: 'rt', status: 'draft', stops: [] });
  const c = createSubmissionCoordinator({ store, routesRepository: { create } });
  await expect(c.submit()).rejects.toThrow('disk');
  expect(store.snapshot().draft.submission.status).toBe('created');
  await c.submit();
  expect(create).toHaveBeenCalledTimes(1);
});

test('failed persistence before confirmed retry preserves unknown state and never posts', async () => {
  const payload = { stops: [{ stop_id: 'a', packages: 1, instructions: 'Hi' }] };
  const store = createDraftStore({
    read: async () => ({
      ...emptyDraft(),
      stops: [{ stop, packages: 1, instructions: 'Hi' }],
      submission: { status: 'unknown', payload },
    }),
    write: async () => {
      throw Error('disk');
    },
    clear: async () => {},
  });
  await store.hydrate();
  const create = jest.fn();
  const c = createSubmissionCoordinator({ store, routesRepository: { create } });
  await expect(c.retryUnknown(true)).rejects.toThrow();
  expect(create).not.toHaveBeenCalled();
  expect(store.snapshot().draft.submission.status).toBe('unknown');
});

test('429 rejects immediate resubmission until retry deadline', async () => {
  let now = 100;
  const store = createDraftStore({
    read: async () => ({ ...emptyDraft(), stops: [{ stop, packages: 1, instructions: 'Hi' }] }),
    write: async () => {},
    clear: async () => {},
  });
  await store.hydrate();
  const create = jest
    .fn()
    .mockRejectedValueOnce(
      new ApiError('busy', { status: 429, retryAfterMs: 2000, outcome: 'rejected' }),
    )
    .mockResolvedValue({ id: 'rt', status: 'draft', stops: [] });
  const c = createSubmissionCoordinator({ store, routesRepository: { create }, now: () => now });
  await c.submit();
  await c.submit();
  expect(create).toHaveBeenCalledTimes(1);
  now = 2100;
  await c.submit();
  expect(create).toHaveBeenCalledTimes(2);
});

test('restored 429 deadline prevents sending until elapsed', async () => {
  let now = 100;
  const store = createDraftStore({
    read: async () => ({
      ...emptyDraft(),
      stops: [{ stop, packages: 1, instructions: 'Hi' }],
      submission: { status: 'error', message: 'busy', retryAt: 2100 },
    }),
    write: async () => {},
    clear: async () => {},
  });
  await store.hydrate();
  const create = jest.fn().mockResolvedValue({ id: 'rt', status: 'draft', stops: [] });
  const c = createSubmissionCoordinator({ store, routesRepository: { create }, now: () => now });
  await c.submit();
  expect(create).not.toHaveBeenCalled();
  now = 2100;
  await c.submit();
  expect(create).toHaveBeenCalledTimes(1);
});

test.each([422, 429])(
  'rejected retry (%i) preserves original unknown and deadline through restart',
  async (status) => {
    let time = 100;
    const payload = { stops: [{ stop_id: 'a', packages: 1, instructions: 'Hi' }] };
    let saved = { ...emptyDraft(), stops: [{ stop, packages: 1, instructions: ' Hi ' }] };
    const create = jest
      .fn()
      .mockRejectedValueOnce(Error('lost reply'))
      .mockRejectedValueOnce(
        new ApiError('rejected', {
          status,
          outcome: 'rejected',
          retryAfterMs: status === 429 ? 2000 : null,
        }),
      )
      .mockResolvedValue({ id: 'rt', status: 'draft', stops: payload.stops });
    async function restart() {
      const store = createDraftStore({
        read: async () => saved,
        write: async (draft) => {
          saved = JSON.parse(JSON.stringify(draft));
        },
        clear: async () => {},
      });
      await store.hydrate();
      return createSubmissionCoordinator({ store, routesRepository: { create }, now: () => time });
    }
    const initial = await restart();
    await initial.submit();
    await initial.retryUnknown(true);
    expect(saved.submission).toEqual({
      status: 'unknown',
      payload,
      ...(status === 429 ? { retryAt: 2100 } : {}),
    });
    const next = await restart();
    if (status === 429) {
      await next.retryUnknown(true);
      expect(create).toHaveBeenCalledTimes(2);
      time = 2100;
    }
    await next.submit();
    expect(create).toHaveBeenCalledTimes(2);
    await next.retryUnknown(true);
    expect(create).toHaveBeenCalledTimes(3);
    expect(create).toHaveBeenLastCalledWith(payload);
  },
);
