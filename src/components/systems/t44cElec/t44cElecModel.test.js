import { busState, genEvent, onLine, GEN_START } from './t44cElecModel';

const flight = { batt: true, extPwr: false, genL: true, genR: true, avMaster: true, aux: 'on' };

test('normal flight: everything powered, battery charging, generators sharing', () => {
  const s = busState(flight);
  expect(Object.values(s.live).every(Boolean)).toBe(true);
  expect(s.battery).toBe('charging');
  expect(s.load).toEqual({ l: 0.38, r: 0.39 });
  expect(s.lights).toEqual({ lhGenOut: false, rhGenOut: false, auxOn: false, auxTest: false });
});

// NATOPS §15.13.1 step 5, the three possibilities.
test('a: generator out, both limiters intact: nothing lost, battery not discharging', () => {
  const s = busState({ ...flight, genL: false });
  expect(s.live.lm && s.live.fuel1 && s.pfd1 && s.pfd2).toBe(true);
  expect(s.battery).toBe('charging');
  expect(s.load).toEqual({ l: 0, r: 0.75 });
  expect(s.lights.lhGenOut).toBe(true);
});

test('b: generator out, same-side limiter failed: that PFD lost, battery not discharging', () => {
  const s = busState({ ...flight, genL: false, limL: false });
  expect(s.live.lm).toBe(false);
  expect(s.live.fuel1).toBe(false);
  expect(s.live.av1).toBe(false);
  expect(s.pfd1).toBe(false);
  expect(s.pfd2).toBe(true);
  expect(s.live.sub).toBe(true); // now single powered
  expect(s.battery).toBe('charging');
});

test('c: generator out, opposite-side limiter failed: battery discharging, both PFDs on', () => {
  const s = busState({ ...flight, genL: false, limR: false });
  expect(s.battery).toBe('discharging');
  expect(s.live.lm).toBe(true);
  expect(s.pfd1 && s.pfd2).toBe(true);
  // Battery secured or drained: the failed generator's side goes.
  const dead = busState({ ...flight, batt: false, genL: false, limR: false });
  expect(dead.live.lm).toBe(false);
  expect(dead.live.rm).toBe(true);
  expect(dead.live.hot).toBe(true);
});

test('dual generator failure: battery carries the buses; gangbar off leaves the AUX BATT', () => {
  const s = busState({ ...flight, genL: false, genR: false });
  expect(s.battery).toBe('discharging');
  expect(s.live.lm && s.live.rm).toBe(true);
  const off = busState({ ...flight, batt: false, genL: false, genR: false });
  expect(off.live.lm || off.live.rm || off.live.sub || off.live.av1).toBe(false);
  expect(off.live.ess).toBe(true);
  expect(off.auxFeeding).toBe(true);
  expect(off.lights.auxOn).toBe(true);
  expect(off.live.hot).toBe(true);
  expect(busState({ ...flight, batt: false, genL: false, genR: false, aux: 'off' }).live.ess).toBe(false);
});

test('the limiter check: battery only, a fuel quantity gauge dead behind a failed limiter', () => {
  const batt = { ...flight, genL: false, genR: false, avMaster: false };
  expect(busState(batt).live.fuel1 && busState(batt).live.fuel2).toBe(true);
  const s = busState({ ...batt, limL: false });
  expect(s.live.fuel1).toBe(false);
  expect(s.live.fuel2).toBe(true);
});

test('avionics master off: the AUX BATT holds the essential bus and AUX ON lights', () => {
  const s = busState({ ...flight, avMaster: false });
  expect(s.live.av1 || s.live.av2 || s.live.av3).toBe(false);
  expect(s.live.ess).toBe(true);
  expect(s.lights.auxOn).toBe(true);
});

test('external power feeds the battery bus with the battery switch off', () => {
  const s = busState({ ...flight, batt: false, genL: false, genR: false, extPwr: true });
  expect(s.live.bb && s.live.lm && s.live.rm).toBe(true);
  expect(s.battery).toBe('off');
});

test('a generator stays off after a fault until its switch has been to reset', () => {
  let g = genEvent(GEN_START, 'fault', true);
  expect(onLine(g, false, false)).toBe(false); // fault gone, still off
  g = genEvent(g, 'off', false);
  g = genEvent(g, 'reset', false);
  expect(onLine(g, false, false)).toBe(false); // held in reset
  g = genEvent(g, 'release', false);
  expect(onLine(g, false, false)).toBe(true);
  // A reset with the fault still there does not bring it back.
  const bad = genEvent(genEvent(GEN_START, 'reset', true), 'release', true);
  expect(onLine(bad, true, false)).toBe(false);
  expect(onLine(GEN_START, false, true)).toBe(false); // starter engaged
});
