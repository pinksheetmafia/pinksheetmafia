import { cellRuns, isStandards } from './folds';

test('a standards heading is matched loosely', () => {
  ['Course training standards', 'Course Training Standard', 'CTS', 'T-6B CTS items', 'Training standards',
    'Takeoff course training standards', 'Standards', 'Course standards (CTS)']
    .forEach((t) => expect([t, isStandards(t)]).toEqual([t, true]));
});

test('a heading that only shares a word is not', () => {
  ['Standard rate turns', 'VT-6 Standards', 'Training rules', 'Standard course corrections',
    'General standards', 'Syllabus standard', 'Completion standard', 'Contacts', '', undefined]
    .forEach((t) => expect([t, isStandards(t)]).toEqual([t, false]));
});

test('a cell splits into text and bullets', () => {
  expect(cellRuns('Within 100 feet - no more')).toBeNull();
  expect(cellRuns('- 3000 feet')).toBeNull();
  expect(cellRuns('- One\n- Two')).toEqual([{ bullets: ['One', 'Two'] }]);
  expect(cellRuns('Either:\n- One\n- Two\nThen this')).toEqual([
    { text: 'Either:' }, { bullets: ['One', 'Two'] }, { text: 'Then this' },
  ]);
});
