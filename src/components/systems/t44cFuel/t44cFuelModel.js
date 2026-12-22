// The T-44C's fuel system as a model: pure, no React, tested in t44cFuelModel.test.js.
// NATOPS draws and describes one side (Figure 2.9-1); the right is identical but for the
// crossfeed valve, which is in the left system. The model keeps both sides, `L` and `R`,
// joined only by the crossfeed valve. Every function that reads one side takes its key last
// and reads the left without one.
//
// Sources: NATOPS §2.9 (Fuel System), Figure 2.10-1 (DC Electrical System, the fuel buses),
// Figure 15.13-1 (Generator Failure With Current Limiter Failure Inoperative Equipment),
// §15.10 (Fuel System Failure) and the P-564 Systems Course handout, Ch. 5.

// ── Published figures ──
export const NACELLE_GAL = 61;                    // §2.9
export const WING_TANKS_GAL = [40, 25, 23, 44];   // Figure 2.9-1: three outboard, center section
export const WING_GAL = 132;                      // §2.9: four interconnected wing tanks
export const FLOAT_ON_GAL = 42;                   // §2.9: transfer starts
export const FLOAT_OFF_GAL = 51;                  // §2.9: transfer stops
export const FLOAT_UPPER_GAL = 59;                // §2.9: upper level float switch
export const TRAPPED_GAL = 28;                    // §2.9: center section fuel that will not gravity feed
// Ch. 3: each system's tanks hold 193 gallons, of which 192 are usable.
// ESTIMATE: the unusable gallon is kept in the center section tank, below the transfer pump.
export const UNUSABLE_GAL = 1;
export const GRAVITY_AT = 3 / 8;                  // §2.9: nacelle "approximately three-eighths full"
export const NO_TRANSFER_DELAY_S = 30;            // §2.9.4
export const TRANSFER_PPH = 500;                  // Figure 2.9-1 note: each transfer pump's rating
export const BOOST_PSI = 30;                      // §2.9.6.1: nominal boost pressure
export const LOW_PSI = 5;                         // §2.9.6.1: where the pressure relay acts
export const LB_PER_GAL = 6.7;                    // Figure 3.2-1 (Fuel Reference)

// ── The site's own, for the display ──
// ESTIMATE: fuel flow of one engine in cruise, pounds per hour.
export const ENGINE_PPH = 300;
// ESTIMATE: how fast the page runs. One second on the page is two minutes of flight.
export const TIME_SCALE = 120;
// The 30-second delay is counted down on the page in its own published seconds, ten to a
// second, so it can be read: at TIME_SCALE it would pass in a quarter of a second.
export const DELAY_SCALE = 10;
// ESTIMATE: how long the FUEL PRESSURE light shows before auto crossfeed puts it out, in
// seconds on the page. NATOPS says only "momentary" (§2.9.5).
export const PRESS_FLASH_S = 0.9;

export const GRAVITY_GAL = NACELLE_GAL * GRAVITY_AT;

const side = () => ({
  nacelle: NACELLE_GAL,
  wing: WING_GAL,
  xfer: 'auto',          // TRANSFER PUMP switch: 'override' | 'auto' | 'off'
  boost: true,           // BOOST PUMP switch: ON
  boostFail: false,
  xferFail: false,
  bus: true,             // its fuel bus has power
  cycle: false,          // AUTO: the float switches are calling for the pump
  dry: 0,                // published seconds the transfer line has been without pressure
  noTransfer: false,     // the 30 seconds ran out: pump stopped, light on
  flash: 0,              // seconds left of the momentary FUEL PRESSURE light
});

export function initial() {
  return {
    L: side(),
    R: side(),
    crossfeed: 'auto',     // CROSSFEED switch: 'open' | 'auto' | 'closed'
    autoOpen: false,       // AUTO: a pressure relay has opened the crossfeed valve
  };
}

export const SIDES = ['L', 'R'];
export const other = (k) => (k === 'L' ? 'R' : 'L');

// The No. 1 fuel bus is fed from the left main bus and the No. 2 from the right
// (Figure 2.10-1 Sheet 1). A generator failure with the same-side current limiter failed
// leaves that side's fuel bus dead (Figure 15.13-1).
export const fuelBus = (s, k = 'L') => s[k].bus;

// A boost pump is fed by its fuel bus and by the hot battery bus (§2.9.5), so it runs on
// with the fuel bus lost.
export const boostRunning = (s, k = 'L') => s[k].boost && !s[k].boostFail;

// What the float switches and the TRANSFER PUMP switch ask of the pump.
const commanded = (t) => t.xfer === 'override' || (t.xfer === 'auto' && t.cycle);

// A transfer pump is on its fuel bus alone (Figure 2.10-1 Sheet 4).
export const transferRunning = (s, k = 'L') => {
  const t = s[k];
  return commanded(t) && t.bus && !t.xferFail && !(t.xfer === 'auto' && t.noTransfer);
};

// Fuel is moving up the transfer line.
export const transferring = (s, k = 'L') => transferRunning(s, k) && s[k].wing > UNUSABLE_GAL;

// The one crossfeed valve, in the left system, is fed by the No. 1 fuel bus and by the hot
// battery bus (§2.9.6): it opens with the switch at OPEN whatever the pressure sensing does
// (§2.9.6.1).
export const crossfeedOpen = (s) => s.crossfeed === 'open' || (s.crossfeed === 'auto' && s.autoOpen);

// Where an engine's fuel comes from.
//   'boost'     its own boost pump
//   'crossfeed' the other system's boost pump, through the crossfeed valve
//   'suction'   the engine-driven pump alone (suction lift)
export const feed = (s, k = 'L') => (
  boostRunning(s, k) ? 'boost'
    : crossfeedOpen(s) && boostRunning(s, other(k)) ? 'crossfeed'
      : 'suction');

// The pressure in the line to the engine.
export const linePsi = (s, k = 'L') => (feed(s, k) === 'suction' ? 0 : BOOST_PSI);

// The side whose nacelle tank an engine is drawing from.
export const source = (s, k = 'L') => (feed(s, k) === 'crossfeed' ? other(k) : k);

export const flameout = (s, k = 'L') => s[source(s, k)].nacelle <= 0;

// Wing fuel reaching the nacelle tank by gravity: the port opens at three-eighths full, and
// the last 28 gallons of the center section tank stay where they are (§2.9).
export const gravityFeeding = (s, k = 'L') =>
  !transferring(s, k) && s[k].nacelle <= GRAVITY_GAL && s[k].wing > TRAPPED_GAL;

// ── The lights ──
// LH / RH FUEL PRESSURE (red): the pressure relay, on its fuel bus alone. With the bus lost
// the light does not illuminate and no signal goes to the crossfeed valve (§2.9.6.1).
export const fuelPressureLight = (s, k = 'L') =>
  s[k].bus && (linePsi(s, k) <= LOW_PSI || s[k].flash > 0);

// FUEL CROSSFEED (yellow): the circuit that opens the valve lights it (§2.9.6.2), and the
// light is on the hot battery bus (Figure 2.10-1 Sheet 5).
export const crossfeedLight = (s) => crossfeedOpen(s);

// LH / RH NO FUEL TRANSFER (red): through the transfer pump's breaker on its fuel bus
// (§2.9.4.3). Out with the switch at OFF.
export const noTransferLight = (s, k = 'L') => s[k].bus && s[k].noTransfer && s[k].xfer !== 'off';

// Fuel on one side, in pounds.
export const pounds = (s, k = 'L', sel = 'total') =>
  (sel === 'nacelle' ? s[k].nacelle : s[k].nacelle + s[k].wing) * LB_PER_GAL;

// A quantity indicator, in pounds: on its fuel bus alone, so 0 with it lost
// (Figure 15.13-1: "LH fuel will indicate 0 lbs").
export const gauge = (s, sel = 'total', k = 'L') => (s[k].bus ? pounds(s, k, sel) : 0);

// The fuel split: left total less right total, in pounds.
export const split = (s) => pounds(s, 'L') - pounds(s, 'R');

// Seconds of the 30 still to run, while it is running; null otherwise.
export const delayLeft = (s, k = 'L') =>
  (s[k].dry > 0 && !s[k].noTransfer ? Math.max(0, NO_TRANSFER_DELAY_S - s[k].dry) : null);

// ── Switches and faults ──
// `change` holds one side's keys (that side is `k`) and, with them or alone, `crossfeed`.
export function set(s, change, k = 'L') {
  const { crossfeed, ...mine } = change;
  const was = s[k];
  const t = { ...was, ...mine };
  // OFF puts the NO FUEL TRANSFER light out; OVERRIDE resets the pressure switch
  // (P-564 §509), so the 30 seconds start again.
  if (t.xfer !== was.xfer && t.xfer !== 'auto') { t.noTransfer = false; t.dry = 0; }
  if (t.xfer !== was.xfer && t.xfer === 'off') t.cycle = false;
  const n = { ...s, [k]: t };
  if (crossfeed) n.crossfeed = crossfeed;
  // Leaving AUTO resets the automatic crossfeed (Figure 12.2-1: "reset crossfeed valve to
  // the AUTO position").
  if (n.crossfeed !== 'auto') {
    n.autoOpen = false;
    n.L = { ...n.L, flash: 0 };
    n.R = { ...n.R, flash: 0 };
  }
  return settle(n);
}

// Fills one side again.
export const refuel = (s, k = 'L') =>
  settle({ ...s, [k]: { ...s[k], nacelle: NACELLE_GAL, wing: WING_GAL, dry: 0, noTransfer: false, cycle: false } });

// What follows at once from a state, with no time passing.
function settle(s) {
  const n = { ...s };
  for (const k of SIDES) {
    const t = { ...n[k] };
    // The float switches, AUTO only.
    if (t.xfer === 'auto') {
      if (t.nacelle <= FLOAT_ON_GAL) t.cycle = true;
      if (t.nacelle >= FLOAT_OFF_GAL) t.cycle = false;
    }
    n[k] = t;
  }
  // The pressure relays: each needs its fuel bus to see the drop and to signal the valve.
  if (n.crossfeed === 'auto' && !n.autoOpen) {
    for (const k of SIDES) {
      if (n[k].bus && !boostRunning(n, k)) {
        n.autoOpen = true;
        n[k] = { ...n[k], flash: PRESS_FLASH_S };
      }
    }
  }
  return n;
}

// dt in seconds on the page; pph is each engine's fuel flow.
export function step(s0, dt, pph = ENGINE_PPH) {
  const s = settle(s0);
  const hours = (dt * TIME_SCALE) / 3600;
  const n = { ...s, L: { ...s.L }, R: { ...s.R } };

  // Each engine's draw, off the nacelle tank that is feeding it.
  for (const k of SIDES) {
    const from = source(s, k);
    if (s[from].nacelle > 0) n[from].nacelle = Math.max(0, n[from].nacelle - (pph * hours) / LB_PER_GAL);
  }

  for (const k of SIDES) {
    const was = s[k];
    const t = n[k];
    // Transfer. Past full, the overfill goes back to the wing through the vent line, so the
    // wing loses only what stays in the nacelle tank.
    if (transferring(s, k)) {
      const pumped = Math.min(was.wing - UNUSABLE_GAL, (TRANSFER_PPH * hours) / LB_PER_GAL);
      const kept = Math.min(pumped, NACELLE_GAL - t.nacelle);
      t.nacelle += kept;
      t.wing = was.wing - kept;
    } else if (gravityFeeding(s, k)) {
      const g = Math.min(was.wing - TRAPPED_GAL, GRAVITY_GAL - t.nacelle);
      if (g > 0) { t.nacelle += g; t.wing = was.wing - g; }
    }

    // The pressure switch in the transfer line: the pump told to run and no pressure for 30
    // seconds stops the pump and lights the light.
    const told = commanded(was) && was.bus;
    if (told && !transferring(s, k) && !was.noTransfer) {
      t.dry = was.dry + dt * DELAY_SCALE;
      if (t.dry >= NO_TRANSFER_DELAY_S) t.noTransfer = true;
    } else if (!told || transferring(s, k)) {
      t.dry = 0;
      if (transferring(s, k)) t.noTransfer = false;
    }

    t.flash = Math.max(0, was.flash - dt);
  }
  return settle(n);
}
