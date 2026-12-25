// The one engine the T-44C Engines diagram draws. Pure: no React, no clock of its own.
//
// The engine itself is the site's engine model (T44C/t44cEngine.js), whose start, idle and
// power curves are the sim recordings'; this file runs its right engine from cold and adds
// what the diagram needs on top: the firewall valve and the fire extinguisher, the start
// faults armed for the next start, and the faults of a running engine.
//
// Published, and used as published:
//   - Starter limit 40 seconds on (NATOPS §4.2.3).
//   - Autoignition energizes the igniters below 410 ±50 lb-ft with the switch at ARM (§2.3.2).
//   - The compressor progressive bleed valve starts to close at approximately 62 percent N1
//     and is fully closed by approximately 75 percent (§2.2.1.2); it is open at low N1 to
//     prevent compressor stall (P-564 §302).
//   - Failure of the engine-driven fuel pump results in flameout (§15.10.1).
//   - Oil pressure below 85 psi is undesirable; below 40 psi is unsafe (Figure 4.3-1 note 3).
//   - CHIP DETECT secondary indications are fluctuating or abnormal oil pressure or
//     temperature (§15.9.1).
//   - A jammed or unresponsive power lever leaves no capability to change that engine's
//     power setting (§15.3).
//   - A fire detector returns to standby after the fire is out (§2.5).
//   - The primary governor holds the rpm the prop lever selects, 1,800 to 2,200 (§2.8.3.2).
//   - The limits a power lever full forward comes to: 101.5 percent N1, 790 °C ITT, and
//     1,315 lb-ft at 2,200 rpm or 1,520 lb-ft at 1,900 (Figure 4.3-1).
//   - Aft of IDLE the power lever controls propeller pitch only through the beta range,
//     and both N1 and pitch in the REVERSE range (§2.1.4); N1 in reverse is limited to
//     86 percent (Figure 4.3-1) and the propeller to 2,100 rpm (§2.8.3).
//
// ESTIMATE, the site's own and tuned only to read plainly: every offset, rate and time
// constant in FX below, that the extinguisher puts a fire out only with the firewall
// valve closed, where on the lever the beta range ends (BETA_END), that N1 rises evenly
// through the reverse range, that full forward puts the engine exactly on its limits (MAX),
// the fuel flow there, how much faster than the recorded hand the engine answers a lever
// thrown forward (HURRY), and how fast the governor takes up a new setting (GOV_TAU).
import * as E from '../../T44C/t44cEngine';

export const SIDE = 'R';
export const STARTER_LIMIT_S = 40;
export const AUTO_IGN_TORQUE = 410;
export const BLEED_CLOSING_N1 = 62;
export const BLEED_CLOSED_N1 = 75;
export const OIL_UNDESIRABLE_PSI = 85;
export const OIL_MIN_PSI = 40;
// The power lever is a position: 0 at IDLE to 1 full forward, and aft of IDLE through the
// beta range to -1 at full REVERSE. 'set' is the power that turns the prop at 1900 rpm.
export const BETA_END = -0.5;
export const N1_REVERSE = 86;
export const NP_REVERSE = 2100;
const IDLE_N1 = 52;
export const SET_NP = 1900;
// The engine model's run table ends at 96 percent N1 (TABLE: its last row, prop free). From
// there to the lever's stop the readings run on evenly to the limits: the same power through
// a prop held at 2,200 rpm is 1,315 lb-ft, and at 1,900 rpm 1,520.
const TABLE = { n1: 96, trq: 1080, np: 2360, itt: 705, ff: 375 };
const MAX = { n1: 101.5, trq: 1315, np: 2200, itt: 790, ff: 392 };
const GEN_ITT = 45;
const past = (n1) => Math.max(0, Math.min(1, (n1 - TABLE.n1) / (MAX.n1 - TABLE.n1)));
const POWER_GAIN = (MAX.trq * MAX.np) / (TABLE.trq * TABLE.np) - 1;
// The N1 a lever position asks for; none at IDLE and through the beta range.
const n1For = (pwr) => (pwr > 0 ? IDLE_N1 + (MAX.n1 - IDLE_N1) * pwr
  : pwr >= BETA_END ? 0 : IDLE_N1 + (N1_REVERSE - IDLE_N1) * ((BETA_END - pwr) / (1 + BETA_END)));
// The engine model's rates are a hand easing the levers up. While the engine is still
// answering a lever that was moved, it runs this much faster.
const HURRY = { by: 4, for: 3, within: 0.3 };
// The prop lever: 1 at HIGH RPM down to 0 at the feathering detent, FEATHER past it.
export const FEATHER = -1;
export const NP_LOW = 1800;
export const NP_HIGH = 2200;
const GOV_TAU = 1;
export const governed = (prop) => NP_LOW + (NP_HIGH - NP_LOW) * Math.max(0, Math.min(1, prop));

// Armed for the next start: the engine model's own scenarios.
export const START_FAULTS = ['hot', 'hung', 'noLightoff', 'noFuel', 'noRotation'];
// Of a running engine.
export const RUN_FAULTS = ['flameout', 'edfp', 'fire', 'chip', 'oil', 'jam', 'bleed'];

const FX = {
  tau: 0.8,                 // how fast an indication eases in and out
  relight: { for: 2.5, itt: -260, n1: -9, trq: 0.25, ff: -35 },   // a flameout the igniters catch
  chip: { psi: -6, swing: [9, 2.3, 5, 5.1], tempRise: 14, tempOver: 60 },
  oil: { reads: 30, rate: 1.5 },
  bleed: { itt: 110, ittSwing: 25, n1: -3, n1Swing: 2.5, trq: 0.75, trqSwing: 0.12, ffSwing: 14 },
  fire: { itt: 40, ittSwing: 15, tempRise: 18, tempOver: 40, outAfter: 3 },
};

const eng = (s) => s.eng.engines[SIDE];
const setEng = (s, patch) => ({
  ...s, eng: { ...s.eng, engines: { ...s.eng.engines, [SIDE]: { ...eng(s), ...patch } } },
});
const send = (s, event) => ({ ...s, eng: E.input(s.eng, { side: SIDE, ...event }) });

const blank = () => ({
  t: 0, armed: null, faults: {}, firewall: true, ext: null, fireOut: false, fireT: 0,
  relightT: 0, pwr: 0, hurry: 0, prop: 1, gov: NP_HIGH, load: 1, ack: false, chipT: 0, oilDrop: 0,
  ov: { itt: 0, n1: 0, trq: 0, ff: 0, oilP: 0, oilT: 0 },
});

export function initial() {
  return { ...blank(), eng: E.initial('cold') };
}

// A running engine at LOW IDLE, for looking at one without the start.
export function running() {
  return { ...blank(), eng: E.initial('runup') };
}

// Whether fuel can reach the nozzles at all: the firewall valve open and the engine-driven
// pump turning it out.
const supplied = (s) => s.firewall && !s.faults.edfp;
// The scenario the engine model runs the next start on.
const scenarioFor = (s) => (supplied(s) ? s.armed || 'normal' : 'noFuel');

const burning = (s) => !!s.faults.fire && !s.fireOut;
const stalling = (s) => {
  const e = eng(s);
  return !!s.faults.bleed && e.lit && e.n1 < BLEED_CLOSED_N1;
};

// Fuel lost on a running engine: it flames out, and cannot light again until fuel is back.
const starve = (s) => setEng(s, { lit: false, scenario: 'noFuel' });

export function control(s0, c) {
  let s = s0;
  if (c.starter) {
    // The start takes whatever is armed as the starter is engaged.
    if (eng(s).starter === 'off' && c.starter !== 'off' && !eng(s).lit) s = setEng(s, { scenario: scenarioFor(s) });
    s = send(s, { starter: c.starter });
  }
  if (c.cond) {
    s = send(s, { cond: c.cond });
    // The lever keeps asking for the same N1 whatever idle the condition lever sets.
    if (n1For(s.pwr)) s = send(s, { pwr: n1For(s.pwr) });
  }
  if (c.prop !== undefined) {
    const prop = c.prop === 'fwd' ? 1 : c.prop === 'feather' || c.prop < 0 ? FEATHER : Math.min(1, c.prop);
    s = send({ ...s, prop }, { prop: prop === FEATHER ? 'feather' : 'fwd' });
  }
  if (c.autoIgn !== undefined) s = send(s, { autoIgn: c.autoIgn });
  if (c.pwr !== undefined) {
    // 'set' is eased there, as a hand would; a position is where the hand has it now.
    const eased = c.pwr === 'set' && send(s, { pwrNp: SET_NP, rate: 4 });
    const pwr = eased ? Math.min(1, eng(eased).pwrGoal) : c.pwr === 'idle' ? 0 : Math.max(-1, Math.min(1, c.pwr));
    // A jammed lever stays where it was.
    if (!s.faults.jam) {
      // Aft of IDLE: nothing but pitch through the beta range, then N1 up to its reverse limit.
      s = eased ? { ...eased, pwr } : send({ ...s, pwr, hurry: HURRY.for }, { pwr: n1For(pwr) });
    }
  }
  if (c.firewall !== undefined) {
    s = { ...s, firewall: c.firewall };
    if (!c.firewall && eng(s).lit) s = starve(s);
    else if (!eng(s).lit) s = setEng(s, { scenario: scenarioFor(s) });
  }
  // Single shot: one cylinder for each engine (NATOPS §13.2 note).
  if (c.ext && !s.ext) s = { ...s, ext: { t: s.t } };
  if (c.ack) s = { ...s, ack: true };
  return s;
}

export function toggle(s0, id) {
  let s = s0;
  if (START_FAULTS.includes(id)) {
    s = { ...s, armed: s.armed === id ? null : id };
    return eng(s).lit || eng(s).starter !== 'off' ? s : setEng(s, { scenario: scenarioFor(s) });
  }
  const on = !s.faults[id];
  s = { ...s, faults: { ...s.faults, [id]: on } };
  const e = eng(s);
  if (id === 'flameout' && on) {
    if (!e.lit) return { ...s, faults: { ...s.faults, flameout: false } };
    // Armed, the igniters are already firing below 410 lb-ft or fire as torque falls
    // through it: the engine relights. Not armed, it stays out.
    if (e.autoIgn) return { ...s, relightT: FX.relight.for };
    return setEng(s, { lit: false });
  }
  if (id === 'edfp') {
    if (on && e.lit) return starve(s);
    if (!e.lit) return setEng(s, { scenario: scenarioFor(s) });
  }
  if (id === 'fire') return { ...s, ext: null, fireOut: false, fireT: 0, ack: false };
  if (id === 'chip') return { ...s, chipT: 0, ack: false };
  if (id === 'oil' && !on) return { ...s, oilDrop: 0 };
  return s;
}

const toward = (x, target, tau, dt) => x + (target - x) * (1 - Math.exp(-dt / tau));

export function step(s0, dt) {
  const e0 = eng(s0);
  // Until N1 is there, and for a few seconds after while torque and ITT catch up with it.
  const short = !!n1For(s0.pwr) && Math.abs(n1For(s0.pwr) - e0.n1) > HURRY.within;
  const answering = e0.lit && (short || s0.hurry > 0);
  let s = { ...s0, t: s0.t + dt, hurry: short ? HURRY.for : Math.max(0, s0.hurry - dt), eng: E.step(s0.eng, dt * (answering ? HURRY.by : 1)) };
  const e = eng(s);
  const t = s.t;

  if (s.relightT > 0) {
    s.relightT = Math.max(0, s.relightT - dt);
    if (s.relightT === 0) s.faults = { ...s.faults, flameout: false };
  }
  // The extinguisher: the fire is out a few seconds after it is fired with the firewall
  // valve closed.
  if (burning(s) && s.ext && !s.firewall && t - Math.max(s.ext.t, 0) >= FX.fire.outAfter) s.fireOut = true;
  if (burning(s)) s.fireT += dt;
  if (s.faults.chip) s.chipT += dt;
  if (s.faults.oil) s.oilDrop += FX.oil.rate * dt;

  // The primary governor: the rpm the prop lever selects, taken up over a second, and the
  // same power through a prop held slower is more torque.
  if (s.prop !== FEATHER) s.gov = toward(s.gov, Math.min(governed(s.prop), s.pwr < BETA_END ? NP_REVERSE : NP_HIGH), GOV_TAU, dt);
  s.load = toward(s.load, s.prop === FEATHER ? 1 : Math.max(1, e.np / s.gov), GOV_TAU, dt);

  const goal = { itt: 0, n1: 0, trq: 0, ff: 0, oilP: 0, oilT: 0 };
  if (s.relightT > 0 && e.lit) {
    goal.itt += FX.relight.itt;
    goal.n1 += FX.relight.n1;
    goal.trq += e.trq * (FX.relight.trq - 1);
    goal.ff += FX.relight.ff;
  }
  if (s.faults.chip && e.n1 > 5) {
    const [a1, w1, a2, w2] = FX.chip.swing;
    goal.oilP += FX.chip.psi + a1 * Math.sin(t * w1) + a2 * Math.sin(t * w2);
    goal.oilT += FX.chip.tempRise * Math.min(1, s.chipT / FX.chip.tempOver);
  }
  if (s.faults.oil) goal.oilP -= Math.min(s.oilDrop, Math.max(0, e.oilP - FX.oil.reads));
  if (stalling(s)) {
    goal.itt += FX.bleed.itt + FX.bleed.ittSwing * Math.sin(t * 5);
    goal.n1 += FX.bleed.n1 + FX.bleed.n1Swing * Math.sin(t * 6);
    goal.trq += e.trq * (FX.bleed.trq - 1 + FX.bleed.trqSwing * Math.sin(t * 7));
    goal.ff += FX.bleed.ffSwing * Math.sin(t * 4);
  }
  if (burning(s)) {
    goal.itt += e.lit ? FX.fire.itt + FX.fire.ittSwing * Math.sin(t * 1.7) : 0;
    goal.oilT += FX.fire.tempRise * Math.min(1, s.fireT / FX.fire.tempOver);
  }
  const ov = {};
  for (const k of Object.keys(goal)) {
    // The swings are followed closely; a fault coming or going is eased.
    ov[k] = toward(s.ov[k], goal[k], k === 'oilP' && s.faults.oil ? 0.3 : FX.tau / 2, dt);
    if (Math.abs(ov[k]) < 1e-3 && goal[k] === 0) ov[k] = 0;
  }
  s.ov = ov;
  return s;
}

// What the gauges read: the engine's own figures and what a fault adds, unrounded.
export function readings(s) {
  const e = eng(s);
  const r = {};
  const more = past(e.n1);
  const own = {
    ...e,
    np: Math.min(e.np, s.gov),
    trq: e.trq * s.load * (1 + POWER_GAIN * more),
    // The limit is met with the generator on line: its 45 °C a load unit (the engine model's)
    // is inside the 790, not on top of it.
    itt: e.itt + (MAX.itt - TABLE.itt - GEN_ITT * (e.genG || 0)) * more,
    ff: e.ff + (MAX.ff - TABLE.ff) * more,
  };
  for (const k of ['itt', 'n1', 'trq', 'np', 'ff', 'oilP', 'oilT']) r[k] = Math.max(0, own[k] + (s.ov[k] || 0));
  return r;
}

// How far open the compressor bleed valve is, 1 open to 0 closed.
export function bleedOpen(s) {
  if (s.faults.bleed) return 0;
  const n1 = eng(s).n1;
  return Math.max(0, Math.min(1, (BLEED_CLOSED_N1 - n1) / (BLEED_CLOSED_N1 - BLEED_CLOSING_N1)));
}

export function view(s) {
  const e = eng(s);
  const r = readings(s);
  const lit = E.lights(s.eng);
  const fire = burning(s);
  const chip = !!s.faults.chip;
  const ignInd = lit.includes('RH IGN IND') || (s.relightT > 0 && e.lit);
  const fuelOn = e.cond !== 'cutoff' && supplied(s) && e.scenario !== 'noFuel';
  return {
    ...r,
    lit: e.lit,
    starter: e.starter,
    starterT: e.starter === 'off' ? 0 : e.starterT,
    cond: e.cond,
    prop: s.prop,
    pwr: s.pwr,
    autoIgn: !!e.autoIgn,
    turning: e.n1 > 0.5,
    fuelOn,
    // Fuel as far as the start control unit: the pump turning, the firewall valve open.
    fuelToScu: supplied(s) && e.n1 > 0.5,
    igniters: ignInd,
    bleed: bleedOpen(s),
    stalling: stalling(s),
    fire,
    firewall: s.firewall,
    extFired: !!s.ext,
    armed: s.armed,
    faults: s.faults,
    relighting: s.relightT > 0,
    lights: {
      ignInd,
      autoArmed: lit.includes('RH AUTO IGNITION ARMED') && !(s.relightT > 0),
      fire,
      fireExt: fire,
      chip,
      // FAULT WARNING flashes with a red light until it is pressed (NATOPS §2.5, §2.4.3).
      faultWarn: (fire || chip) && !s.ack,
    },
  };
}
