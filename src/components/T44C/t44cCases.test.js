import { CASES, cueOf, drawCase, EMERGENCIES, everyDraw, gradeCall, scriptFor, wordingOf } from './t44cCases';

const PLAIN = { side: 'left', feather: true, adjusts: false, past: false, waveoff: false };
const script = (o) => scriptFor(drawCase({ ...PLAIN, ...o }));
const spoken = (o) => script(o).filter((l) => l.kind === 'say' || l.kind === 'hear').map((l) => `${l.seat}: ${l.text}`);
const calls = (o) => script(o).filter((l) => l.kind === 'say').map((l) => l.text);
const ALL = everyDraw();
const name = (d) => JSON.stringify(d);

const THREE = [
  'PF: This will be an emergency shutdown of the left engine.',
  'PF: Left power lever idle, concur?', 'PM: Concur.',
  'PF: Left prop feather, concur?', 'PM: Simulate.',
  'PF: Left condition lever fuel cut off, concur?', 'PM: Simulate.',
];
const MIDFIELD = [
  'PF: Speed checks, set flaps approach.', 'PM: Speed checks, flaps approach.',
  'PF: Speed checks, gear down, landing checklist.', 'PM: Speed checks, gear down.',
];

test('Case 1 flameout, word for word', () => {
  expect(spoken({ caseId: '1', emergency: 'flameout' })).toEqual([
    'PF: Power set, landing gear up, airspeed 102.', ...THREE,
    'PF: Did the prop feather?', 'PM: Yes.',
    'PF: Is it a fire or fuel leak?', 'PM: No.',
    'PF: Declare an emergency. Continue the checklist.', ...MIDFIELD,
  ]);
});

test('a fire on the left: the PF discharges, and the right seat closes the bleed air', () => {
  const s = spoken({ caseId: '2', emergency: 'fire' });
  expect(s[0]).toBe('PF: Landing gear up, flaps up.');
  const i = s.indexOf('PM: Yes, fire.');
  expect(s.slice(i + 1, i + 9)).toEqual([
    'PF: Left firewall valve close, concur?', 'PM: Simulate.',
    'PF: Left fire extinguisher discharge, concur?', 'PM: Simulate.',
    'PF: Close the left bleed air valve.', 'RS: Left bleed air valve close, concur?', 'PF: Concur.',
    'PF: Declare an emergency. Continue the checklist.',
  ]);
});

test('a fire on the right: the PF directs the right seat', () => {
  const s = spoken({ caseId: '1', emergency: 'fire', side: 'right' });
  const i = s.indexOf('PF: Discharge the right fire extinguisher.');
  expect(s.slice(i, i + 3)).toEqual(['PF: Discharge the right fire extinguisher.', 'RS: Right fire extinguisher discharge, concur?', 'PF: Concur.']);
});

test('a fuel leak starts with the condition lever, then all three levers', () => {
  ['1', '2', '3', '4'].forEach((caseId) => {
    const s = spoken({ caseId, emergency: 'leak' });
    const i = s.indexOf('PF: Left condition lever fuel cut off, concur?');
    expect(s.slice(i, i + 9)).toEqual(['PF: Left condition lever fuel cut off, concur?', 'PM: Simulate.', ...THREE]);
  });
  expect(calls({ caseId: '1', emergency: 'leak' })).toContain('Fire extinguisher not required, concur?');
});

test('no power loss in Cases 1 and 2: shut down only once on the downwind', () => {
  ['1', '2'].forEach((caseId) => ['fire', 'leak', 'prop'].forEach((emergency) => {
    const t = script({ caseId, emergency }).map((l) => l.text);
    const level = t.indexOf('Wings level on downwind, at pattern altitude and 120 KIAS.');
    expect(level).toBeGreaterThan(t.indexOf('Landing gear up, flaps up.'));
    expect(t.indexOf('Left power lever idle, concur?')).toBeGreaterThan(level);
  }));
  expect(script({ caseId: '1', emergency: 'flameout' }).some((l) => /Wings level/.test(l.text))).toBe(false);
});

test('a prop malfunction has its own calls', () => {
  expect(calls({ caseId: '3', emergency: 'prop', past: true })).toEqual([
    'What is it reading and can I adjust it?', 'Left power lever idle, concur?', 'Left prop feather, concur?',
    'Did the prop feather?', 'Alternate prop feathering checklist, not required.', 'Land as soon as possible.', 'Declare an emergency.',
  ]);
  ALL.filter((d) => d.emergency === 'prop').forEach((d) => {
    const c = scriptFor(d).filter((l) => l.kind === 'say').map((l) => l.text);
    expect(c.some((t) => /fire|condition lever/i.test(t))).toBe(false);
    if (d.adjusts) expect(c).toHaveLength(1);
  });
});

test('an overspeeding prop in Case 4 or 5 is always waved off before it is feathered', () => {
  ALL.filter((d) => d.emergency === 'prop' && !d.adjusts && d.caseId >= '4').forEach((d) => {
    const t = scriptFor(d).map((l) => l.text);
    expect(t.indexOf('Wave off.')).toBeGreaterThan(-1);
    expect(t.findIndex((x) => /power lever idle/.test(x))).toBeGreaterThan(t.indexOf('Props 1900.'));
  });
});

test('Cases 4 and 5 are never cleaned up short of a wave-off, and a wave-off owes the rest', () => {
  ALL.filter((d) => d.caseId >= '4' && d.emergency !== 'prop').forEach((d) => {
    const t = scriptFor(d).filter((l) => l.kind === 'say').map((l) => l.text);
    expect(t.some((x) => /gear up/i.test(x))).toBe(d.waveoff);
    expect(t.includes('Is it a fire or fuel leak?')).toBe(d.waveoff);
  });
  expect(calls({ caseId: '5', emergency: 'flameout' })).toEqual(["Declare an emergency, we'll handle the EP on the deck."]);
});

test('Case 3 is cleaned up before midfield and not past it', () => {
  expect(calls({ caseId: '3', emergency: 'flameout' })[0]).toBe('Gear up, flaps up.');
  const c = calls({ caseId: '3', emergency: 'flameout', past: true });
  expect(c[0]).toBe('This will be an emergency shutdown of the left engine.');
  expect(c.some((x) => /Speed checks/.test(x))).toBe(false);
});

test('a prop that does not feather gets the alternate checklist', () => {
  ALL.forEach((d) => {
    const t = scriptFor(d).map((l) => l.text);
    expect(t.includes('Alternate prop feathering checklist.')).toBe(t.includes('Did the prop feather?') && !d.feather);
  });
});

test('every wording a line accepts is right, and the other engine is wrong', () => {
  const swap = (t) => t.replace(/left|right/gi, (w) => (/left/i.test(w) ? 'right' : 'left'));
  const seen = new Set();
  ALL.forEach((d) => scriptFor(d).filter((l) => l.kind === 'say' && !seen.has(l.text)).forEach((l) => {
    seen.add(l.text);
    l.accept.forEach((a) => expect([a, gradeCall(a, l)]).toEqual([a, 'correct']));
    expect(gradeCall('', l)).toBe('');
    if (/left|right/i.test(l.text)) expect([l.text, gradeCall(swap(l.text), l)]).toEqual([l.text, 'incorrect']);
  }));
  const line = (text) => ({ accept: [text] });
  expect(gradeCall('left condition lever fuel cutoff concur', line('Left condition lever fuel cut off, concur?'))).toBe('correct');
  expect(gradeCall('condition lever fuel cutoff concur', line('Left condition lever fuel cut off, concur?'))).toBe('partial');
  expect(gradeCall('left propeller feather, concur', line('Left prop feather, concur?'))).toBe('correct');
});

test('every draw is cued, and random draws reach every case, emergency and answer', () => {
  ALL.forEach((d) => {
    const c = cueOf(d);
    expect([name(d), c.place && c.seen && c.named && true]).toEqual([name(d), true]);
    expect(c.named).toContain(d.side);
  });
  const got = Array.from({ length: 600 }, () => drawCase());
  expect(new Set(got.map((d) => `${d.caseId}${d.emergency}`)).size).toBe(CASES.length * EMERGENCIES.length);
  expect(got.some((d) => !d.feather)).toBe(true);
});

test('a flameout is never a fire or a fuel leak', () => {
  ALL.filter((d) => d.emergency === 'flameout').forEach((d) => {
    expect(scriptFor(d).some((l) => /^Yes, |firewall|extinguisher|bleed air/.test(l.text))).toBe(false);
  });
});

test('power is always called "Power set"', () => {
  ALL.forEach((d) => scriptFor(d).filter((l) => l.kind === 'say').forEach((l) => (
    expect(l.accept.join(' ')).not.toMatch(/max|allowable|continuous/i))));
  expect(calls({ caseId: '4', emergency: 'flameout', waveoff: true })).toContain('Power set.');
});

test('a right call is printed back in the wording that was said', () => {
  const [line] = script({ caseId: '1', emergency: 'flameout' });
  expect(wordingOf('power set landing gear up airspeed 110', line)).toBe('Power set, landing gear up, airspeed 110.');
});
