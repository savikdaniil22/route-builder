import type { Stop } from '../../domain/models';

export function buildSections(stops: Stop[]): { title: string; data: Stop[] }[] {
  const groups = new Map<string, Stop[]>();
  for (const stop of stops) {
    const first = stop.name.trim().charAt(0).toUpperCase();
    const title = /^[A-Z]$/.test(first) ? first : '#';
    groups.set(title, [...(groups.get(title) ?? []), stop]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a === '#' ? -1 : b === '#' ? 1 : a.localeCompare(b, 'en'))
    .map(([title, data]) => ({ title, data: data.sort((a, b) => a.name.localeCompare(b.name, 'en')) }));
}
