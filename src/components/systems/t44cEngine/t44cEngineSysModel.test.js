import * as M from './t44cEngineSysModel';

const run = (s, seconds, dt = 0.1) => {
  let x = s;
  for (let t = 0; t < seconds - 1e-9; t += dt) x = M.step(x, dt);
  return x;
};

// A start as the checklist does it: starter, fuel once N1 is turning, starter off at idle.
const start = (s0, seconds = 45) => {
  let s = M.control(s0, { starter: 'on' });
  s = run(s, 8);
  s = M.control(s, { cond: 'low' });
  return run(s, seconds);
};

describe('starts', () => {
  test('a normal start reaches low idle', () => {
    let s = start(M.initial());
    s = run(M.control(s, { starter: 'off' }), 5);
    const v = M.view(s);
    expect(v.lit).toBe(true);
    expect(v.n1).toBeGreaterThan(51);
    expect(v.n1).toBeLessThan(54);
    expect(v.lights.ignInd).toBe(false);
  });

  test('the igniters fire with IGN & ENG START and not with STARTER ONLY', () => {
    expect(M.view(run(M.control(M.initial(), { starter: 'on' }), 2)).lights.ignInd).toBe(true);
    let s = M.control(M.initial(), { starter: 'only' });
    s = run(M.control(run(s, 8), { cond: 'low' }), 20);
    expect(M.view(s).lit).toBe(false);
    expect(M.view(s).lights.ignInd).toBe(false);
  });

  test('a hot start passes the 1,090 °C starting limit', () => {
    const s = start(M.toggle(M.initial(), 'hot'), 30);
    expect(M.view(s).itt).toBeGreaterThan(1090);
  });

  test('a hung start stops short of idle', () => {
    const v = M.view(start(M.toggle(M.initial(), 'hung'), 40));
    expect(v.lit).toBe(true);
    expect(v.n1).toBeLessThan(40);
  });

  test.each(['noLightoff', 'noFuel', 'noRotation'])('%s never lights', (id) => {
    const v = M.view(start(M.toggle(M.initial(), id), 30));
    expect(v.lit).toBe(false);
    if (id === 'noFuel') expect(v.ff).toBeLessThan(1);
    if (id === 'noLightoff') expect(v.ff).toBeGreaterThan(90);
    if (id === 'noRotation') expect(v.n1).toBeLessThan(1);
  });

  test('a fault disarmed before the starter is engaged gives a normal start', () => {
    const s = start(M.toggle(M.toggle(M.initial(), 'hot'), 'hot'));
    expect(M.view(s).itt).toBeLessThan(700);
  });

  test('the starter clock runs only while the starter is engaged', () => {
    const s = run(M.control(M.initial(), { starter: 'only' }), 41);
    expect(M.view(s).starterT).toBeGreaterThan(M.STARTER_LIMIT_S);
    expect(M.view(M.control(s, { starter: 'off' })).starterT).toBe(0);
  });
});

describe('a running engine', () => {
  test('the power lever takes the prop to 1900 rpm and arms autoignition above 410 lb-ft', () => {
    let s = M.control(M.running(), { autoIgn: true });
    expect(M.view(run(s, 1)).lights.ignInd).toBe(true);
    s = run(M.control(s, { pwr: 'set' }), 25);
    const v = M.view(s);
    expect(Math.abs(v.np - M.SET_NP)).toBeLessThan(40);
    expect(v.trq).toBeGreaterThan(M.AUTO_IGN_TORQUE);
    expect(v.lights.autoArmed).toBe(true);
    expect(v.lights.ignInd).toBe(false);
  });

  test('the bleed valve is open at idle and closed at power', () => {
    expect(M.bleedOpen(M.running())).toBe(1);
    expect(M.bleedOpen(run(M.control(M.running(), { pwr: 'set' }), 25))).toBe(0);
  });

  test('FUEL CUTOFF shuts it down', () => {
    const v = M.view(run(M.control(M.running(), { cond: 'cutoff' }), 40));
    expect(v.lit).toBe(false);
    expect(v.ff).toBeLessThan(1);
    expect(v.n1).toBeLessThan(2);
  });
});

describe('faults', () => {
  test('a flameout stays out with autoignition off', () => {
    const s = run(M.toggle(M.running(), 'flameout'), 30);
    expect(M.view(s).lit).toBe(false);
    expect(M.view(s).n1).toBeLessThan(5);
  });

  test('a flameout relights with autoignition armed', () => {
    let s = M.toggle(M.control(M.running(), { autoIgn: true }), 'flameout');
    const dip = M.view(run(s, 1.5));
    expect(dip.itt).toBeLessThan(550);
    expect(dip.lights.ignInd).toBe(true);
    s = run(s, 12);
    const v = M.view(s);
    expect(v.lit).toBe(true);
    expect(v.faults.flameout).toBe(false);
    expect(v.n1).toBeGreaterThan(51);
  });

  test('an engine-driven fuel pump failure flames it out and no start relights it', () => {
    let s = run(M.toggle(M.control(M.running(), { autoIgn: true }), 'edfp'), 20);
    expect(M.view(s).lit).toBe(false);
    s = M.control(s, { cond: 'cutoff' });
    s = start(s, 30);
    expect(M.view(s).lit).toBe(false);
    expect(M.view(s).ff).toBeLessThan(1);
  });

  test('closing the firewall valve starves the engine', () => {
    const v = M.view(run(M.control(M.running(), { firewall: false }), 20));
    expect(v.lit).toBe(false);
    expect(v.fuelOn).toBe(false);
  });

  test('a fire lights FIRE and FAULT WARNING and goes out only with the firewall valve closed', () => {
    let s = run(M.toggle(M.running(), 'fire'), 2);
    expect(M.view(s).lights).toMatchObject({ fire: true, fireExt: true, faultWarn: true });
    expect(M.view(M.control(s, { ack: true })).lights.faultWarn).toBe(false);
    const open = run(M.control(s, { ext: true }), 10);
    expect(M.view(open).lights.fire).toBe(true);
    s = M.control(M.control(s, { cond: 'cutoff' }), { firewall: false });
    s = run(M.control(s, { ext: true }), 5);
    expect(M.view(s).lights.fire).toBe(false);
  });

  test('chip detect lights the light and moves the oil gauges', () => {
    const base = M.view(run(M.running(), 30));
    const s = run(M.toggle(M.running(), 'chip'), 30);
    const v = M.view(s);
    expect(v.lights.chip).toBe(true);
    expect(v.oilT).toBeGreaterThan(base.oilT + 3);
  });

  test('low oil pressure falls below 85 psi and through 40', () => {
    const s = M.toggle(M.running(), 'oil');
    expect(M.view(run(s, 15)).oilP).toBeLessThan(M.OIL_UNDESIRABLE_PSI);
    expect(M.view(run(s, 60)).oilP).toBeLessThan(M.OIL_MIN_PSI);
    expect(M.view(run(M.toggle(run(s, 60), 'oil'), 10)).oilP).toBeGreaterThan(M.OIL_UNDESIRABLE_PSI);
  });

  test('a jammed power lever stays where it was, and so does the engine, until it is freed', () => {
    let s = M.control(M.toggle(M.running(), 'jam'), { pwr: 'set' });
    s = run(s, 20);
    expect(M.view(s).pwr).toBe(0);
    expect(M.view(s).n1).toBeLessThan(54);
    s = run(M.control(M.toggle(s, 'jam'), { pwr: 'set' }), 25);
    expect(M.view(s).np).toBeGreaterThan(1800);
  });

  test('a bleed valve stuck closed stalls the compressor at low N1 only', () => {
    let s = run(M.toggle(M.running(), 'bleed'), 10);
    expect(M.view(s).stalling).toBe(true);
    expect(M.view(s).itt).toBeGreaterThan(680);
    s = run(M.control(s, { pwr: 'set' }), 25);
    expect(M.view(s).stalling).toBe(false);
  });
});

describe('the levers', () => {
  test('full forward comes to the limits: 101.5 percent, 790 °C, 1,315 lb-ft at 2,200 rpm', () => {
    const v = M.view(run(M.control(M.running(), { pwr: 1 }), 40));
    expect(v.n1).toBeGreaterThan(101);
    expect(v.n1).toBeLessThan(101.6);
    expect(v.np).toBeCloseTo(2200, 0);
    expect(Math.abs(v.trq - 1315)).toBeLessThan(15);
    expect(Math.abs(v.itt - 790)).toBeLessThan(3);
  });

  test('held at 1,900 rpm the same power is 1,520 lb-ft', () => {
    const v = M.view(run(M.control(M.control(M.running(), { pwr: 1 }), { prop: 0.25 }), 40));
    expect(v.np).toBeCloseTo(1900, 0);
    expect(Math.abs(v.trq - 1520)).toBeLessThan(20);
  });

  test('torque and ITT go on rising after the governor has the prop', () => {
    const at = (pwr) => M.view(run(M.control(M.running(), { pwr }), 40));
    const a = at(0.86);
    const b = at(1);
    expect(a.np).toBeCloseTo(2200, 0);
    expect(b.trq).toBeGreaterThan(a.trq + 250);
    expect(b.itt).toBeGreaterThan(a.itt + 80);
  });

  test('a lever thrown forward has the engine near full power inside 8 seconds', () => {
    const v = M.view(run(M.control(M.running(), { pwr: 1 }), 8));
    expect(v.n1).toBeGreaterThan(100);
    expect(v.trq).toBeGreaterThan(1200);
  });

  test('the power lever is a position: N1 follows it up and back to idle', () => {
    let s = run(M.control(M.running(), { pwr: 1 }), 30);
    expect(M.view(s).n1).toBeGreaterThan(94);
    expect(M.view(s).np).toBeLessThanOrEqual(M.NP_HIGH + 0.5);
    s = run(M.control(s, { pwr: 0 }), 30);
    expect(M.view(s).n1).toBeLessThan(53);
  });

  test('the prop lever sets the governed rpm, and a slower prop carries more torque', () => {
    let s = run(M.control(M.running(), { pwr: 1 }), 30);
    const high = M.view(s);
    expect(Math.abs(high.np - M.NP_HIGH)).toBeLessThan(5);
    s = run(M.control(s, { prop: 0 }), 15);
    const low = M.view(s);
    expect(Math.abs(low.np - M.NP_LOW)).toBeLessThan(5);
    expect(low.trq).toBeGreaterThan(high.trq);
    expect(Math.abs(low.n1 - high.n1)).toBeLessThan(0.5);
  });

  test('FEATHER takes the rpm down, and the lever forward brings it back', () => {
    let s = run(M.control(M.running(), { prop: M.FEATHER }), 30);
    expect(M.view(s).np).toBeLessThan(500);
    s = run(M.control(s, { prop: 1 }), 30);
    expect(M.view(s).np).toBeGreaterThan(900);
  });
});

describe('aft of IDLE', () => {
  test('the beta range leaves N1 at idle; REVERSE raises it to no more than 86 percent', () => {
    let s = run(M.control(M.running(), { pwr: M.BETA_END }), 15);
    expect(M.view(s).n1).toBeLessThan(53);
    s = run(M.control(s, { pwr: -1 }), 30);
    expect(M.view(s).n1).toBeGreaterThan(84);
    expect(M.view(s).n1).toBeLessThanOrEqual(M.N1_REVERSE + 0.1);
    expect(M.view(s).np).toBeLessThanOrEqual(M.NP_REVERSE + 0.5);
    s = run(M.control(s, { pwr: 0 }), 30);
    expect(M.view(s).n1).toBeLessThan(53);
  });
});
