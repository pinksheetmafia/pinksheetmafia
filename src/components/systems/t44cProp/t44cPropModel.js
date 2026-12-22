// The T-44C's propeller system as a model: pure, no React, tested in t44cPropModel.test.js.
// Both engines are kept, `L` and `R`: the autofeather's interlock and the synchrophaser each
// need the other side. Every function that reads one side takes its key last and reads the
// left without one.
//
// Sources: NATOPS §2.8 (Propellers) and Figure 2.8-1, §4.2.2 and Figure 4.3-1 (limits),
// Figure 12.2-1 (lights), §15.14 (Prop Failure); the P-564 Systems Course handout, Ch. 4,
// for the blade angles (§402, Figure 4-3) and which torque switch does what (§407).

// ── Published figures ──
export const NP_LOW = 1800;            // §2.8.3.2: normal operating range, low end
export const NP_HIGH = 2200;           // §2.8.3.2: HIGH RPM; §4.2.2: red line
export const OSG_RPM = 2288;           // §2.8.3: the overspeed governor cuts in (±40)
export const OSG_TOL = 40;
export const TOPPING_RPM = 2332;       // §2.8.3: fuel topping governor (2,200 + 6 percent)
export const REVERSE_MAX_RPM = 2100;   // §2.8.3: the pneumatic section's limit in reverse
export const TEST_RPM = [1900, 2100];  // §2.8.3.1: the overspeed governor reset for test
export const NP_DAMAGE = 2420;         // §15.14.1 warning
export const IDLE_NP = [900, 1100];    // §2.8.3.2: power levers idle, condition levers low idle
export const PUMP_PSI = [375, 400];    // Figure 2.8-1: governor pump
export const AF_N1 = 90;               // §2.8.1: power lever position, percent N1 (±2)
export const AF_ARM = 410;             // §2.8.1.1: torque switch, lb-ft (±50)
export const AF_FEATHER = 200;         // §2.8.1.1: torque switch, lb-ft (±40)
export const ALT_FEATHER_TRQ = 500;    // §15.14.3: operating engine, minimum lb-ft
export const SYNC_LIMIT = 30;          // §2.8.2: rpm either side of the governor setting
export const SYNC_RECENTER_S = 6;      // §2.8.2 note: approximately
export const N1_MAX = 101.5;           // Figure 4.3-1
export const N1_REVERSE = 86;          // Figure 4.3-1: max reverse
export const TRQ_2200 = 1315;          // Figure 4.3-1: torque limit at 2,200 rpm
// Blade angles: P-564 §402 and Figure 4-3.
export const BLADE = { feather: 87, lowStop: 15, zeroThrust: -5, reverse: -11 };

// ── The site's own, for the display ──
// A running engine by its N1, the prop on its low pitch stop: [N1, torque, Np]. The rows to
// 96 percent are the cockpit page's (T44C/t44cEngine.js RUN, from the simulator's repeater).
// ESTIMATE: the last two rows. 101.5 percent governed at 2,200 rpm reads 1,315 lb-ft, and
// the power levers full forward go past both limits (N1_FIREWALL, FIREWALL_TRQ).
const N1_FIREWALL = 103.5;
const FIREWALL_TRQ = 1440;             // lb-ft at 2,200 rpm
const RUN = [
  [52.0, 108, 973], [66.7, 217, 1328], [71.5, 287, 1460], [75.8, 334, 1578], [79.3, 396, 1700],
  [83.3, 528, 1838], [86.2, 640, 1940], [89.0, 760, 2060], [92.0, 900, 2160], [96.0, 1080, 2360],
  [N1_MAX, 1160, (TRQ_2200 * NP_HIGH) / 1160],
  [N1_FIREWALL, 1230, (FIREWALL_TRQ * NP_HIGH) / 1230],
];
const IDLE_N1 = { low: 52.0, high: 71.5 };
// A feathered prop with its engine running: approximately 200 rpm (§15.14.1 note), and with
// climb power on as high as 1,100 (§15.14.1). ESTIMATE: the rpm between the two.
const FEATHERED_NP = [200, 1100];
// ESTIMATE: a windmilling prop on its low pitch stop.
const WINDMILL_NP = 1400;
// ESTIMATE: where the overspeed governor holds with the test switch held (inside TEST_RPM).
export const TEST_HOLD_RPM = 2000;
// ESTIMATE: a torque switch resets this far above where it tripped (the cockpit page's).
const AF_RESET = 35;
// ESTIMATE: time constants, seconds. The rpm of a feathering prop falls within a few seconds,
// a little slower on the autofeather solenoid than by the lever; the blades themselves go to
// feather on the spring and counterweights (featherBlade).
const TAU = { n1: 1.6, np: 1, autofeather: 3, feather: 2, stop: 6, blade: 1.2, featherBlade: 1 };
// The power lever: 1 full forward, 0 IDLE, to -0.5 the beta range, -1 maximum reverse.
export const BETA_END = -0.5;
// The prop lever: 1 HIGH RPM down to 0 at the feathering detent, FEATHER past it.
export const FEATHER = -1;

export const SIDES = ['L', 'R'];
export const other = (k) => (k === 'L' ? 'R' : 'L');

const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
const at = (col, n1) => {
  if (n1 <= RUN[0][0]) return RUN[0][col] * Math.max(0, n1 / RUN[0][0]);
  for (let i = 1; i < RUN.length; i += 1) {
    if (n1 <= RUN[i][0]) {
      const [a, b] = [RUN[i - 1], RUN[i]];
      return a[col] + ((b[col] - a[col]) * (n1 - a[0])) / (b[0] - a[0]);
    }
  }
  return RUN[RUN.length - 1][col];
};
// What the engine gives the prop, as torque × rpm, and the rpm a prop on its low pitch stop
// turns at with it.
const power = (n1) => at(1, n1) * at(2, n1);
const freeNp = (n1) => at(2, n1);
const toward = (x, goal, tau, dt) => goal + (x - goal) * Math.exp(-dt / tau);

// The power lever position that would normally correspond to 90 percent N1.
// ESTIMATE: N1 against power lever travel. The 90 percent position comes at half travel and
// the N1 limit short of the forward stop.
export const AF_LEVER = 0.5;
const LEVER_N1 = [[0, IDLE_N1.low], [AF_LEVER, AF_N1], [0.85, N1_MAX], [1, N1_FIREWALL]];
const leverN1 = (pwr) => {
  for (let i = 1; i < LEVER_N1.length; i += 1) {
    if (pwr <= LEVER_N1[i][0]) {
      const [a, b] = [LEVER_N1[i - 1], LEVER_N1[i]];
      return a[1] + ((b[1] - a[1]) * (pwr - a[0])) / (b[0] - a[0]);
    }
  }
  return N1_FIREWALL;
};

// ESTIMATE: no two propellers are rigged alike. Each governor holds up to this many rpm under
// what its lever asks, and each low pitch stop turns its prop up to this fraction off.
const GOV_OFF = 14;
const STOP_OFF = 0.012;
const side = (rand) => ({
  govOff: rand ? -GOV_OFF * rand() : 0,
  stopOff: rand ? STOP_OFF * (2 * rand() - 1) : 0,
  pwr: 0,
  prop: 1,
  cond: 'low',
  n1: IDLE_N1.low,
  np: freeNp(IDLE_N1.low),
  torque: at(1, IDLE_N1.low),
  blade: BLADE.lowStop,
  dump: false,           // the autofeather dump valve is energized
});

// With `rand` the two propellers start a little apart; without it they are alike.
export const initial = (rand) => ({
  L: side(rand),
  R: side(rand),
  autofeather: 'off',    // 'arm' | 'off' | 'test'
  govTest: false,
  propSync: false,
  gear: 'down',
  trim: 0,               // the synchrophaser actuator's trim of the right governor, rpm
  fault: null,           // { id, side, hold? }
});

const faultOn = (s, id, k) => !!s.fault && s.fault.id === id && s.fault.side === k;

// ── Engine ──
// 'noFeather' is an engine failure whose prop does not feather: not by itself with the
// autofeather armed, and not by its prop lever (§15.14.3). ESTIMATE: no publication says what
// has failed; here the armed circuit and the lever's feathering are taken out together.
const dead = (s, k) => faultOn(s, 'engineFail', k) || faultOn(s, 'noFeather', k);
export const running = (s, k = 'L') => s[k].cond !== 'cutoff' && !dead(s, k);
// A dead engine's prop windmills in flight; on deck it runs down and the springs feather it.
// A failed engine is taken as failed in flight.
export const windmilling = (s, k = 'L') => !running(s, k) && (s.gear === 'up' || dead(s, k));

const n1Goal = (s, k) => {
  if (!running(s, k)) return 0;
  const { pwr, cond } = s[k];
  const idle = IDLE_N1[cond];
  if (pwr >= 0) return Math.max(idle, leverN1(pwr));
  if (pwr >= BETA_END) return idle;
  return Math.max(idle, lerp(IDLE_N1.low, N1_REVERSE, (BETA_END - pwr) / (1 + BETA_END)));
};

// ── Governors ──
// The rpm the prop lever asks of the primary governor. A failed linkage leaves the governor
// where the failure put it; the synchrophaser trims the right one.
export const setpoint = (s, k = 'L') => {
  const lever = faultOn(s, 'linkage', k) ? s.fault.hold : lerp(NP_LOW, NP_HIGH, s[k].prop);
  return lever + (s[k].govOff || 0) + (k === 'R' ? s.trim : 0);
};
export const overspeedLimit = (s) => (s.govTest ? TEST_HOLD_RPM : OSG_RPM);
// Where the pneumatic section of the primary governor starts to cut fuel.
export const toppingLimit = (s, k = 'L') => (s[k].pwr < 0 ? REVERSE_MAX_RPM : TOPPING_RPM);

// The prop lever in FEATHER lifts the pilot valve whatever the flyweights say, unless the
// linkage to it has failed.
const leverFeather = (s, k) => s[k].prop === FEATHER && !faultOn(s, 'linkage', k) && !faultOn(s, 'noFeather', k);
const feathering = (s, k) => leverFeather(s, k) || s[k].dump || faultOn(s, 'govFeather', k);

// Which part has the blades: 'stopped' (no oil pressure, on the springs), 'feather',
// 'beta' (the power lever, through the beta valve), 'lowpitch' (on the low pitch stop, under
// the speed asked for), 'primary', 'overspeed' or 'topping'; with the rpm and blade angle
// it is heading for.
export function govern(s, k = 'L') {
  const e = s[k];
  const run = running(s, k);
  if (!run && !windmilling(s, k)) return { mode: 'stopped', np: 0, blade: BLADE.feather, tau: TAU.stop };
  if (feathering(s, k)) {
    const np = run ? lerp(FEATHERED_NP[0], FEATHERED_NP[1], (e.n1 - IDLE_N1.low) / (N1_FIREWALL - IDLE_N1.low)) : 0;
    return { mode: 'feather', np, blade: BLADE.feather, tau: e.dump ? TAU.autofeather : TAU.feather };
  }
  const set = setpoint(s, k);
  if (!run) return { mode: 'lowpitch', np: Math.min(set, WINDMILL_NP), blade: BLADE.lowStop, tau: TAU.np };
  const free = freeNp(e.n1) * (1 + (e.stopOff || 0));
  if (e.pwr < 0) {
    const blade = e.pwr >= BETA_END
      ? lerp(BLADE.lowStop, BLADE.zeroThrust, e.pwr / BETA_END)
      : lerp(BLADE.zeroThrust, BLADE.reverse, (BETA_END - e.pwr) / (1 + BETA_END));
    const top = free >= REVERSE_MAX_RPM;
    return { mode: top ? 'topping' : 'beta', np: Math.min(free, REVERSE_MAX_RPM), blade, tau: TAU.np };
  }
  const primary = !faultOn(s, 'govOverspeed', k);
  const osg = overspeedLimit(s);
  const limit = primary ? Math.min(set, osg) : osg;
  if (free <= limit) return { mode: 'lowpitch', np: free, blade: BLADE.lowStop, tau: TAU.np };
  // ESTIMATE: how far the blades coarsen to hold the rpm (the handout's cruise is 25 to 35°).
  const blade = Math.min(40, BLADE.lowStop + 60 * (free / limit - 1));
  return { mode: primary && set <= osg ? 'primary' : 'overspeed', np: limit, blade, tau: TAU.np };
}

// What the oil is doing, for the drawing: `pressure` (the governor pump is turning), and
// where oil leaves the prop: 'primary' (pilot valve), 'overspeed', 'autofeather', or null.
// `moving` is +1 while the blades go toward feather, -1 toward low pitch, 0 held.
export function oil(s, k = 'L') {
  const g = govern(s, k);
  const e = s[k];
  const moving = Math.abs(g.blade - e.blade) < 0.4 ? 0 : Math.sign(g.blade - e.blade);
  let dump = null;
  if (e.dump) dump = 'autofeather';
  else if (g.mode === 'feather') dump = 'primary';
  else if (g.mode === 'overspeed' && moving >= 0) dump = 'overspeed';
  else if (g.mode === 'primary' && moving > 0) dump = 'primary';
  return { pressure: g.mode !== 'stopped' && e.np > 60, dump, moving, mode: g.mode };
}

// ── Autofeather ──
// The system is live with the switch at ARM and both power levers at or above the 90 percent
// position, or held at TEST, which takes the lever switches out. One engine below 410 lb-ft
// disarms the other; an armed engine below 200 lb-ft has its dump valve energized.
const afLive = (s) => s.autofeather === 'test'
  || (s.autofeather === 'arm' && !(s.fault && s.fault.id === 'noFeather') && SIDES.every((k) => s[k].pwr >= AF_LEVER));
export const armed = (s, k = 'L') => afLive(s) && s[other(k)].torque > AF_ARM;

export const lights = (s) => ({
  // Figure 12.2-1: extinguishes if either propeller autofeathers or the system is disarmed.
  autofeatherL: armed(s, 'L') && !s.L.dump && !s.R.dump,
  autofeatherR: armed(s, 'R') && !s.R.dump && !s.L.dump,
  // Landing gear extended with the prop sync system still on.
  propSync: s.propSync && s.gear === 'down',
  // Prop levers not in HIGH RPM with the landing gear handle down.
  revNotReady: s.gear === 'down' && SIDES.some((k) => s[k].prop < 1),
});

// ── Controls ──
// `control` is a side's 'pwr', 'prop' or 'cond', or 'autofeather', 'govTest', 'propSync',
// 'gear'. A power lever does not go aft of IDLE with its engine not running (§2.8.4 caution).
export function press(s, control, value, k = 'L') {
  if (control === 'pwr') {
    const v = Math.max(-1, Math.min(1, value));
    if (v < 0 && !running(s, k)) return s;
    return { ...s, [k]: { ...s[k], pwr: v } };
  }
  if (control === 'prop') {
    const v = value < 0 ? FEATHER : Math.min(1, value);
    return { ...s, [k]: { ...s[k], prop: v } };
  }
  if (control === 'cond') {
    const e = { ...s[k], cond: value };
    if (value === 'cutoff' && e.pwr < 0) e.pwr = 0;
    return { ...s, [k]: e };
  }
  return { ...s, [control]: value };
}

// Sets a fault on one side, or clears the one that is set. A failed linkage leaves the prop
// at 2,200 rpm or at its last setting (§15.14.2): `rand` picks.
export function setFault(s, id, k = 'L', rand = Math.random) {
  if (!id || faultOn(s, id, k)) return { ...s, fault: null };
  const fault = { id, side: k };
  if (id === 'linkage') fault.hold = rand() < 0.5 ? NP_HIGH : lerp(NP_LOW, NP_HIGH, Math.max(0, s[k].prop));
  const next = { ...s, fault };
  if ((id === 'engineFail' || id === 'noFeather') && s[k].pwr < 0) next[k] = { ...s[k], pwr: 0 };
  return next;
}

// ── Time ──
function advance(s, dt) {
  const next = { ...s };
  for (const k of SIDES) {
    const e = { ...s[k] };
    e.n1 = toward(e.n1, n1Goal(s, k), TAU.n1, dt);
    const g = govern({ ...s, [k]: e }, k);
    e.np = toward(e.np, g.np, g.tau, dt);
    e.blade = toward(e.blade, g.blade, g.mode === 'feather' || g.mode === 'stopped' ? TAU.featherBlade : TAU.blade, dt);
    e.torque = running(s, k) ? power(e.n1) / Math.max(e.np, 150) : toward(e.torque, 0, TAU.n1, dt);
    next[k] = e;
  }
  // The torque switches, read after both engines have moved.
  for (const k of SIDES) {
    const e = next[k];
    const dump = armed(next, k) && e.torque < AF_FEATHER + (e.dump ? AF_RESET : 0);
    if (dump !== e.dump) next[k] = { ...e, dump };
  }
  // The synchrophaser's actuator: toward the left prop's rpm while on, to centre while off.
  const rate = SYNC_LIMIT / SYNC_RECENTER_S;
  const want = s.propSync
    ? Math.max(-SYNC_LIMIT, Math.min(SYNC_LIMIT, next.L.np - (setpoint(next, 'R') - next.trim)))
    : 0;
  const d = want - s.trim;
  next.trim = Math.abs(d) <= rate * dt ? want : s.trim + Math.sign(d) * rate * dt;
  return next;
}

// Advances the clock, in twentieth-second steps so a long frame cannot jump a curve.
export function step(s, dt) {
  let n = s;
  for (let left = dt; left > 1e-9; left -= 0.05) n = advance(n, Math.min(0.05, left));
  return n;
}
