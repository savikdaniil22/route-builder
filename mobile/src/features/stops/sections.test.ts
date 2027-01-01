import { buildSections } from './sections';
import type { Stop } from '../../domain/models';

const stop = (name: string): Stop => ({ id: name, name, address: '', phone: '', packagesMax: null });

test('groups numeric names under # and sorts names alphabetically', () => {
  const sections = buildSections([stop('Zen'), stop('Amber'), stop('24/7'), stop('Almond')]);
  expect(sections.map((section) => section.title)).toEqual(['#', 'A', 'Z']);
  expect(sections[1].data.map((item) => item.name)).toEqual(['Almond', 'Amber']);
});
