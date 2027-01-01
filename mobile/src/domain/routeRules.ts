import type { RouteDraft, RoutePayload, Stop } from './models';

const INSTRUCTION_LIMIT = 200;
const UNKNOWN_PACKAGE_LIMIT = 999;

export function emptyDraft(): RouteDraft {
  return {
    schemaVersion: 1,
    mode: 'one',
    stops: [],
    submission: { status: 'editing' },
  };
}

export function instructionText(value: string): string {
  if (value.length <= INSTRUCTION_LIMIT) return value;

  const lastCodeUnit = value.charCodeAt(INSTRUCTION_LIMIT - 1);
  const endsWithHighSurrogate = lastCodeUnit >= 0xd800 && lastCodeUnit <= 0xdbff;
  return value.slice(0, endsWithHighSurrogate ? INSTRUCTION_LIMIT - 1 : INSTRUCTION_LIMIT);
}

export function packageLimit(stop: Stop): number {
  const max = stop.packagesMax;
  return max !== null && Number.isInteger(max) && max > 0 ? max : UNKNOWN_PACKAGE_LIMIT;
}

export function validateDraft(draft: RouteDraft): Record<string, string> {
  const errors: Record<string, string> = Object.create(null);
  // The empty key holds the route-level error. Card errors use non-empty stop IDs.
  if (draft.stops.length === 0) errors[''] = 'Select at least one stop.';

  for (const { stop, packages, instructions } of draft.stops) {
    const limit = packageLimit(stop);
    if (!Number.isInteger(packages) || packages < 1 || packages > limit) {
      errors[stop.id] = `Enter a whole number from 1 to ${limit}.`;
    } else if (instructionText(instructions).trim().length === 0) {
      errors[stop.id] = 'Enter delivery instructions.';
    }
  }

  return errors;
}

export function toPayload(draft: RouteDraft): RoutePayload {
  return {
    stops: draft.stops.map(({ stop, packages, instructions }) => ({
      stop_id: stop.id,
      packages,
      instructions: instructionText(instructions).trim(),
    })),
  };
}
