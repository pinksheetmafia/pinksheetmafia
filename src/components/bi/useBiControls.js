import { useCallback, useEffect, useRef, useState } from 'react';
import { LIMITS, NO_ATTITUDE_LIMITS, NO_DRIFT, altHold, calm, clamp, driftOn, drifted, hdgHold, missOf, step, stepFrom } from './biModel';

// The cockpit's controls, shared by the BI patterns and the navigation tasks and approaches: the
// torque, AOB and nose buttons and keys, a press's miss and the random drift, a held key running a
// setting on, and the clock that flies the aircraft. What a page does besides is its own: `onPress`
// hears every setting pressed (key, value aimed for), `onTick` every step flown (the live record and
// the aircraft before the step), and may change `live.current.s`.

// Not buttons: the space bar pauses even just after a button was clicked, rather than pressing it
// again. Enter still presses one.
const isField = (el) => /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'checkbox';

// The keyboard's presses of those buttons.
const KEYS = {
  w: ['nose', 1], s: ['nose', -1], a: ['bank', -1], d: ['bank', 1], arrowup: ['torque', 1], arrowdown: ['torque', -1],
};
// A key held down: after a tap's worth of time the setting runs on at these rates,
// and on release it goes on to the next increment.
const HOLD_AFTER = 250; // ms
const HOLD_RATE = { torque: 600, bank: 25, nose: 4 }; // a second (the user's)

// What the buttons are set to at the start.
export const startSet = (s) => ({ torque: s.torque, bank: s.bank, nose: s.nose, config: false, flaps: 0, gear: false });

// `guide`, where a page has the flight guidance (fgs.js): called each step with the aircraft and dt,
// it returns the autopilot's { bank, nose } while engaged, else null. While `locked` (the autopilot
// engaged) the AOB and nose buttons and keys do nothing (the page greys them), and when it lets go they are left where the
// aircraft is.
const GUIDE_STEP = 0.1; // seconds

export default function useBiControls({ start, single, drift, limits = true, tune, speed, wind = null, holds = null, guide = null, locked = false, onLocked, onPress, onTick }) {
  const [s, setS] = useState(start);
  const [set, setSet] = useState(() => startSet(start));
  // What was aimed for, which is what the panel reads. `set` is what the press came to.
  const [aim, setAim] = useState(set);
  const [playing, setPlaying] = useState(false);
  const live = useRef({ s, set, drift: NO_DRIFT });

  live.current.speed = speed;
  live.current.single = single;
  live.current.drifting = drift;
  live.current.limits = limits ? LIMITS : NO_ATTITUDE_LIMITS;
  live.current.tune = tune;
  live.current.wind = wind;
  live.current.holds = holds;
  live.current.guide = guide;
  live.current.locked = locked;
  live.current.onLocked = onLocked;
  live.current.onPress = onPress;
  live.current.onTick = onTick;

  useEffect(() => {
    if (!playing) return undefined;
    // One step of the flight: the drift, the helpers or the autopilot, then the aircraft.
    const fly = (v, dt) => {
      v.drift = v.drifting ? driftOn(v.drift, dt, Math.random, v.tune) : NO_DRIFT;
      // The helpers fly the nose and the bank in place of the buttons while they are on.
      let flown = v.set;
      if (v.holds && v.holds.alt != null) flown = { ...flown, nose: altHold(v.s, v.holds.alt, v.single) };
      if (v.holds && v.holds.hdg != null) flown = { ...flown, bank: hdgHold(v.s, v.holds.hdg) };
      const ap = v.guide ? v.guide(v.s, dt) : null;
      if (ap) flown = { ...flown, bank: ap.bank, nose: ap.nose };
      else if (v.flying) {
        // The autopilot let go: the buttons take over where it left the aircraft.
        v.set = { ...v.set, bank: Math.round(v.s.bank / 5) * 5, nose: Math.round(v.s.nose * 2) / 2 };
        flown = v.set;
        setSet(v.set);
        setAim((old) => ({ ...old, bank: v.set.bank, nose: v.set.nose }));
      }
      v.flying = !!ap;
      // The autopilot flies out the random drift at once (the user: that is what it is for); only
      // the torque, which stays the pilot's, still drifts.
      if (ap) {
        v.drift = calm(calm(v.drift, 'bank', v.tune), 'nose', v.tune);
        v.s = step(v.s, { ...drifted(flown, v.drift), bank: ap.bank, nose: ap.nose }, dt, v.single, v.wind, v.limits !== LIMITS);
      } else v.s = step(v.s, drifted(flown, v.drift), dt, v.single, v.wind, v.limits !== LIMITS);
    };
    let raf;
    let last = performance.now();
    const tick = (now) => {
      const v = live.current;
      const dt = (Math.max(0, Math.min(250, now - last)) / 1000) * v.speed;
      const from = v.s;
      // Under the flight guidance the frame is flown in steps of at most a tenth of a second, so
      // the autopilot's command follows the aircraft at any clock speed (one command held for a
      // whole frame at 10x flew in jerks).
      const n = v.guide ? Math.max(1, Math.ceil(dt / GUIDE_STEP)) : 1;
      for (let i = 0; i < n; i += 1) fly(v, dt / n);
      last = now;
      if (v.onTick) v.onTick(v, from, dt);
      setS(v.s);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  useEffect(() => {
    const held = {};
    const run = (name) => {
      const h = held[name];
      if (!h) return;
      const t = performance.now();
      if (t - h.start > HOLD_AFTER) {
        h.moved = true;
        live.current.slide(h.key, h.way, (HOLD_RATE[h.key] * (t - h.last)) / 1000);
      }
      h.last = Math.max(t, h.start + HOLD_AFTER);
      h.raf = requestAnimationFrame(() => run(name));
    };
    const release = (name) => {
      const h = held[name];
      if (!h) return;
      cancelAnimationFrame(h.raf);
      delete held[name];
      if (h.moved) live.current.nudge(h.key, h.way);
    };
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isField(e.target)) return;
      const name = e.key.toLowerCase();
      const key = KEYS[name];
      if (e.key !== ' ' && !key) return;
      e.preventDefault();
      if (e.repeat || held[name]) return;
      if (!key) { setPlaying((p) => !p); return; }
      live.current.nudge(...key);
      const t = performance.now();
      held[name] = { key: key[0], way: key[1], start: t, last: t, moved: false };
      run(name);
    };
    const onUp = (e) => release(e.key.toLowerCase());
    const all = () => Object.keys(held).forEach(release);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', all);
    return () => {
      all();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', all);
    };
  }, []);

  const has = (key) => live.current.set[key] + live.current.drift.off[key];
  const press = (key, want) => {
    const v = live.current;
    const to = clamp(want, v.limits[key]);
    const got = v.drifting ? clamp(to + missOf(key, to - has(key), Math.random, v.tune), v.limits[key]) : to;
    v.drift = calm(v.drift, key, v.tune);
    v.set = { ...v.set, [key]: got };
    setSet(v.set);
    setAim((old) => ({ ...old, [key]: to }));
    if (v.onPress) v.onPress(key, to);
    return to;
  };
  // While the autopilot flies, the AOB and nose keys go to the page instead (`onLocked(key, way)`: the
  // heading bug and the pitch wheel), a step a tap.
  const nudge = (key, way) => {
    const v = live.current;
    if (v.locked && key !== 'torque') {
      if (v.onLocked) v.onLocked(key, way);
      return null;
    }
    return press(key, stepFrom(key, has(key), way));
  };
  live.current.nudge = nudge;
  // A held key runs the setting on smoothly, with no miss; the panel shows where letting go now leaves it.
  live.current.slide = (key, way, by) => {
    const v = live.current;
    // Held, they run on: a step each whole unit the slide covers (25 degrees of heading or four
    // clicks of the wheel a second).
    if (v.locked && key !== 'torque') {
      const acc = (v.lockAcc || 0) + by;
      const n = Math.floor(acc);
      v.lockAcc = acc - n;
      for (let i = 0; i < n; i += 1) if (v.onLocked) v.onLocked(key, way);
      return;
    }
    const to = clamp(v.set[key] + way * by, v.limits[key]);
    v.set = { ...v.set, [key]: to };
    setSet(v.set);
    // The aircraft keeps pace with the held key (it is faster than the aircraft's own response), so
    // what it shows on release is no more than one increment short of where it goes.
    const goal = to + v.drift.off[key];
    const now = v.s[key];
    const moved = way * (goal - now) > 0 ? now + way * Math.min(by, way * (goal - now)) : now;
    v.s = { ...v.s, [key]: moved };
    setS(v.s);
    setAim((old) => ({ ...old, [key]: clamp(stepFrom(key, to + v.drift.off[key], way), v.limits[key]) }));
  };

  // The aircraft and the buttons put somewhere at once (a restart, a jump, an unusual attitude).
  const put = useCallback((s1, set1 = startSet(s1), aim1 = set1) => {
    live.current.s = s1;
    live.current.set = set1;
    live.current.drift = NO_DRIFT;
    setS(s1);
    setSet(set1);
    setAim(aim1);
  }, []);
  // A setting changed without a press (the flaps, the gear, the drift turned off).
  const change = useCallback((patch, aimed = false) => {
    live.current.set = { ...live.current.set, ...patch };
    setSet(live.current.set);
    if (aimed) setAim((old) => ({ ...old, ...patch }));
  }, []);

  const norm180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
  // The limits ticked back on bring the bank and nose back inside them.
  useEffect(() => {
    if (!limits) return;
    const v = live.current;
    // A bank rolled round past 180 is read the short way first.
    const inside = (bank) => clamp(norm180(bank), LIMITS.bank);
    if (norm180(v.s.bank) !== v.s.bank) {
      v.s = { ...v.s, bank: norm180(v.s.bank) };
      setS(v.s);
    }
    const back = { bank: inside(v.set.bank), nose: clamp(v.set.nose, LIMITS.nose), torque: clamp(v.set.torque, LIMITS.torque) };
    if (back.bank === v.set.bank && back.nose === v.set.nose && back.torque === v.set.torque) return;
    v.set = { ...v.set, ...back };
    setSet(v.set);
    setAim((old) => ({ ...old, bank: inside(old.bank), nose: clamp(old.nose, LIMITS.nose), torque: clamp(old.torque, LIMITS.torque) }));
  }, [limits]);

  return { live, s, setS, set, aim, playing, setPlaying, press, nudge, put, change };
}
