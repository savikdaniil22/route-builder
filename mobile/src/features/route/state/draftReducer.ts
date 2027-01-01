import type { DraftStop, RouteDraft, Stop } from '@/domain/models';
import { emptyDraft, instructionText, packageLimit } from '@/domain/routeRules';

export type DraftAction =
  | { type: 'select'; stop: Stop }
  | { type: 'remove'; id: string }
  | { type: 'setMode'; mode: RouteDraft['mode'] }
  | { type: 'setPackages'; id: string; packages: number }
  | { type: 'setInstructions'; id: string; text: string }
  | { type: 'clearInstructions'; id: string }
  | { type: 'setPackagesWithLimit'; id: string; packages: number; packagesMax: number | null }
  | { type: 'updateStopLimit'; id: string; packagesMax: number | null }
  | { type: 'reset' };

function removeStop(state: RouteDraft, id: string): RouteDraft {
  const stops = state.stops.filter(({ stop }) => stop.id !== id);
  return stops.length === state.stops.length ? state : { ...state, stops };
}

export function draftReducer(state: RouteDraft, action: DraftAction): RouteDraft {
  const { status } = state.submission;
  if (status === 'submitting' || status === 'created' || status === 'unknown') return state;

  switch (action.type) {
    case 'select': {
      const selected = state.stops.some(({ stop }) => stop.id === action.stop.id);
      if (selected) {
        return state.mode === 'multi' ? removeStop(state, action.stop.id) : state;
      }

      const newStop: DraftStop = { stop: action.stop, packages: 1, instructions: '' };
      const stops = state.mode === 'one' ? [newStop] : [...state.stops, newStop];
      return { ...state, stops };
    }
    case 'remove':
      return removeStop(state, action.id);
    case 'setMode':
      if (action.mode === state.mode) return state;
      return {
        ...state,
        mode: action.mode,
        stops: action.mode === 'one' ? state.stops.slice(0, 1) : state.stops,
      };
    case 'setPackagesWithLimit': {
      const limit=action.packagesMax;
      if ((limit!==null && (!Number.isInteger(limit)||limit<1)) || !Number.isInteger(action.packages) || action.packages<1 || action.packages>(limit??999)) return state;
      return {...state,stops:state.stops.map(entry=>entry.stop.id===action.id?{...entry,packages:action.packages,stop:{...entry.stop,packagesMax:limit}}:entry)};
    }
    case 'updateStopLimit': {
      const limit = action.packagesMax;
      if (limit !== null && (!Number.isInteger(limit) || limit < 1)) return state;
      return { ...state, stops: state.stops.map(entry => entry.stop.id === action.id ? { ...entry, stop: { ...entry.stop, packagesMax: limit } } : entry) };
    }
    case 'setPackages': {
      const { id, packages } = action;
      const selected = state.stops.find(({ stop }) => stop.id === id);
      if (!selected || !Number.isInteger(packages) || packages < 1 || packages > packageLimit(selected.stop)) {
        return state;
      }
      if (selected.packages === packages) return state;

      return {
        ...state,
        stops: state.stops.map((entry) => entry === selected ? { ...entry, packages } : entry),
      };
    }
    case 'setInstructions':
    case 'clearInstructions': {
      const instructions = action.type === 'clearInstructions' ? '' : instructionText(action.text);
      const selected = state.stops.find(({ stop }) => stop.id === action.id);
      if (!selected || selected.instructions === instructions) return state;

      return {
        ...state,
        stops: state.stops.map((entry) => entry === selected ? { ...entry, instructions } : entry),
      };
    }
    case 'reset':
      return emptyDraft();
  }
}
