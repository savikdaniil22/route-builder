import type { RouteDraft, Submission } from '../../../domain/models';
import type { DraftRepository } from '../../../domain/repositories';
import { emptyDraft } from '../../../domain/routeRules';
import { CorruptDraftError } from '../../../data/storage/draftRepository';
import { draftReducer, type DraftAction } from './draftReducer';

export type DraftState = {
  draft: RouteDraft;
  hydration: 'loading' | 'ready' | 'error';
  persistenceError: string | null;
  pendingWrites: number;
  corrupt: boolean;
};
export function createDraftStore(repository: DraftRepository) {
  let state: DraftState = {
    draft: emptyDraft(),
    hydration: 'loading',
    persistenceError: null,
    pendingWrites: 0,
    corrupt: false,
  };
  let queue: Promise<void> = Promise.resolve();
  let failed = false;
  let resetting = false;
  let hydratePromise: Promise<void> | undefined;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  const update = (patch: Partial<DraftState>) => {
    state = { ...state, ...patch };
    emit();
  };
  const message = (e: unknown) => (e instanceof Error ? e.message : 'Unable to save draft');
  const enqueue = (draft: RouteDraft, force = false): Promise<void> => {
    update({ pendingWrites: state.pendingWrites + 1 });
    const job = queue.then(async () => {
      if (failed && !force) throw Error('Retry saving the draft');
      try {
        await repository.write(draft);
        failed = false;
        update({ persistenceError: null });
      } catch (e) {
        failed = true;
        update({ persistenceError: message(e) });
        throw e;
      }
    });
    queue = job.then(
      () => undefined,
      () => undefined,
    );
    return job.finally(() => update({ pendingWrites: state.pendingWrites - 1 }));
  };
  return {
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hydrate() {
      if (hydratePromise) return hydratePromise;
      update({ hydration: 'loading', corrupt: false });
      hydratePromise = (async () => {
        try {
          const saved = await repository.read();
          let draft = saved ?? emptyDraft();
          if (draft.submission.status === 'submitting') {
            draft = { ...draft, submission: { ...draft.submission, status: 'unknown' } };
            await enqueue(draft, true);
          }
          update({ corrupt: false, draft, hydration: 'ready', persistenceError: null });
        } catch (e) {
          update({
            corrupt: e instanceof CorruptDraftError,
            hydration: 'error',
            persistenceError: message(e),
          });
        } finally {
          hydratePromise = undefined;
        }
      })();
      return hydratePromise;
    },
    async dispatch(action: DraftAction) {
      if (state.hydration !== 'ready' || resetting) throw Error('Draft is not ready');
      const draft = draftReducer(state.draft, action);
      if (draft === state.draft) return;
      update({ draft });
      await enqueue(draft);
    },
    async setSubmission(value: Submission) {
      if (state.hydration !== 'ready' || resetting) throw Error('Draft is not ready');
      const draft = { ...state.draft, submission: value };
      update({ draft });
      await enqueue(draft);
    },
    async resetDraft() {
      if (state.hydration !== 'ready' || resetting) throw Error('Draft is not ready');
      resetting = true;
      try {
        const draft = emptyDraft();
        await enqueue(draft, true);
        update({ draft });
      } finally {
        resetting = false;
      }
    },
    async recoverCorrupt(confirmed: boolean) {
      if (!confirmed || state.hydration !== 'error' || !state.corrupt || resetting) return;
      resetting = true;
      try {
        const draft = emptyDraft();
        await enqueue(draft, true);
        update({ corrupt: false, draft, hydration: 'ready' });
      } finally {
        resetting = false;
      }
    },
    async retrySave() {
      if (state.hydration !== 'ready' || resetting) throw Error('Draft is not ready');
      await enqueue(state.draft, true);
    },
    async flush() {
      await queue;
      if (failed) throw Error(state.persistenceError ?? 'Unable to save draft');
    },
  };
}
export type DraftStore = ReturnType<typeof createDraftStore>;
