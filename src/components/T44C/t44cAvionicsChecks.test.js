import { LIVE_CHECKS, RADAR_TEST_SECONDS, fmsMissing, withLive } from './t44cAvionicsChecks';
import { createAvionicsStore } from './t44cAvionicsStore';
import { T44C_HOLLYWOOD } from './t44cNormals';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const met = (name, store) => LIVE_CHECKS[name](store.getSnapshot()) === null;
const lack = (name, store) => (LIVE_CHECKS[name](store.getSnapshot()) || {}).text;

describe('the steps the live displays answer', () => {
  it('names only checks or the step\'s own clicks, and leaves the clicked version as it was', () => {
    const rows = T44C_HOLLYWOOD.flatMap((e) => e.rows).filter((r) => r.live);
    expect(rows.map((r) => r.id).sort()).toEqual(['ap4', 'ap6', 'ap8', 'bt1', 'bt12', 'bt13', 'bt6']);
    rows.forEach((r) => {
      expect(r.live.pieces.some((p) => LIVE_CHECKS[p])).toBe(true);
      const [live] = withLive([r]);
      expect(live.watch).toEqual(r.live.pieces);
      expect(live.watchOnly).toBe(!r.live.keepControl);
    });
  });

  it('Autopilot/Yaw Damp: engaged, the wheel\'s disconnect, the bar down, both flight directors off', () => {
    const store = createAvionicsStore();
    expect(met('Autopilot engaged', store)).toBe(false);
    store.fgs('AP');
    expect(met('Autopilot engaged', store)).toBe(true);
    store.wheel();
    expect(store.getSnapshot().fgs.ap).toBe(false);
    expect(met('Disconnect bar down', store)).toBe(false);
    store.fgs('DISC');
    expect(met('Disconnect bar down', store)).toBe(true);
    expect(lack('Flight directors off', store)).toMatch(/pilot/);
    store.fgs('FD');
    expect(lack('Flight directors off', store)).toMatch(/copilot/);
    store.fgs('FD2');
    expect(met('Flight directors off', store)).toBe(true);
  });

  it('the radar test: both PFDs on the arc with RDR selected, TEST watched through, then standby', () => {
    const store = createAvionicsStore();
    const off = store.subscribe(() => {});
    expect(lack('Radar test', store)).toMatch(/Pilot.*arc/);
    ['pilot', 'copilot'].forEach((side) => {
      store.av(side, { type: 'key', id: 'R1' });
      store.av(side, { type: 'key', id: 'R2' });
    });
    expect(lack('Radar test', store)).toMatch(/TEST/);
    store.av('pilot', { type: 'menu', menu: 'radar' });
    store.av('pilot', { type: 'key', id: 'L1' });
    expect(lack('Radar test', store)).toMatch(/Watch/);
    jest.advanceTimersByTime((RADAR_TEST_SECONDS + 1) * 1000);
    expect(lack('Radar test', store)).toMatch(/STBY/);
    store.av('pilot', { type: 'adv', by: 1 });
    store.av('pilot', { type: 'set' });
    expect(store.getSnapshot().av.pilot.radar.mode).toBe('STBY');
    expect(met('Radar test', store)).toBe(true);
    // A new step starts the memory again.
    store.clearMarks();
    expect(met('Radar test', store)).toBe(false);
    off();
  });

  it('minimums: BARO on the pilot\'s PFD and RA on the copilot\'s', () => {
    const store = createAvionicsStore();
    expect(lack('Minimums set', store)).toMatch(/Copilot/);
    store.av('copilot', { type: 'menu', menu: 'refs' });
    store.av('copilot', { type: 'key', id: 'R1' });
    expect(store.getSnapshot().av.copilot.refs.RA.on).toBe(true);
    expect(met('Minimums set', store)).toBe(true);
  });

  it('the FGP and the PFD\'s sources: each knob turned, a source picked', () => {
    const store = createAvionicsStore();
    expect(lack('FGP set', store)).toBe('Set SPEED');
    store.turn('spd', 1);
    store.turn('alt', 1);
    expect(lack('FGP set', store)).toBe('Set HDG');
    store.fgs('SYNC');
    expect(met('FGP set', store)).toBe(true);
    expect(met('PFD sources set', store)).toBe(false);
    store.av('pilot', { type: 'key', id: 'L2' });
    expect(met('PFD sources set', store)).toBe(true);
  });
});

describe('the FMS before takeoff', () => {
  const ok = { db: 'ok', posSet: true, mod: null, seq: 'INHIBIT', perf: { fuel: 2400 }, act: { legs: [{ id: 'KNGP' }, { id: 'KCRP' }] } };
  it('says the first thing missing, in order', () => {
    expect(fmsMissing({ ...ok, db: 'old' })).toBe('CURRENT DB MISSING');
    expect(fmsMissing({ ...ok, posSet: false })).toBe('POS INIT MISSING');
    expect(fmsMissing({ ...ok, act: { legs: [] } })).toBe('FPLN MISSING');
    expect(fmsMissing({ ...ok, mod: {} })).toBe('FPLN MISSING');
    expect(fmsMissing({ ...ok, perf: { fuel: null } })).toBe('FUEL MISSING');
    expect(fmsMissing({ ...ok, seq: 'AUTO' })).toBe('INHIBIT MISSING');
    expect(fmsMissing(ok)).toBeNull();
  });
  it('wants CRP as the FROM waypoint of a working area\'s route, and of no other', () => {
    const area = { ...ok, act: { legs: [{ id: 'KNGP' }, { id: 'CRP01' }, { id: 'CRP02' }] } };
    expect(fmsMissing(area)).toBe('CRP MISSING');
    expect(fmsMissing({ ...area, act: { legs: [{ id: 'CRP' }, { id: 'CRP01' }] } })).toBeNull();
  });
  it('is cold on the poster, and Hint puts the message on the CDU', () => {
    const store = createAvionicsStore();
    expect(lack('FMS set', store)).toBe('CURRENT DB MISSING');
    store.hintFms('CURRENT DB MISSING');
    store.hintFms('POS INIT MISSING');
    const hints = store.getSnapshot().fms.msgs.filter((m) => m.hint);
    expect(hints.map((m) => m.text)).toEqual(['POS INIT MISSING']);
  });
});
