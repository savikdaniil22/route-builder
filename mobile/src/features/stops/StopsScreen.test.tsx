import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert, SectionList } from 'react-native';
import { StopsScreen } from './StopsScreen';
import { DependenciesContext } from '../../bootstrap/providers';
import { RouteDraftProvider } from '../route/state/RouteDraftProvider';
import { createDraftStore } from '../route/state/draftStore';
import { router } from 'expo-router';
import { CorruptDraftError } from '../../data/storage/draftRepository';
import { emptyDraft } from '../../domain/routeRules';
import type { RouteDraft, Stop } from '../../domain/models';
import { ApiError } from '../../data/api/apiError';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
const amber: Stop = { id: 'a', name: 'Amber', address: '1 Road', phone: '123', packagesMax: 3 };
const zen: Stop = { id: 'z', name: 'Zen', address: '2 Road', phone: '456', packagesMax: null };
function setup(listAll: jest.Mock, read: () => Promise<RouteDraft | null> = async () => null) {
  const store = createDraftStore({ read, write: async () => {}, clear: async () => {} });
  const deps = {
    routesRepository: { create: jest.fn() },
    draftStore: store,
    apiBaseUrl: 'http://localhost:4000',
    stopsRepository: { listAll, get: jest.fn() },
  };
  const screen = render(
    <DependenciesContext.Provider value={deps}>
      <RouteDraftProvider store={store}>
        <StopsScreen />
      </RouteDraftProvider>
    </DependenciesContext.Provider>,
  );
  return { store, ...screen };
}
const advance = async (ms: number) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
test('loads browse, preserves selection across search and ignores stale results', async () => {
  const listAll = jest.fn().mockResolvedValueOnce([amber, zen]).mockResolvedValueOnce([zen]);
  const s = setup(listAll);
  await advance(350);
  await waitFor(() => expect(s.getByLabelText('Amber')).toBeTruthy());
  fireEvent.press(s.getByLabelText('Amber'));
  expect(s.getByText('Continue (1 stops)')).toBeTruthy();
  fireEvent.changeText(s.getByPlaceholderText('Search by name, street, or phone'), 'Zen');
  expect(s.queryByLabelText('Amber')).toBeNull();
  await advance(350);
  expect(listAll).toHaveBeenLastCalledWith('Zen', expect.anything());
  expect(s.getByLabelText('Zen')).toBeTruthy();
  expect(s.getByText('Continue (1 stops)')).toBeTruthy();
  s.unmount();
});
test('shows no results and retries error without bypassing cooldown', async () => {
  const listAll = jest
    .fn()
    .mockRejectedValueOnce(new ApiError('busy', { status: 429, retryAfterMs: 2000 }))
    .mockResolvedValue([]);
  const s = setup(listAll);
  await advance(350);
  fireEvent.press(s.getByText('Unable to load stops. Retry'));
  await advance(1999);
  expect(listAll).toHaveBeenCalledTimes(1);
  await advance(1);
  expect(s.getByText('No stop found')).toBeTruthy();
  s.unmount();
});
test('cancel switching to one mode keeps both selections', async () => {
  const listAll = jest.fn().mockResolvedValue([amber, zen]);
  const s = setup(listAll);
  await advance(350);
  fireEvent.press(s.getByText('Multi-stop route'));
  fireEvent.press(s.getByLabelText('Amber'));
  fireEvent.press(s.getByLabelText('Zen'));
  const alert = jest.spyOn(Alert, 'alert');
  fireEvent.press(s.getByText('One stop'));
  expect(alert).toHaveBeenCalled();
  expect(s.getByText('Continue (2 stops)')).toBeTruthy();
  s.unmount();
});

test('index scroll retries are bounded and pending retry is cleaned on unmount', async () => {
  const listAll = jest.fn().mockResolvedValue([amber, zen]);
  const s = setup(listAll);
  await advance(350);
  fireEvent.press(s.getByLabelText('Go to Z'));
  const list = s.UNSAFE_getByType(SectionList);
  const fail = list.props.onScrollToIndexFailed;
  await act(async () => {
    fail({ index: 2, highestMeasuredFrameIndex: 0, averageItemLength: 40 });
    fail({ index: 2, highestMeasuredFrameIndex: 0, averageItemLength: 40 });
    fail({ index: 2, highestMeasuredFrameIndex: 0, averageItemLength: 40 });
  });
  s.unmount();
  await advance(500);
  expect(jest.getTimerCount()).toBe(0);
});

test('typing after an unmeasured section jump cancels its retry', async () => {
  const s = setup(jest.fn().mockResolvedValue([amber, zen]));
  await advance(350);
  const list = s.UNSAFE_getByType(SectionList);
  const jump = jest.spyOn(list.instance, 'scrollToLocation');
  fireEvent.press(s.getByLabelText('Go to Z'));
  act(() =>
    list.props.onScrollToIndexFailed({
      index: 2,
      highestMeasuredFrameIndex: 0,
      averageItemLength: 40,
    }),
  );
  fireEvent.changeText(s.getByPlaceholderText('Search by name, street, or phone'), 'Amber');
  await advance(201);
  expect(jump).toHaveBeenCalledTimes(1);
});

const lockedDraft = {
  ...emptyDraft(),
  stops: [{ stop: amber, packages: 1, instructions: 'Door' }],
};
const payload = { stops: [{ stop_id: 'a', packages: 1, instructions: 'Door' }] };
test.each(['created', 'unknown', 'submitting'] as const)(
  'entry shows %s status and hides editing',
  async (status) => {
    const s = setup(jest.fn().mockResolvedValue([amber]), async () => ({
      ...lockedDraft,
      submission: status === 'created' ? { status, routeId: 'rt_123' } : { status, payload },
    }));
    await advance(350);
    // Restored submitting transitions to unknown. Simulate Back during a live POST too.
    if (status === 'submitting') await act(async () => s.store.setSubmission({ status, payload }));
    expect(s.queryByLabelText('Amber')).toBeNull();
    expect(s.queryByText('One stop')).toBeNull();
    expect(
      s.getByText(
        status === 'created'
          ? 'rt_123'
          : status === 'unknown'
            ? /may have been created/
            : /Sending route/,
      ),
    ).toBeTruthy();
    fireEvent.press(s.getByText('View route status'));
    expect(router.push).toHaveBeenCalledWith('/instructions');
  },
);

test('entry offers reset only after a corrupt read', async () => {
  const read = jest
    .fn()
    .mockRejectedValueOnce(Error('offline'))
    .mockRejectedValueOnce(new CorruptDraftError('bad'));
  const s = setup(jest.fn().mockResolvedValue([]), read);
  await advance(350);
  expect(s.queryByText('Reset damaged draft')).toBeNull();
  fireEvent.press(s.getByText('Retry'));
  await advance(0);
  expect(s.getByText('Reset damaged draft')).toBeTruthy();
});

test('after rejection, the picker resumes its current search', async () => {
  const listAll = jest.fn(async (q: string) => (q === 'Zen' ? [zen] : [amber, zen]));
  const s = setup(listAll, async () => lockedDraft);
  await advance(350);
  fireEvent.changeText(s.getByPlaceholderText('Search by name, street, or phone'), 'Zen');
  await advance(350);
  await act(async () => s.store.setSubmission({ status: 'submitting', payload }));
  await act(async () => s.store.setSubmission({ status: 'error', message: 'Rejected' }));
  await advance(350);
  expect(s.getByLabelText('Zen')).toBeTruthy();
});

test('continue bar reserves the device bottom safe area', async () => {
  const s = setup(jest.fn().mockResolvedValue([amber]));
  await advance(350);
  expect(s.getByTestId('selected-stops-bar').props.style).toEqual(expect.objectContaining({ paddingBottom: 34 }));
  s.unmount();
});
