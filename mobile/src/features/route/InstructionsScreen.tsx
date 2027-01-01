import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { ApiError } from '../../data/api/apiError';
import { DependenciesContext } from '../../bootstrap/providers';
import { dependencies } from '../../bootstrap/dependencies';
import type { Stop } from '../../domain/models';
import { validateDraft } from '../../domain/routeRules';
import { colors } from '../../shared/theme/tokens';
import { DraftRecovery } from './components/DraftRecovery';
import { AnchoredPackageEditor } from './components/AnchoredPackageEditor';
import { InstructionCard } from './components/InstructionCard';
import { SubmissionResult } from './components/SubmissionResult';
import { useDraftState, useDraftStore } from './state/RouteDraftProvider';
import { createSubmissionCoordinator } from './state/submissionCoordinator';
import { reconcileDraft } from './state/reconcileDraft';
export function InstructionsScreen() {
  const insets = useSafeAreaInsets();
  const {
    routesRepository,
    stopsRepository,
    photoCache: configuredPhotos,
  } = useContext(DependenciesContext);
  const photoCache = configuredPhotos ?? dependencies.photoCache;
  const store = useDraftStore();
  const state = useDraftState();
  const { draft } = state;
  const coordinator = useMemo(
    () => createSubmissionCoordinator({ store, routesRepository }),
    [store, routesRepository],
  );
  const [directory, setDirectory] = useState<Stop[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [validation, setValidation] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const [editing, setEditing] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const viewport = useRef<View>(null);
  const scrollOffset = useRef(0);
  const active = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const retryAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const validationTarget = useRef<string | null>(null);
  const positions = useRef(new Map<string, { y: number; height: number }>());
  const load = useCallback(() => {
    const id = ++generation.current;
    active.current?.abort();
    if (timer.current) clearTimeout(timer.current);
    setLoading(true);
    setLoadError(false);
    timer.current = setTimeout(
      () => {
        const controller = new AbortController();
        active.current = controller;
        void stopsRepository
          .listAll('', controller.signal)
          .then((result) => {
            if (id === generation.current) setDirectory(result);
          })
          .catch((error) => {
            if (id !== generation.current) return;
            if (
              error instanceof ApiError &&
              (error.status === 429 || error.status === 503) &&
              error.retryAfterMs
            )
              retryAt.current = Date.now() + error.retryAfterMs;
            setDirectory(null);
            setLoadError(true);
          })
          .finally(() => {
            if (id === generation.current) setLoading(false);
          });
      },
      Math.max(0, retryAt.current - Date.now()),
    );
  }, [stopsRepository]);
  useEffect(() => {
    load();
    const seq = generation;
    const request = active;
    const pending = timer;
    return () => {
      seq.current++;
      request.current?.abort();
      if (pending.current) clearTimeout(pending.current);
    };
  }, [load]);
  const deadline = coordinator.retryDeadline();
  useEffect(() => {
    if (deadline <= Date.now()) {
      setClock(Date.now());
      return;
    }
    const t = setTimeout(() => setClock(Date.now()), deadline - Date.now());
    return () => clearTimeout(t);
  }, [deadline]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const focusId = draft.stops.some((x) => x.stop.id === editingId)
    ? editingId
    : draft.stops.some((x) => x.stop.id === activeId)
      ? activeId
      : (draft.stops[0]?.stop.id ?? null);
  const created = draft.submission.status === 'created';
  useEffect(() => {
    if (created) {
      photoCache.retain([]);
      return;
    }
    const index = draft.stops.findIndex((x) => x.stop.id === focusId);
    const ids = draft.stops.slice(Math.max(index, 0), Math.max(index, 0) + 2).map((x) => x.stop.id);
    photoCache.retain(ids);
    for (const id of ids) void photoCache.load(id).catch(() => undefined);
  }, [created, draft.stops, focusId, photoCache]);
  useEffect(() => () => photoCache.retain([]), [photoCache]);
  const selected = draft.stops.find((x) => x.stop.id === editing);
  const editorStop =
    selected && (directory?.find((x) => x.id === selected.stop.id) ?? selected.stop);
  const issues = {
    ...validateDraft(draft),
    ...(directory ? reconcileDraft(draft, directory) : {}),
  };
  const dispatch = (action: Parameters<typeof store.dispatch>[0]) =>
    void store.dispatch(action).catch(() => undefined);
  const confirm = (message: string, action: () => void) =>
    Alert.alert('Confirm', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', onPress: action },
    ]);
  const finish = () => {
    setValidation(true);
    const id = draft.stops.find((x) => issues[x.stop.id])?.stop.id;
    if (id) {
      validationTarget.current = id;
      Keyboard.dismiss();
      setEditingId(null);
      setActiveId(id);
      scroll.current?.scrollTo({ y: positions.current.get(id)?.y ?? 0, animated: true });
      return;
    }
    if (directory) void coordinator.submit().catch(() => undefined);
  };
  const remove = (id: string) =>
    confirm('Remove this stop and its instruction?', () => {
      dispatch({ type: 'remove', id });
      if (draft.stops.length === 1) router.back();
    });
  const locked = ['submitting', 'unknown', 'created'].includes(draft.submission.status);
  const back = <Pressable accessibilityRole="button" accessibilityLabel="Back to stops" onPress={() => router.back()} style={{ alignSelf: 'flex-start', minWidth: 44, minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 }}><Text style={{ color: colors.accent, fontSize: 16 }}>‹  Stops</Text></Pressable>;
  if (state.hydration !== 'ready') return <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: '#CBD7DD' }}>{back}<DraftRecovery /></View>;
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, paddingTop: insets.top, backgroundColor: '#CBD7DD' }}
      onTouchStart={() => { if (editing) setEditing(null); }}
    >
      {back}
      <View ref={viewport} collapsable={false} style={{ flex: 1 }}><ScrollView
        ref={scroll}
        scrollEventThrottle={100}
        onScrollBeginDrag={() => {
          setEditing(null);
          validationTarget.current = null;
        }}
        onScroll={({ nativeEvent }) => {
          scrollOffset.current = nativeEvent.contentOffset.y;
          // Do not dim the invalid card in response to our own animated scroll.
          if (
            validationTarget.current &&
            draft.stops.some((x) => x.stop.id === validationTarget.current)
          )
            return;
          const y = nativeEvent.contentOffset.y;
          const height = nativeEvent.layoutMeasurement?.height ?? 0;
          if (y > 0 && height && y + height >= nativeEvent.contentSize.height - 1) {
            setActiveId(draft.stops.at(-1)?.stop.id ?? null);
            return;
          }
          if (y <= 0) {
            setActiveId(draft.stops[0]?.stop.id ?? null);
            return;
          }
          const center = y + height / 2;
          let nearest: string | null = null;
          let distance = Infinity;
          for (const { stop } of draft.stops) {
            const card = positions.current.get(stop.id);
            if (!card) continue;
            const delta = Math.abs(card.y + card.height / 2 - center);
            if (delta < distance) {
              nearest = stop.id;
              distance = delta;
            }
          }
          if (nearest) setActiveId(nearest);
        }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 14, paddingBottom: editing ? 240 : 24 }}
      >
        {state.persistenceError && (
          <Pressable onPress={() => void store.retrySave().catch(() => undefined)}>
            <Text accessibilityRole="alert">Unable to save draft. Tap to retry.</Text>
          </Pressable>
        )}
        <SubmissionResult
          waiting={clock < deadline}
          submission={draft.submission}
          onNew={() =>
            void coordinator
              .startNewRoute()
              .then(() => router.replace('/'))
              .catch(() => undefined)
          }
          onRetry={() =>
            confirm(
              'The route may already exist. Retry and risk a duplicate?',
              () => void coordinator.retryUnknown(true).catch(() => undefined),
            )
          }
          onEdit={() =>
            confirm(
              'The route may already exist. Editing and sending again may create a duplicate.',
              () =>
                void store
                  .setSubmission({
                    status: 'editing',
                    ...(deadline > Date.now() ? { retryAt: deadline } : {}),
                  })
                  .catch(() => undefined),
            )
          }
        />
        {draft.submission.status !== 'created' &&
          draft.stops.map((item) => (
            <View
              key={item.stop.id}
              style={{
                opacity: item.stop.id === focusId ? 1 : 0.55,
                transform: [{ scale: item.stop.id === focusId ? 1 : 0.94 }],
              }}
              onLayout={(e) => {
                positions.current.set(item.stop.id, e.nativeEvent.layout);
              }}
            >
              {draft.stops.length > 1 && item.stop.id === focusId && (
                <View pointerEvents="none" testID="route-position" style={{ position: 'absolute', left: -11, top: 0, bottom: 0, justifyContent: 'center', gap: 5 }}>
                  {draft.stops.slice(Math.max(0, Math.min(draft.stops.length - 9, draft.stops.findIndex(({ stop }) => stop.id === focusId) - 4)), Math.max(0, Math.min(draft.stops.length - 9, draft.stops.findIndex(({ stop }) => stop.id === focusId) - 4)) + 9).map(({ stop }) => (
                    <View key={stop.id} testID={`position-${stop.id}`} style={{ width: 5, height: stop.id === focusId ? 16 : 5, borderRadius: 3, backgroundColor: stop.id === focusId ? '#0D6E76' : '#BFCCD2' }} />
                  ))}
                </View>
              )}
              <InstructionCard
                onFocus={() => {
                  validationTarget.current = null;
                  setEditingId(item.stop.id);
                }}
                onBlur={() => setEditingId(null)}
                photoCache={photoCache}
                locked={locked}
                item={item}
                error={validation ? issues[item.stop.id] : undefined}
                onChange={(text) => dispatch({ type: 'setInstructions', id: item.stop.id, text })}
                onClear={() => dispatch({ type: 'clearInstructions', id: item.stop.id })}
                onRemove={() => remove(item.stop.id)}
                onPackages={() => setEditing(item.stop.id)}
              />
              {editing === item.stop.id && selected && editorStop && (
        <AnchoredPackageEditor
          viewport={viewport}
          onOverflow={amount => scroll.current?.scrollTo({ y: scrollOffset.current + amount, animated: true })}
          stop={editorStop}
          value={selected.packages}
          onCancel={() => setEditing(null)}
          onSave={(packages) => {
            void (async () => {
              await store.dispatch({
                type: 'setPackagesWithLimit',
                id: selected.stop.id,
                packagesMax: editorStop.packagesMax,
                packages,
              });
              setEditing(null);
            })().catch(() => undefined);
          }}
        />
              )}
            </View>
          ))}
        {loading && <Text>Checking stops…</Text>}
        {loadError && (
          <Pressable onPress={load}>
            <Text>Unable to check stops. Retry</Text>
          </Pressable>
        )}
      </ScrollView>
      </View>
      {!locked && (
        <Pressable
          disabled={!directory || loading || clock < deadline}
          onPress={finish}
          style={{
            backgroundColor: colors.accent,
            margin: 14,
            marginBottom: Math.max(insets.bottom, 14),
            padding: 16,
            borderRadius: 12,
            opacity: !directory || loading || clock < deadline ? 0.5 : 1,
          }}
        >
          <Text style={{ color: 'white', textAlign: 'center', fontWeight: '700' }}>
            {clock < deadline ? 'Please wait before retrying' : 'Finish instructions'}
          </Text>
        </Pressable>
      )}

    </KeyboardAvoidingView>
  );
}
