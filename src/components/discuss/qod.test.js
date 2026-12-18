import { isQod } from './qod';
import { fromDoc } from './SyllabusContext';

test('QOD is never listed', () => {
  expect(isQod({ label: 'QOD' })).toBe(true);
  expect(isQod({ label: 'Question of the day' })).toBe(true);
  expect(isQod({ label: 'QOD procedures' })).toBe(false);
  const doc = { events: [{ id: 'TR4201', items: [{ label: 'QOD', noPage: true }, { label: 'G-Warm maneuver', slug: 'g-warm' }] }] };
  const s = fromDoc({ id: 'x', doc });
  expect(s.events[0].items.map((i) => i.label)).toEqual(['G-Warm maneuver']);
});
