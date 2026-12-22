import {
  initial, set, step, gauge, feed, flameout, fuelBus, boostRunning, transferRunning, crossfeedOpen,
  fuelPressureLight, crossfeedLight, noTransferLight, gravityFeeding, delayLeft,
  NACELLE_GAL, WING_GAL, WING_TANKS_GAL, FLOAT_ON_GAL, FLOAT_OFF_GAL, TRAPPED_GAL, GRAVITY_GAL,
  LB_PER_GAL, split, pounds, refuel, source,
} from './t44cFuelModel';

// Runs the model on for `seconds` of page time, or until `until` is true.
const run = (s, seconds, until) => {
  let n = s;
  for (let t = 0; t < seconds; t += 0.05) {
    n = step(n, 0.05);
    if (until && until(n)) break;
  }
  return n;
};

describe('published figures', () => {
  test('the wing tanks total 132 gallons, the system 193 a side', () => {
    expect(WING_TANKS_GAL.reduce((a, b) => a + b, 0)).toBe(WING_GAL);
    expect(NACELLE_GAL + WING_GAL).toBe(193);
  });

  test('a full side reads 1,293 pounds at TOTAL and 409 at NACELLE', () => {
    const s = initial();
    expect(Math.round(gauge(s, 'total'))).toBe(Math.round(193 * LB_PER_GAL));
    expect(Math.round(gauge(s, 'nacelle'))).toBe(Math.round(61 * LB_PER_GAL));
  });

  test('gravity feed leaves the nacelle tank at approximately 150 pounds', () => {
    expect(Math.round(GRAVITY_GAL * LB_PER_GAL / 10) * 10).toBe(150);
  });
});

describe('automatic transfer', () => {
  test('the nacelle tank is used to 42 gallons, then kept between 42 and 51', () => {
    let s = run(initial(), 60, (n) => transferRunning(n));
    expect(s.L.nacelle).toBeLessThanOrEqual(FLOAT_ON_GAL);
    expect(s.L.nacelle).toBeGreaterThan(FLOAT_ON_GAL - 0.5);
    s = run(s, 60, (n) => !transferRunning(n));
    expect(s.L.nacelle).toBeGreaterThanOrEqual(FLOAT_OFF_GAL);
    expect(s.L.nacelle).toBeLessThan(FLOAT_OFF_GAL + 0.5);
    expect(s.L.wing).toBeLessThan(WING_GAL);
  });

  test('the transfer pump leaves the unusable gallon in the wing', () => {
    let s = set(initial(), { wing: 3, nacelle: FLOAT_ON_GAL });
    for (let i = 0; i < 400; i++) s = step(s, 0.05);
    expect(s.L.wing).toBeCloseTo(1, 6);
    expect(noTransferLight(s)).toBe(true);
  });

  test('with the wing empty the pump stops after 30 seconds and the light comes on', () => {
    let s = set(initial(), { wing: 0, nacelle: FLOAT_ON_GAL });
    s = step(s, 0.05);
    expect(delayLeft(s)).toBeGreaterThan(29);
    expect(noTransferLight(s)).toBe(false);
    s = run(s, 10, (n) => n.L.noTransfer);
    expect(noTransferLight(s)).toBe(true);
    expect(transferRunning(s)).toBe(false);
    expect(noTransferLight(set(s, { xfer: 'off' }))).toBe(false);
  });

  test('OVERRIDE keeps a full nacelle tank full and the wing fuel in the wing', () => {
    let s = set(initial(), { xfer: 'override' });
    s = run(s, 5);
    expect(s.L.nacelle).toBeCloseTo(NACELLE_GAL, 5);
    expect(s.L.nacelle + s.L.wing).toBeLessThan(NACELLE_GAL + WING_GAL);
  });
});

describe('transfer pump failure', () => {
  test('the light comes on, gravity feed holds three-eighths, 28 gallons stay trapped', () => {
    let s = set(initial(), { xferFail: true });
    s = run(s, 60, (n) => n.L.noTransfer);
    expect(noTransferLight(s)).toBe(true);
    expect(s.L.wing).toBe(WING_GAL);
    s = run(s, 120, (n) => gravityFeeding(n));
    expect(s.L.nacelle).toBeCloseTo(GRAVITY_GAL, 0);
    s = run(s, 400, (n) => flameout(n));
    expect(flameout(s)).toBe(true);
    expect(s.L.wing).toBeCloseTo(TRAPPED_GAL, 5);
  });
});

describe('boost pump failure', () => {
  test('in AUTO the crossfeed valve opens, FUEL PRESSURE is momentary, FUEL CROSSFEED steady', () => {
    let s = set(initial(), { boostFail: true });
    expect(crossfeedOpen(s)).toBe(true);
    expect(crossfeedLight(s)).toBe(true);
    expect(fuelPressureLight(s)).toBe(true);
    s = run(s, 2);
    expect(fuelPressureLight(s)).toBe(false);
    expect(crossfeedLight(s)).toBe(true);
    expect(feed(s)).toBe('crossfeed');
  });

  test('CLOSED shows which pump failed and leaves the engine on suction lift', () => {
    const s = set(run(set(initial(), { boostFail: true }), 2), { crossfeed: 'closed' });
    expect(crossfeedOpen(s)).toBe(false);
    expect(fuelPressureLight(s)).toBe(true);
    expect(feed(s)).toBe('suction');
    expect(flameout(s)).toBe(false);
  });

  test('crossfeeding burns nothing from this side and twice as much from the other', () => {
    const a = run(set(initial(), { boostFail: true }), 1);
    const b = run(a, 5);
    expect(b.L.nacelle + b.L.wing).toBeCloseTo(a.L.nacelle + a.L.wing, 6);
    expect(source(b)).toBe('R');
    expect(split(b)).toBeGreaterThan(split(a));
  });
});

// NATOPS Figure 15.13-1: LH GEN FAIL WITH LH CURRENT LIMITER FAIL (SAME-SIDE).
describe('No. 1 fuel bus lost', () => {
  const dead = () => set(initial(), { bus: false });

  test('the boost pump runs on from the hot battery bus', () => {
    const s = dead();
    expect(fuelBus(s)).toBe(false);
    expect(boostRunning(s)).toBe(true);
    expect(feed(s)).toBe('boost');
  });

  test('LH fuel indicates 0 pounds', () => {
    expect(gauge(dead(), 'total')).toBe(0);
    expect(gauge(dead(), 'nacelle')).toBe(0);
  });

  test('boost pump OFF: no FUEL PRESSURE light and crossfeed does not auto-switch', () => {
    const s = run(set(dead(), { boost: false }), 3);
    expect(fuelPressureLight(s)).toBe(false);
    expect(crossfeedOpen(s)).toBe(false);
    expect(crossfeedLight(s)).toBe(false);
    expect(feed(s)).toBe('suction');
    expect(flameout(s)).toBe(false);
  });

  test('a failed boost pump is the same', () => {
    const s = run(set(dead(), { boostFail: true }), 3);
    expect(fuelPressureLight(s)).toBe(false);
    expect(crossfeedOpen(s)).toBe(false);
  });

  test('manual crossfeed works: OPEN opens the valve and lights FUEL CROSSFEED', () => {
    const s = set(set(dead(), { boost: false }), { crossfeed: 'open' });
    expect(crossfeedOpen(s)).toBe(true);
    expect(crossfeedLight(s)).toBe(true);
    expect(feed(s)).toBe('crossfeed');
  });

  test('no transfer and no NO FUEL TRANSFER light; up to 28 gallons trapped', () => {
    let s = run(dead(), 120, (n) => gravityFeeding(n));
    expect(transferRunning(s)).toBe(false);
    expect(noTransferLight(s)).toBe(false);
    expect(s.L.wing).toBe(WING_GAL);
    s = run(s, 400, (n) => flameout(n));
    expect(s.L.wing).toBeCloseTo(TRAPPED_GAL, 5);
    expect(noTransferLight(s)).toBe(false);
  });

  test('with power back, a boost pump already off brings on auto crossfeed', () => {
    const s = set(set(dead(), { boost: false }), { bus: true });
    expect(crossfeedOpen(s)).toBe(true);
  });
});

describe('the right side', () => {
  test('a right boost pump failure opens the same crossfeed valve and lights RH FUEL PRESSURE', () => {
    let s = set(initial(), { boostFail: true }, 'R');
    expect(crossfeedOpen(s)).toBe(true);
    expect(fuelPressureLight(s, 'R')).toBe(true);
    expect(fuelPressureLight(s, 'L')).toBe(false);
    s = run(s, 2);
    expect(fuelPressureLight(s, 'R')).toBe(false);
    expect(feed(s, 'R')).toBe('crossfeed');
    expect(feed(s, 'L')).toBe('boost');
  });

  // NATOPS Figure 15.13-1: RH GEN FAIL WITH RH CURRENT LIMITER FAIL (SAME-SIDE).
  test('No. 2 fuel bus lost: RH boost pump off brings no light and no auto crossfeed', () => {
    const s = run(set(set(initial(), { bus: false }, 'R'), { boost: false }, 'R'), 3);
    expect(gauge(s, 'total', 'R')).toBe(0);
    expect(fuelPressureLight(s, 'R')).toBe(false);
    expect(crossfeedOpen(s)).toBe(false);
    expect(feed(s, 'R')).toBe('suction');
    expect(crossfeedOpen(set(s, { crossfeed: 'open' }))).toBe(true);
  });
});

// NATOPS §2.9.6: crossfeed OPEN, boost pump OFF on the system with less fuel.
describe('balancing a fuel load', () => {
  test('both engines feed from the fuller side and the split closes', () => {
    let s = set(initial(), { wing: 60 });
    const before = split(s);
    expect(before).toBeLessThan(0);
    s = set(set(s, { crossfeed: 'open' }), { boost: false });
    expect(fuelPressureLight(s)).toBe(false);
    expect(feed(s)).toBe('crossfeed');
    s = run(s, 20);
    expect(split(s)).toBeGreaterThan(before);
    expect(pounds(s, 'L')).toBeCloseTo(pounds(set(initial(), { wing: 60 }), 'L'), 6);
  });

  test('with both boost pumps off an open valve feeds neither engine', () => {
    const s = set(set(set(initial(), { crossfeed: 'open' }), { boost: false }), { boost: false }, 'R');
    expect(feed(s)).toBe('suction');
    expect(feed(s, 'R')).toBe('suction');
    expect(fuelPressureLight(s)).toBe(true);
    expect(fuelPressureLight(s, 'R')).toBe(true);
  });

  test('refuel fills one side', () => {
    const s = refuel(set(initial(), { wing: 0, nacelle: 10 }));
    expect(split(s)).toBeCloseTo(0, 6);
  });
});
