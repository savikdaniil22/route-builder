import { ApiError } from '../../../data/api/apiError';
import type { RoutePayload } from '../../../domain/models';
import type { RoutesRepository } from '../../../domain/repositories';
import { toPayload, validateDraft } from '../../../domain/routeRules';
import type { DraftStore } from './draftStore';

export function createSubmissionCoordinator({
  store,
  routesRepository,
  now = Date.now,
}: {
  store: DraftStore;
  routesRepository: RoutesRepository;
  now?: () => number;
}) {
  let busy = false;
  function retryDeadline() {
    const { submission } = store.snapshot().draft;
    return 'retryAt' in submission ? (submission.retryAt ?? 0) : 0;
  }
  async function send(payload: RoutePayload) {
    const previous = store.snapshot().draft.submission;
    try {
      await store.setSubmission({ status: 'submitting', payload });
    } catch (e) {
      // No POST was sent. Restore the exact previous state, including any duplicate warning.
      await store.setSubmission(previous).catch(() => undefined);
      throw e;
    }
    let result;
    try {
      result = await routesRepository.create(payload);
    } catch (e) {
      const delay = e instanceof ApiError ? e.retryAfterMs : null;
      const cooldown = delay && delay > 0 ? { retryAt: now() + delay } : {};
      // A definite rejection applies only to this attempt. Earlier requests may have succeeded.
      if (previous.status !== 'unknown' && e instanceof ApiError && e.outcome === 'rejected') {
        await store.setSubmission({ status: 'error', message: e.message, ...cooldown });
      } else {
        await store.setSubmission({ status: 'unknown', payload, ...cooldown });
      }
      return;
    }
    await store.setSubmission({ status: 'created', routeId: result.id });
  }
  return {
    async submit() {
      if (busy) return;
      const draft = store.snapshot().draft;
      if (now() < retryDeadline()) return;
      if (
        !['editing', 'error'].includes(draft.submission.status) ||
        Object.keys(validateDraft(draft)).length
      )
        return;
      busy = true;
      try {
        await send(toPayload(draft));
      } finally {
        busy = false;
      }
    },
    async retryUnknown(confirmed: boolean) {
      if (!confirmed || busy || now() < retryDeadline()) return;
      const submission = store.snapshot().draft.submission;
      if (submission.status !== 'unknown') return;
      busy = true;
      try {
        await send(submission.payload);
      } finally {
        busy = false;
      }
    },
    retryDeadline,
    async startNewRoute() {
      if (busy || store.snapshot().draft.submission.status !== 'created') return;
      busy = true;
      try {
        await store.resetDraft();
      } finally {
        busy = false;
      }
    },
  };
}
