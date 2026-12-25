// The avionics behind the cockpit poster's live displays (epsLimits/LiveDisplays.js): both PFDs
// and the FMS's CDU, as the Instrument Sim's FMS tab has them on deck (bi/BiFms.js). The aircraft
// is parked at Navy Corpus and never moves; the FMS is as it is found before a flight (NATOPS
// §20.3.2.3) and its clock runs by the wall's.
//
// One aircraft, one FMS, one pair of NAV radios and one weather radar (a mode selected on either
// DCP shows on both PFDs, as the Before Takeoff radar test has both seats watch one test), and
// for each PFD its own menus, format and references. The flight guidance panel works the flight
// guidance (bi/fgs.js) of an aircraft that stays where it is: its modes show on both PFDs.
//
// The store has the engine store's face (`subscribe`, `getSnapshot`); its clock runs only while
// something is subscribed.

import { TURB_SECONDS, avInit, avRead, avReduce } from '../bi/avionics';
import { fgsInit, fgsPress, fgsStep } from '../bi/fgs';
import { NAV_IAS } from '../bi/navTask';
import { tasOf } from '../bi/biModel';
import { fmsHint, fmsKey, fmsStep, setRnavPlates } from '../bi/fms';
import { RADAR_TEST_SECONDS, radarSetUp } from './t44cAvionicsChecks';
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

// The parked aircraft as the flight guidance times it: its clock runs, so an annunciation that
// flashes for a few seconds stops.
export const deckNow = (st) => ({ ...st.s, t: st.s.t + st.t });

// What the flight guidance flies by: the bugs, and the pilot's NAV source as NAV and APPR read it
// (bi/BiFms.js navFor).
export function deckBugs(st) {
  const av = st.av.pilot;
  const a = st.s;
  const r = avRead(av, a, st.crs1, 0, 0, 0, { frame: FMS_FRAME }, null).nav;
  const freq = av.source === 'TCN' ? av.tacan : av.source === 'VOR2' ? av.nav2.active : av.nav1.active;
  const nav = av.source === 'FMS' ? { ...r, hdg: a.hdg } : { ...r, key: `${av.source}:${freq}`, crs: st.crs1, hdg: a.hdg };
  return { hdg: st.hdg, alt: st.alt, spd: st.spd, nav, vnav: null };
}

export function createAvionicsStore({ now = () => Date.now() } = {}) {
  const begin = () => {
    const b = beginOf({ deck: true });
    const hdg = Math.round(b.s0.hdg);
    // The knobs: both courses and the heading bug on the runway's heading, as the aircraft sits.
    return { s: b.s0, alt: b.alt, hdg, crs1: hdg, crs2: hdg, spd: NAV_IAS, fd2: true, altQuiet: true, marks: {}, t: 0, fms: b.fms, fgs: fgsInit(), av: { pilot: avInit(AV), copilot: avInit(AV) } };
  };
  let st = begin();
  let t0 = now();
  const listeners = new Set();
  let timer = null;
  let turb = null;
  let test = null;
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
    const fgs = fgsStep(st.fgs, deckNow({ ...st, t }), deckBugs(st), false, 1);
    emit(withFms({ ...st, t, fgs }, fmsStep(st.fms, deckCtx({ ...st, t }), 1)));
  };
  // The radar test, set up as the checklist has it, is marked the moment its second pattern
  // starts to sweep; taken out of test before then, it is not.
  const watchTest = () => {
    const testing = !st.marks.radar && !radarSetUp(st);
    if (testing && !test) {
      test = setTimeout(() => {
        test = null;
        if (!radarSetUp(st)) emit({ ...st, marks: { ...st.marks, radar: true } });
      }, RADAR_TEST_SECONDS * 1000);
    }
    if (!testing && test) { clearTimeout(test); test = null; }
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
      const was = st.av[side];
      // What the checks remember (t44cAvionicsChecks.js) is the pilot's side only.
      const picked = side === 'pilot' && ['source', 'preset', 'brg1', 'brg2'].some((k) => mine[k] !== was[k]);
      const refs = side === 'pilot' && mine.refs !== was.refs;
      emit({ ...st, marks: picked || refs ? { ...st.marks, ...(picked ? { sources: true } : {}), ...(refs ? { refs: true } : {}) } : st.marks, av: { [side]: mine, [other]: theirs } });
      watchTurb();
      watchTest();
    },
    // A button, the pitch wheel or a knob's push on the flight guidance panel (bi/Fgp.js).
    fgs(id, by) {
      if (id === 'SYNC') { emit({ ...st, hdg: Math.round(st.s.hdg), marks: { ...st.marks, turned: { ...st.marks.turned, hdg: true } } }); return; }
      // The copilot's FD button takes the bars off the copilot's PFD and puts them back.
      if (id === 'FD2') { emit({ ...st, fd2: !st.fd2 }); return; }
      const b = deckBugs(st);
      const s = deckNow(st);
      emit({ ...st, fgs: fgsStep(fgsPress(st.fgs, id, s, by, b.alt, b.nav), s, b, false) });
    },
    // A knob of the flight guidance panel turned a click: the courses and the heading bug a
    // degree, the speed a knot, the altitude preselect 100 feet.
    turn(name, by) {
      const way = by > 0 ? 1 : -1;
      st = { ...st, marks: { ...st.marks, turned: { ...st.marks.turned, [name]: true } } };
      if (name === 'alt') {
        const alt = Math.max(0, Math.min(31000, st.alt + way * 100));
        // Turning the ALT knob cancels the altitude alert, as its PUSH CANCEL does (NATOPS
        // §20.5.1.1.1 item 10): the preselect stops flashing.
        const next = { ...st, alt, altQuiet: true };
        const b = deckBugs(next);
        const s = deckNow(st);
        emit({ ...next, fgs: fgsStep(fgsPress(st.fgs, 'PRESELECT', s, 0, b.alt, b.nav), s, b, false) });
      } else if (name === 'spd') emit({ ...st, spd: Math.max(60, Math.min(250, st.spd + way)) });
      else emit({ ...st, [name]: (st[name] + way + 360) % 360 });
    },
    // The AP/YD disconnect on the control wheel: the autopilot and yaw damper off, the bar left up.
    wheel() {
      if (st.fgs.ap) this.fgs('AP');
      if (st.fgs.yd) this.fgs('YD');
    },
    // A checklist step opened: what the checks remember starts again (t44cAvionicsChecks.js).
    clearMarks() {
      if (Object.keys(st.marks).length) emit({ ...st, marks: {} });
      if (test) { clearTimeout(test); test = null; }
      watchTest();
    },
    // Hint, for a step worked on the FMS: what is missing, as a message on the CDU.
    hintFms(text) {
      if (text || st.fms.msgs.some((m) => m.hint)) emit({ ...st, fms: fmsHint(st.fms, text) });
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
      if (test) clearTimeout(test);
      test = null;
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
