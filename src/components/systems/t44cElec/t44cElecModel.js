// Which T-44C buses are powered, and by what, for the electrical diagram. Pure: no React.
//
// NATOPS Figure 2.10-1 (Sheets 1 and 2) is the wiring; §2.10 and §15.13.1 say what follows
// from it. The three main buses sit in a row, LEFT MAIN, BATTERY, RIGHT MAIN, joined by the
// two 325-amp current limiters. Each generator feeds its own main bus, the battery (through
// the battery relay) and external power feed the battery bus, and everything else hangs off
// the main buses.

// The buses a current limiter failure leaves joined, left to right.
function groupsOf(limL, limR) {
  if (limL && limR) return [['lm', 'bb', 'rm']];
  if (limL) return [['lm', 'bb'], ['rm']];
  if (limR) return [['lm'], ['bb', 'rm']];
  return [['lm'], ['bb'], ['rm']];
}

// Loadmeter readings, as a fraction of a generator's rated output. One generator carrying
// the aircraft reads 0.75 and two share it at 0.38 and 0.39 (a sim reading; the engine
// model's, T44C/t44cEngine.js).
const LOAD_ALONE = 0.75;
const LOAD_SHARED = [0.38, 0.39];
// ESTIMATE: a lone generator that a failed current limiter keeps from the other main bus
// carries less than the whole aircraft. No publication or recording gives the figure.
const LOAD_CUT_OFF = 0.5;

// What a load voltmeter's pushbutton shows. A generator: 28.25 (the limits sheet). The
// battery alone: 24, as the P-564 handout has the battery voltmeter read when it is not
// being charged. ESTIMATE as a reading: external power at 28, the most a ground power unit
// may give (NATOPS §2.10.6).
const VOLTS = { gen: '28.25', ext: '28', batt: '24' };
// The battery voltmeter (P-564 Ch. 2): 28 while the battery is charging, otherwise 24.
const BATT_VOLTS = { charging: '28', other: '24' };

/**
 * sw: {
 *   batt      BATT switch ON (the battery relay closed)
 *   extPwr    external power plugged in (its relay holds itself closed)
 *   genL/genR the generator is on line: switch ON after a reset, no fault, starter off
 *   limL/limR the current limiter is intact
 *   avMaster  avionics master ON (the avionics bus power relays closed)
 *   aux       AUX BATT switch: 'on' (ON/ARMED), 'off' or 'test'
 * }
 */
export function busState({ batt, extPwr, genL, genR, limL = true, limR = true, avMaster, aux }) {
  const groups = groupsOf(limL, limR);
  const groupOf = n => groups.find(g => g.includes(n));
  const source = { lm: genL, bb: batt || extPwr, rm: genR };
  const charger = { lm: genL, bb: extPwr, rm: genR };

  const live = {};
  const volts = {};
  groups.forEach(g => {
    const on = g.some(n => source[n]);
    const by = g.some(n => n !== 'bb' && charger[n]) ? 'gen'
      : g.includes('bb') && extPwr ? 'ext'
        : on ? 'batt' : null;
    g.forEach(n => { live[n] = on; volts[n] = by ? VOLTS[by] : null; });
  });

  // The battery: charged by a generator or external power on its side of the limiters,
  // discharging when it alone holds up a main bus, otherwise doing neither.
  const bbGroup = groupOf('bb');
  const battery = !batt ? 'off'
    : bbGroup.some(n => charger[n]) ? 'charging'
      : bbGroup.length > 1 ? 'discharging' : 'idle';

  // Which way each limiter passes current: 'in' toward the battery bus, 'out' from it.
  const through = (lim, main, gen) => (!lim || !live[main] ? null : gen ? 'in' : 'out');
  const limiter = { l: through(limL, 'lm', genL), r: through(limR, 'rm', genR) };

  // The subpanel buses take either main bus through isolation diodes.
  const sub = live.lm || live.rm;
  const av1 = live.lm && avMaster;
  const av2 = live.rm && avMaster;
  const av3 = live.rm && avMaster;
  // The avionics essential bus: subpanel bus No. 2 through its power relay, else the
  // auxiliary power supply with the AUX BATT switch at ON/ARMED.
  const essNormal = sub && avMaster;
  const auxFeeding = aux === 'on' && !essNormal;
  const ess = essNormal || auxFeeding;

  // Loadmeters.
  const online = [genL, genR].filter(Boolean).length;
  const loadOf = (on, i) => {
    if (!on) return 0;
    if (online === 2) return LOAD_SHARED[i];
    return limL && limR ? LOAD_ALONE : LOAD_CUT_OFF;
  };

  // The annunciators take their power from the subpanel buses.
  const lights = {
    lhGenOut: sub && !genL,
    rhGenOut: sub && !genR,
    auxOn: auxFeeding,
    auxTest: aux === 'test',
  };

  return {
    live: {
      hot: true, // straight off the battery, whatever the switches
      lm: live.lm, bb: live.bb, rm: live.rm,
      sub, av1, av2, av3, ess,
      fuel1: live.lm, fuel2: live.rm,
    },
    volts: { l: volts.lm, r: volts.rm },
    load: { l: loadOf(genL, 0), r: loadOf(genR, 1) },
    battery, battVolts: battery === 'charging' ? BATT_VOLTS.charging : BATT_VOLTS.other,
    limiter, essNormal, auxFeeding, lights,
    pfd1: av1, pfd2: av2,
  };
}

// A generator switch and its control box. `sw` is 'off', 'on' or 'reset'; `latched` is
// whether the control box will connect the generator. A generator taken off by a fault or
// by its switch stays off until the switch has been to reset (NATOPS §2.10.3.2).
export const GEN_START = { sw: 'on', latched: true };

export function genEvent(gen, event, failed) {
  if (event === 'off') return { sw: 'off', latched: false };
  if (event === 'reset') return { sw: 'reset', latched: !failed };
  if (event === 'release') return { ...gen, sw: 'on' };
  if (event === 'fault') return { ...gen, latched: false };
  return gen;
}

// On line: switch ON, latched, no fault, and its starter not engaged (the one machine is
// a starter or a generator, never both).
export function onLine(gen, failed, starter) {
  return gen.sw === 'on' && gen.latched && !failed && !starter;
}
