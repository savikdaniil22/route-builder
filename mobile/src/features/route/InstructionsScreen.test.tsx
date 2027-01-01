import { ApiError } from '../../data/api/apiError';
import { Alert, ScrollView } from 'react-native';
import { createPhotoCache } from './state/photoCache';
import { CorruptDraftError } from '../../data/storage/draftRepository';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { InstructionsScreen } from './InstructionsScreen';
import { DependenciesContext } from '../../bootstrap/providers';
import { RouteDraftProvider } from './state/RouteDraftProvider';
import { createDraftStore } from './state/draftStore';
import { emptyDraft } from '../../domain/routeRules';
import type { RouteDraft, Stop } from '../../domain/models';
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), replace: jest.fn() } }));
const stop = { id: 'a', name: 'Amber', address: 'Road', phone: '123', packagesMax: 4 };
function setup(draft: RouteDraft) {
  const store = createDraftStore({
    read: async () => draft,
    write: async () => {},
    clear: async () => {},
  });
  const create = jest.fn().mockResolvedValue({ id: 'rt', status: 'draft', stops: [] });
  const deps = {
    draftStore: store,
    apiBaseUrl: 'http://localhost:4000',
    routesRepository: { create },
    stopsRepository: { listAll: jest.fn().mockResolvedValue([stop]), get: jest.fn() },
  };
  return {
    store,
    create,
    ...render(
      <DependenciesContext.Provider value={deps}>
        <RouteDraftProvider store={store}>
          <InstructionsScreen />
        </RouteDraftProvider>
      </DependenciesContext.Provider>,
    ),
  };
}
test('shows empty instruction error then sends entered text', async () => {
  const s = setup({ ...emptyDraft(), stops: [{ stop, packages: 1, instructions: '' }] });
  await waitFor(() => expect(s.getByText('Finish instructions')).toBeTruthy());
  await waitFor(() =>
    expect(s.getByText('Finish instructions').parent?.props.accessibilityState?.disabled).not.toBe(
      true,
    ),
  );
  fireEvent.press(s.getByText('Finish instructions'));
  await waitFor(() => expect(s.getByText('Enter delivery instructions.')).toBeTruthy());
  fireEvent.changeText(s.getByLabelText('Instructions for Amber'), 'Leave at door');
  fireEvent.press(s.getByText('Finish instructions'));
  await waitFor(() => expect(s.create).toHaveBeenCalledTimes(1));
  expect(s.create).toHaveBeenCalledWith({
    stops: [{ stop_id: 'a', packages: 1, instructions: 'Leave at door' }],
  });
});
test('created draft stays locked on restore and shows route ID', async () => {
  const s = setup({
    ...emptyDraft(),
    stops: [{ stop, packages: 1, instructions: 'Hi' }],
    submission: { status: 'created', routeId: 'rt_42' },
  });
  await waitFor(() => expect(s.getByText('Route created')).toBeTruthy());
  expect(s.getByText('rt_42')).toBeTruthy();
  expect(s.queryByText('Finish instructions')).toBeNull();
  expect(s.create).not.toHaveBeenCalled();
});

test('hydration error exposes retry without deleting draft', async () => {
  let attempt = 0;
  const draft = { ...emptyDraft(), stops: [{ stop, packages: 1, instructions: 'keep' }] };
  const store = createDraftStore({
    read: async () => {
      if (attempt++ === 0) throw Error('offline');
      return draft;
    },
    write: async () => {},
    clear: async () => {},
  });
  const deps = {
    draftStore: store,
    apiBaseUrl: 'http://localhost:4000',
    routesRepository: { create: jest.fn() },
    stopsRepository: { listAll: jest.fn().mockResolvedValue([stop]), get: jest.fn() },
  };
  const s = render(
    <DependenciesContext.Provider value={deps}>
      <RouteDraftProvider store={store}>
        <InstructionsScreen />
      </RouteDraftProvider>
    </DependenciesContext.Provider>,
  );
  await waitFor(() => expect(s.getByText('Unable to restore draft')).toBeTruthy());
  expect(s.queryByText('Reset damaged draft')).toBeNull();
  fireEvent.press(s.getByText('Retry'));
  await waitFor(() => expect(s.getByLabelText('Instructions for Amber').props.value).toBe('keep'));
});

test('corrupt recovery requires explicit confirmation', async () => {
  let corrupted = true;
  const write = jest.fn(async () => {
    corrupted = false;
  });
  const store = createDraftStore({
    read: async () => {
      if (corrupted) throw new CorruptDraftError('corrupt');
      return null;
    },
    write,
    clear: async () => {},
  });
  const deps = {
    draftStore: store,
    apiBaseUrl: 'http://localhost:4000',
    routesRepository: { create: jest.fn() },
    stopsRepository: { listAll: jest.fn().mockResolvedValue([stop]), get: jest.fn() },
  };
  const spy = jest.spyOn(Alert, 'alert');
  const s = render(
    <DependenciesContext.Provider value={deps}>
      <RouteDraftProvider store={store}>
        <InstructionsScreen />
      </RouteDraftProvider>
    </DependenciesContext.Provider>,
  );
  await waitFor(() => expect(s.getByText('Reset damaged draft')).toBeTruthy());
  fireEvent.press(s.getByText('Reset damaged draft'));
  expect(write).not.toHaveBeenCalled();
  const buttons = spy.mock.calls[0][2];
  await act(async () => {
    buttons?.find((x) => x.text === 'Continue')?.onPress?.();
  });
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  spy.mockRestore();
});

test('unmount aborts outstanding directory request and ignores its late resolution', async () => {
  let resolve!: (stops: (typeof stop)[]) => void;
  let signal: AbortSignal | undefined;
  const listAll = jest.fn((_q: string, s?: AbortSignal) => {
    signal = s;
    return new Promise<(typeof stop)[]>((r) => {
      resolve = r;
    });
  });
  const store = createDraftStore({
    read: async () => ({ ...emptyDraft(), stops: [{ stop, packages: 1, instructions: 'keep' }] }),
    write: async () => {},
    clear: async () => {},
  });
  const deps = {
    draftStore: store,
    apiBaseUrl: 'http://localhost:4000',
    routesRepository: { create: jest.fn() },
    stopsRepository: { listAll, get: jest.fn() },
  };
  const s = render(
    <DependenciesContext.Provider value={deps}>
      <RouteDraftProvider store={store}>
        <InstructionsScreen />
      </RouteDraftProvider>
    </DependenciesContext.Provider>,
  );
  await waitFor(() => expect(listAll).toHaveBeenCalled());
  s.unmount();
  expect(signal?.aborted).toBe(true);
  await act(async () => {
    resolve([stop]);
  });
  expect(store.snapshot().draft.stops[0].instructions).toBe('keep');
});

test('directory retry respects server cooldown', async () => {
  jest.useFakeTimers();
  const listAll = jest
    .fn()
    .mockRejectedValueOnce(new ApiError('busy', { status: 429, retryAfterMs: 2000 }))
    .mockResolvedValue([stop]);
  const store = createDraftStore({
    read: async () => ({ ...emptyDraft(), stops: [{ stop, packages: 1, instructions: 'keep' }] }),
    write: async () => {},
    clear: async () => {},
  });
  const deps = {
    draftStore: store,
    apiBaseUrl: 'http://localhost:4000',
    routesRepository: { create: jest.fn() },
    stopsRepository: { listAll, get: jest.fn() },
  };
  const s = render(
    <DependenciesContext.Provider value={deps}>
      <RouteDraftProvider store={store}>
        <InstructionsScreen />
      </RouteDraftProvider>
    </DependenciesContext.Provider>,
  );
  await act(async () => {
    await jest.advanceTimersByTimeAsync(0);
  });
  expect(s.getByText('Unable to check stops. Retry')).toBeTruthy();
  fireEvent.press(s.getByText('Unable to check stops. Retry'));
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1999);
  });
  expect(listAll).toHaveBeenCalledTimes(1);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1);
  });
  expect(listAll).toHaveBeenCalledTimes(2);
  s.unmount();
  jest.useRealTimers();
});

test('route can be submitted while photo is still loading', async () => {
  const photoCache = createPhotoCache({ list: () => new Promise(() => {}) }, { maxConcurrent: 2 });
  const draft = { ...emptyDraft(), stops: [{ stop, packages: 1, instructions: 'Leave at door' }] };
  const store = createDraftStore({
    read: async () => draft,
    write: async () => {},
    clear: async () => {},
  });
  const create = jest.fn().mockResolvedValue({ id: 'rt', status: 'draft', stops: [] });
  const deps = {
    draftStore: store,
    photoCache,
    apiBaseUrl: 'http://localhost:4000',
    routesRepository: { create },
    stopsRepository: { listAll: jest.fn().mockResolvedValue([stop]), get: jest.fn() },
  };
  const screen = render(
    <DependenciesContext.Provider value={deps}>
      <RouteDraftProvider store={store}>
        <InstructionsScreen />
      </RouteDraftProvider>
    </DependenciesContext.Provider>,
  );
  await waitFor(() => expect(screen.getByText('Loading photos…')).toBeTruthy());
  await waitFor(() =>
    expect(
      screen.getByText('Finish instructions').parent?.props.accessibilityState?.disabled,
    ).not.toBe(true),
  );
  fireEvent.press(screen.getByText('Finish instructions'));
  await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  screen.unmount();
});

test('editing card retains focus through scroll', async () => {
  const second = { ...stop, id: 'b', name: 'Blue' };
  const draft = {
    ...emptyDraft(),
    mode: 'multi' as const,
    stops: [
      { stop, packages: 1, instructions: 'A' },
      { stop: second, packages: 1, instructions: 'B' },
    ],
  };
  const store = createDraftStore({
    read: async () => draft,
    write: async () => {},
    clear: async () => {},
  });
  const deps = {
    draftStore: store,
    photoCache: createPhotoCache({ list: async () => [] }, { maxConcurrent: 2 }),
    apiBaseUrl: 'http://localhost:4000',
    routesRepository: { create: jest.fn() },
    stopsRepository: { listAll: jest.fn().mockResolvedValue([stop, second]), get: jest.fn() },
  };
  const screen = render(
    <DependenciesContext.Provider value={deps}>
      <RouteDraftProvider store={store}>
        <InstructionsScreen />
      </RouteDraftProvider>
    </DependenciesContext.Provider>,
  );
  await waitFor(() => expect(screen.getByLabelText('Instructions for Blue')).toBeTruthy());
  fireEvent(screen.getByLabelText('Instructions for Blue'), 'focus');
  const scroll = screen.UNSAFE_getByType(ScrollView);
  fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
  const blue = screen.getByLabelText('Instructions for Blue');
  let node = blue.parent;
  while (node && !node.props.style?.transform) node = node.parent;
  expect(node?.props.style.opacity).toBe(1);
  screen.unmount();
});

test('removing a stop aborts its pending photo without restoring that stop', async () => {
  const second = { ...stop, id: 'b', name: 'Blue' };
  let resolvePhoto!: (items: never[]) => void;
  const signals = new Map<string, AbortSignal | undefined>();
  const photoCache = createPhotoCache(
    {
      list: (id, signal) => {
        signals.set(id, signal);
        return id === 'a'
          ? new Promise<never[]>((resolve) => {
              resolvePhoto = resolve;
            })
          : Promise.resolve([]);
      },
    },
    { maxConcurrent: 2 },
  );
  const draft = {
    ...emptyDraft(),
    mode: 'multi' as const,
    stops: [
      { stop, packages: 1, instructions: 'keep A' },
      { stop: second, packages: 1, instructions: 'keep B' },
    ],
  };
  const store = createDraftStore({
    read: async () => draft,
    write: async () => {},
    clear: async () => {},
  });
  const deps = {
    draftStore: store,
    photoCache,
    apiBaseUrl: 'http://localhost:4000',
    routesRepository: { create: jest.fn() },
    stopsRepository: { listAll: jest.fn().mockResolvedValue([stop, second]), get: jest.fn() },
  };
  const spy = jest.spyOn(Alert, 'alert');
  const screen = render(
    <DependenciesContext.Provider value={deps}>
      <RouteDraftProvider store={store}>
        <InstructionsScreen />
      </RouteDraftProvider>
    </DependenciesContext.Provider>,
  );
  await waitFor(() => expect(signals.has('a')).toBe(true));
  fireEvent(screen.getByLabelText('Actions for Amber'), 'accessibilityAction', { nativeEvent: { actionName: 'remove' } });
  await act(async () => {
    spy.mock.calls[0][2]?.find((x) => x.text === 'Continue')?.onPress?.();
  });
  await waitFor(() => expect(signals.get('a')?.aborted).toBe(true));
  await act(async () => {
    resolvePhoto([]);
  });
  expect(store.snapshot().draft.stops.map((x) => x.stop.id)).toEqual(['b']);
  expect(store.snapshot().draft.stops[0].instructions).toBe('keep B');
  screen.unmount();
  spy.mockRestore();
});

const blue = { ...stop, id: 'b', name: 'Blue' };
const entry = { stop, packages: 1, instructions: 'Door' };
const pair: RouteDraft = {
  ...emptyDraft(),
  mode: 'multi',
  stops: [entry, { ...entry, stop: blue, instructions: '' }],
};
function renderDraft(draft: RouteDraft, listAll: () => Promise<Stop[]> = async () => [stop, blue]) {
  let saved = draft;
  const repository = {
    read: async () => saved,
    write: async (value: RouteDraft) => {
      saved = JSON.parse(JSON.stringify(value));
    },
    clear: async () => {},
  };
  const store = createDraftStore(repository);
  const photos = jest.fn(() => new Promise<never[]>(() => {}));
  const photoCache = createPhotoCache({ list: photos }, { maxConcurrent: 2 });
  const create = jest.fn().mockResolvedValue({ id: 'rt', status: 'draft', stops: [] });
  const deps = {
    draftStore: store,
    photoCache,
    apiBaseUrl: 'http://localhost:4000',
    routesRepository: { create },
    stopsRepository: { listAll, get: jest.fn() },
  };
  const screen = render(
    <DependenciesContext.Provider value={deps}>
      <RouteDraftProvider store={store}>
        <InstructionsScreen />
      </RouteDraftProvider>
    </DependenciesContext.Provider>,
  );
  return { store, photos, photoCache, create, repository, ...screen };
}
test.each([false, true])(
  'saved maximum survives rehydration with explicit null in refresh = %s',
  async (refreshed) => {
    const s = renderDraft({ ...emptyDraft(), stops: [entry] }, async () =>
      refreshed ? [{ ...stop, packagesMax: null }] : new Promise(() => {}),
    );
    await waitFor(() => expect(s.getByLabelText('Edit packages for Amber')).toBeTruthy());
    if (refreshed) await waitFor(() => expect(s.queryByText('Checking stops…')).toBeNull());
    fireEvent.press(s.getByLabelText('Edit packages for Amber'));
    fireEvent.press(s.getByLabelText('Increase packages'));
    await act(async () => fireEvent.press(s.getByText('Save')));
    const restored = createDraftStore(s.repository);
    await restored.hydrate();
    expect(restored.snapshot().draft.stops[0]).toMatchObject({
      packages: 2,
      stop: { packagesMax: refreshed ? null : 4 },
    });
  },
);

function card(s: ReturnType<typeof renderDraft>, name: string) {
  let node = s.getByLabelText('Instructions for ' + name);
  while (node.parent && !node.props.style?.transform) node = node.parent;
  return node;
}
test('short scroll range can activate last card at the bottom', async () => {
  const s = renderDraft(pair);
  await waitFor(() => expect(s.getByLabelText('Instructions for Blue')).toBeTruthy());
  fireEvent(card(s, 'Amber'), 'layout', { nativeEvent: { layout: { y: 14, height: 340 } } });
  fireEvent(card(s, 'Blue'), 'layout', { nativeEvent: { layout: { y: 354, height: 340 } } });
  fireEvent.scroll(s.UNSAFE_getByType(ScrollView), {
    nativeEvent: {
      contentOffset: { x: 0, y: 68 },
      contentSize: { height: 718 },
      layoutMeasurement: { height: 650 },
    },
  });
  expect(card(s, 'Blue').props.style.opacity).toBe(1);
});
test('Finish activates invalid card even while editing another card', async () => {
  const s = renderDraft(pair);
  await waitFor(() => expect(s.getByText('Finish instructions')).toBeTruthy());
  await waitFor(() => expect(s.queryByText('Checking stops…')).toBeNull());
  fireEvent(s.getByLabelText('Instructions for Amber'), 'focus');
  fireEvent.press(s.getByText('Finish instructions'));
  expect(s.getByText('Enter delivery instructions.')).toBeTruthy();
  expect(card(s, 'Blue').props.style.opacity).toBe(1);
});
test('restoring created result never requests photos', async () => {
  const s = renderDraft({
    ...emptyDraft(),
    stops: [entry],
    submission: { status: 'created', routeId: 'rt' },
  });
  await waitFor(() => expect(s.getByText('Route created')).toBeTruthy());
  expect(s.photos).not.toHaveBeenCalled();
});
test('finishing releases pending photo requests while result remains open', async () => {
  const s = renderDraft({ ...emptyDraft(), stops: [entry] });
  await waitFor(() => expect(s.photos).toHaveBeenCalled());
  await act(async () => s.store.setSubmission({ status: 'created', routeId: 'rt' }));
  expect(s.photoCache.peek('a')).toBeUndefined();
});

test('restored unknown countdown blocks retry until confirmation after deadline', async () => {
  jest.useFakeTimers();
  const alert = jest.spyOn(Alert, 'alert');
  try {
    const payload = { stops: [{ stop_id: 'a', packages: 1, instructions: 'Door' }] };
    const s = renderDraft({
      ...emptyDraft(),
      stops: [entry],
      submission: { status: 'unknown', payload, retryAt: Date.now() + 2000 },
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1999);
    });
    expect(s.getByText(/Please wait/)).toBeTruthy();
    fireEvent.press(s.getByText('Retry anyway'));
    expect(alert).not.toHaveBeenCalled();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1);
    });
    fireEvent.press(s.getByText('Retry anyway'));
    expect(alert.mock.calls[0][1]).toMatch(/duplicate/);
    await act(async () => alert.mock.calls[0][2]?.find((x) => x.text === 'Continue')?.onPress?.());
    expect(s.create).toHaveBeenCalledWith(payload);
  } finally {
    alert.mockRestore();
    jest.useRealTimers();
  }
});

test('confirmed editing of an unknown draft preserves the retry deadline after restart', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  try {
    const payload = { stops: [{ stop_id: 'a', packages: 1, instructions: 'Door' }] };
    const retryAt = Date.now() + 10000;
    const s = renderDraft({
      ...emptyDraft(),
      stops: [entry],
      submission: { status: 'unknown', payload, retryAt },
    });
    await waitFor(() => expect(s.getByText('Edit draft')).toBeTruthy());
    fireEvent.press(s.getByText('Edit draft'));
    await act(async () => alert.mock.calls[0][2]?.find((x) => x.text === 'Continue')?.onPress?.());
    const restored = createDraftStore(s.repository);
    await restored.hydrate();
    expect(restored.snapshot().draft.submission).toEqual({ status: 'editing', retryAt });
    expect(s.getByText('Please wait before retrying')).toBeTruthy();
  } finally {
    alert.mockRestore();
  }
});

test('validation owns focus through automatic scroll until the next drag', async () => {
  const s = renderDraft({
    ...pair,
    stops: [
      { ...entry, instructions: '' },
      { ...entry, stop: blue },
    ],
  });
  await waitFor(() => expect(s.getByText('Finish instructions')).toBeTruthy());
  await waitFor(() => expect(s.queryByText('Checking stops…')).toBeNull());
  const scroll = s.UNSAFE_getByType(ScrollView);
  fireEvent(card(s, 'Amber'), 'layout', { nativeEvent: { layout: { y: 14, height: 340 } } });
  fireEvent(card(s, 'Blue'), 'layout', { nativeEvent: { layout: { y: 354, height: 340 } } });
  fireEvent.press(s.getByText('Finish instructions'));
  const event = {
    nativeEvent: {
      contentOffset: { x: 0, y: 14 },
      contentSize: { height: 718 },
      layoutMeasurement: { height: 704 },
    },
  };
  fireEvent.scroll(scroll, event);
  expect(card(s, 'Amber').props.style.opacity).toBe(1);
  fireEvent(scroll, 'scrollBeginDrag', event);
  fireEvent.scroll(scroll, event);
  expect(card(s, 'Blue').props.style.opacity).toBe(1);
});

test('finish button stays above the bottom safe area', async () => {
  const s = setup({ ...emptyDraft(), stops: [{ stop, packages: 1, instructions: 'Hi' }] });
  await waitFor(() => expect(s.getByText('Finish instructions')).toBeTruthy());
  expect(s.getByText('Finish instructions').parent?.parent?.props.style).toEqual(
    expect.objectContaining({ marginBottom: 34 }),
  );
  s.unmount();
});

test('route position indicator limits long routes and highlights the active stop', async () => {
  const stops = Array.from({ length: 20 }, (_, i) => ({ stop: { ...stop, id: `stop-${i}`, name: `Stop ${i}` }, packages: 1, instructions: '' }));
  const screen = setup({ ...emptyDraft(), mode: 'multi', stops });
  await waitFor(() => expect(screen.getByTestId('route-position')).toBeTruthy());
  expect(screen.getByTestId('route-position').children).toHaveLength(9);
  expect(screen.getByTestId('position-stop-0').props.style.height).toBe(16);
  expect(screen.getByTestId('position-stop-1').props.style.height).toBe(5);
});

test('route position indicator follows the active card instead of the viewport', async () => {
  const screen = renderDraft(pair);
  await waitFor(() => expect(screen.getByTestId('route-position')).toBeTruthy());
  expect(card(screen, 'Amber').findAllByProps({ testID: 'route-position' }).length).toBeGreaterThan(0);
  fireEvent(screen.getByLabelText('Instructions for Blue'), 'focus');
  expect(card(screen, 'Blue').findAllByProps({ testID: 'route-position' }).length).toBeGreaterThan(0);
});
