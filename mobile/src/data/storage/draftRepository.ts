import type { RouteDraft, RoutePayload, Submission } from '../../domain/models';
import type { DraftRepository } from '../../domain/repositories';
import { instructionText, packageLimit, toPayload } from '../../domain/routeRules';

export type KeyValueStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};
export class CorruptDraftError extends Error {}
export const DRAFT_KEY = 'route-builder.draft.v1';
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string';
function payload(value: unknown): value is RoutePayload {
  return (
    object(value) &&
    Array.isArray(value.stops) &&
    value.stops.every(
      (s: unknown) =>
        object(s) &&
        text(s.stop_id) &&
        s.stop_id.length > 0 &&
        Number.isInteger(s.packages) &&
        Number(s.packages) > 0 &&
        text(s.instructions),
    )
  );
}
function submission(value: unknown): value is Submission {
  if (!object(value)) return false;
  if (
    value.retryAt !== undefined &&
    (typeof value.retryAt !== 'number' || !Number.isFinite(value.retryAt) || value.retryAt < 0)
  )
    return false;
  switch (value.status) {
    case 'editing':
      return true;
    case 'error':
      return text(value.message);
    case 'created':
      return text(value.routeId) && value.routeId.length > 0;
    case 'submitting':
    case 'unknown':
      return payload(value.payload);
    default:
      return false;
  }
}
function parse(raw: string): RouteDraft {
  const v: unknown = JSON.parse(raw);
  if (
    !object(v) ||
    v.schemaVersion !== 1 ||
    (v.mode !== 'one' && v.mode !== 'multi') ||
    !Array.isArray(v.stops) ||
    !submission(v.submission)
  )
    throw Error('Invalid saved draft');
  const ids = new Set<string>();
  const stops = v.stops.map((entry: unknown) => {
    if (!object(entry) || !object(entry.stop)) throw Error('Invalid saved stop');
    const s = entry.stop;
    if (
      !text(s.id) ||
      !s.id ||
      ids.has(s.id) ||
      !text(s.name) ||
      !text(s.address) ||
      !text(s.phone) ||
      !(s.packagesMax === null || (Number.isInteger(s.packagesMax) && Number(s.packagesMax) > 0)) ||
      !Number.isInteger(entry.packages) ||
      !text(entry.instructions)
    )
      throw Error('Invalid saved stop');
    ids.add(s.id);
    const stop = {
      id: s.id,
      name: s.name,
      address: s.address,
      phone: s.phone,
      packagesMax: s.packagesMax as number | null,
    };
    if (Number(entry.packages) < 1 || Number(entry.packages) > packageLimit(stop))
      throw Error('Invalid saved quantity');
    return {
      stop,
      packages: Number(entry.packages),
      instructions: instructionText(entry.instructions),
    };
  });
  if (v.mode === 'one' && stops.length > 1) throw Error('Invalid saved mode');
  const draft: RouteDraft = { schemaVersion: 1, mode: v.mode, stops, submission: v.submission };
  if (draft.submission.status === 'submitting' || draft.submission.status === 'unknown') {
    const expected = toPayload(draft);
    const saved = draft.submission.payload.stops;
    if (
      !saved.length ||
      saved.length !== expected.stops.length ||
      !expected.stops.every(
        (stop, i) =>
          stop.stop_id === saved[i].stop_id &&
          stop.packages === saved[i].packages &&
          stop.instructions === saved[i].instructions,
      )
    )
      throw Error('Invalid saved payload');
    draft.submission = { ...draft.submission, payload: expected };
  }
  return draft;
}
export function createDraftRepository(storage: KeyValueStorage): DraftRepository {
  return {
    async read() {
      const raw = await storage.getItem(DRAFT_KEY);
      if (raw === null) return null;
      try {
        return parse(raw);
      } catch {
        throw new CorruptDraftError('Invalid saved draft');
      }
    },
    async write(draft) {
      await storage.setItem(DRAFT_KEY, JSON.stringify(draft));
    },
    async clear() {
      await storage.removeItem(DRAFT_KEY);
    },
  };
}
