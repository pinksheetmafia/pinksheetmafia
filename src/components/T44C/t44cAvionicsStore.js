// The avionics behind the cockpit poster's live displays (epsLimits/LiveDisplays.js): both PFDs
// and the FMS's CDU, as the Instrument Sim's FMS tab has them on deck (bi/BiFms.js). The aircraft
// is parked at Navy Corpus and never moves; the FMS is as it is found before a flight (NATOPS
// §20.3.2.3) and its clock runs by the wall's.
//
// One aircraft, one FMS, one pair of NAV radios and one weather radar (a mode selected on either
// DCP shows on both PFDs, as the Before Takeoff radar test has both seats watch one test), and
// for each PFD its own menus, format and references.
//
// The store has the engine store's face (`subscribe`, `getSnapshot`); its clock runs only while
// something is subscribed.

import { TURB_SECONDS, avInit, avReduce } from '../bi/avionics';
import { tasOf } from '../bi/biModel';
import { fmsKey, fmsStep, setRnavPlates } from '../bi/fms';
import { FMS_FRAME, beginOf } from '../bi/fmsStarts';
import { rnavPlateOf } from '../bi/plates';

setRnavPlates((key) => !!rnavPlateOf(key));

export const SIDES = ['pilot', 'copilot'];
const AV = { fms: true, source: 'VOR1', preset: 'FMS', brg1: 'VOR1' };
// Both engines at idle, pounds an hour (bi/BiFms.js fuelFlowOf at no torque).
const IDLE_FLOW = 260;

// What the FMS knows of the parked aircraft `st.s`, `st.t` seconds on.
export function deckCtx(st) {
  const a = st.s;
  const tas = tasOf(a.ias, a.alt);
  return {
    f: FMS_FRAME, ac: { ...a, t: a.t + st.t }, gs: tas, track: a.hdg, tas, onGround: true,
    pre: st.alt, vert: null, wind: null, fuelFlow: IDLE_FLOW,
    radios: { nav1: st.av.pilot.nav1.active, nav2: st.av.pilot.nav2.active },
  };
}

export function createAvionicsStore({ now = () => Date.now() } = {}) {
  const begin = () => {
    const b = beginOf({ deck: true });
    return { s: b.s0, alt: b.alt, t: 0, fms: b.fms, av: { pilot: avInit(AV), copilot: avInit(AV) } };
  };
  let st = begin();
  let t0 = now();
  const listeners = new Set();
  let timer = null;
  let turb = null;
  const emit = (next) => {
    if (next === st) return;
    st = next;
    listeners.forEach((fn) => fn());
  };
  // What the TUNE page sends goes to the radios, which both PFDs read.
  const withFms = (cur, fms) => {
    if (!fms.out.length) return { ...cur, fms };
    let av = cur.av;
    fms.out.forEach((o) => {
      const tune = { type: 'tune', radio: o.type, field: 'active', value: o.freq };
      av = { pilot: avReduce(av.pilot, tune), copilot: avReduce(av.copilot, tune) };
    });
    return { ...cur, av, fms: { ...fms, out: [] } };
  };
  const tick = () => {
    const t = st.t + 1;
    emit(withFms({ ...st, t }, fmsStep(st.fms, deckCtx({ ...st, t }), 1)));
  };
  // TURB alone goes back to WX+T (NATOPS §20.3.1.1.1 item 7f).
  const watchTurb = () => {
    const on = st.av.pilot.radar.mode === 'TURB';
    if (on && !turb) turb = setTimeout(() => { turb = null; dispatchBoth({ type: 'radar', op: 'turbOut' }); }, TURB_SECONDS * 1000);
    if (!on && turb) { clearTimeout(turb); turb = null; }
  };
  function dispatchBoth(action) {
    emit({ ...st, av: { pilot: avReduce(st.av.pilot, action), copilot: avReduce(st.av.copilot, action) } });
  }
  return {
    subscribe(fn) {
      listeners.add(fn);
      if (!timer) timer = setInterval(tick, 1000);
      return () => {
        listeners.delete(fn);
        if (!listeners.size && timer) { clearInterval(timer); timer = null; }
      };
    },
    getSnapshot: () => st,
    // Seconds since the store began, for the PFDs' elapsed time.
    clock: () => (now() - t0) / 1000,
    // A key of the CDU.
    key(k) {
      emit(withFms(st, fmsKey(st.fms, k, deckCtx(st))));
    },
    // A line select key or a DCP control of one PFD (bi/avionics.js avReduce's actions). The
    // radios and the radar are the aircraft's, so the other PFD takes them too.
    av(side, action) {
      const other = side === 'pilot' ? 'copilot' : 'pilot';
      const mine = avReduce(st.av[side], action.type === 'key' ? { ...action, t: (now() - t0) / 1000 } : action);
      if (mine === st.av[side]) return;
      const theirs = { ...st.av[other], radar: mine.radar, nav1: mine.nav1, nav2: mine.nav2, tacan: mine.tacan };
      emit({ ...st, av: { [side]: mine, [other]: theirs } });
      watchTurb();
    },
    // The elapsed time of one PFD, started or stopped (its ET key).
    et(side) {
      this.av(side, { type: 'et', op: 'toggle', t: (now() - t0) / 1000 });
    },
    reset() {
      t0 = now();
      emit(begin());
      watchTurb();
    },
    dispose() {
      if (timer) clearInterval(timer);
      if (turb) clearTimeout(turb);
      timer = null;
      turb = null;
      listeners.clear();
    },
  };
}

// The page's one store: the poster's panels are drawn by several components, and a tab changed
// keeps the FMS as it was left.
let shared = null;
export const sharedAvionics = () => {
  if (!shared) shared = createAvionicsStore();
  return shared;
};
