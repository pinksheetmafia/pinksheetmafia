import {
  initial, press, setFault, step, govern, oil, lights, armed, setpoint, overspeedLimit, toppingLimit,
  running, windmilling,
  NP_LOW, NP_HIGH, OSG_RPM, TOPPING_RPM, REVERSE_MAX_RPM, TEST_RPM, TEST_HOLD_RPM, IDLE_NP,
  AF_LEVER, AF_ARM, AF_FEATHER, ALT_FEATHER_TRQ, SYNC_LIMIT, SYNC_RECENTER_S, BLADE, FEATHER, TRQ_2200,
} from './t44cPropModel';

// Runs the model on for `seconds`, or until `until` is true.
const run = (s, seconds = 40, until) => {
  let n = s;
  for (let t = 0; t < seconds; t += 0.1) {
    n = step(n, 0.1);
    if (until && until(n)) break;
  }
  return n;
};
const both = (s, control, value) => press(press(s, control, value, 'L'), control, value, 'R');
// The power lever position that settles one engine at about `trq` lb-ft, props full forward.
const leverFor = (trq) => {
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i += 1) {
    const mid = (lo + hi) / 2;
    if (run(press(initial(), 'pwr', mid), 30).L.torque < trq) lo = mid; else hi = mid;
  }
  return hi;
};

describe('governors', () => {
  test('idle at low idle reads between 900 and 1,100 rpm on the low pitch stop', () => {
    const s = run(initial());
    expect(s.L.np).toBeGreaterThanOrEqual(IDLE_NP[0]);
    expect(s.L.np).toBeLessThanOrEqual(IDLE_NP[1]);
    expect(govern(s).mode).toBe('lowpitch');
    expect(s.L.blade).toBeCloseTo(BLADE.lowStop, 0);
  });

  test('the prop lever asks for 1,800 to 2,200 rpm', () => {
    expect(setpoint(initial())).toBe(NP_HIGH);
    expect(setpoint(press(initial(), 'prop', 0))).toBe(NP_LOW);
  });

  test('the N1 limit at HIGH RPM is governed at 2,200 rpm and 1,315 lb-ft', () => {
    const s = run(press(initial(), 'pwr', 0.85));
    expect(govern(s).mode).toBe('primary');
    expect(s.L.np).toBeCloseTo(NP_HIGH, 0);
    expect(s.L.torque).toBeCloseTo(TRQ_2200, -1);
    expect(s.L.blade).toBeGreaterThan(BLADE.lowStop);
  });

  test('the power levers full forward overtorque', () => {
    const s = run(press(initial(), 'pwr', 1));
    expect(s.L.np).toBeCloseTo(NP_HIGH, 0);
    expect(s.L.torque).toBeGreaterThan(TRQ_2200 + 50);
  });

  test('the 90 percent N1 position is at half travel', () => {
    const s = run(press(initial(), 'pwr', AF_LEVER));
    expect(s.L.n1).toBeCloseTo(90, 0);
  });

  test('the prop lever back lowers rpm and raises torque', () => {
    const hi = run(press(initial(), 'pwr', 0.9));
    const lo = run(press(hi, 'prop', 0));
    expect(lo.L.np).toBeCloseTo(NP_LOW, 0);
    expect(lo.L.torque).toBeGreaterThan(hi.L.torque);
  });

  test('a failed primary governor is held by the overspeed governor at 2,288 rpm', () => {
    const s = run(setFault(press(initial(), 'pwr', 1), 'govOverspeed'));
    expect(govern(s).mode).toBe('overspeed');
    expect(s.L.np).toBeCloseTo(OSG_RPM, 0);
    expect(oil(s).dump).toBe('overspeed');
    // The prop lever does nothing to it.
    expect(run(press(s, 'prop', 0)).L.np).toBeCloseTo(OSG_RPM, 0);
    // The other prop is untouched.
    expect(s.R.np).toBeLessThan(NP_HIGH);
  });

  test('the test switch resets the overspeed governor into 1,900 to 2,100 rpm', () => {
    const s = run(press(press(initial(), 'pwr', 1), 'govTest', true));
    expect(overspeedLimit(s)).toBe(TEST_HOLD_RPM);
    expect(s.L.np).toBeGreaterThanOrEqual(TEST_RPM[0]);
    expect(s.L.np).toBeLessThanOrEqual(TEST_RPM[1]);
    expect(govern(s).mode).toBe('overspeed');
    expect(run(press(s, 'govTest', false)).L.np).toBeCloseTo(NP_HIGH, 0);
  });

  test('fuel topping is at 2,332 rpm, and 2,100 in reverse', () => {
    expect(toppingLimit(initial())).toBe(TOPPING_RPM);
    expect(toppingLimit(press(initial(), 'pwr', -1))).toBe(REVERSE_MAX_RPM);
    expect(run(press(initial(), 'pwr', -1)).L.np).toBeLessThanOrEqual(REVERSE_MAX_RPM);
  });
});

describe('feathering and reversing', () => {
  test('the prop lever past the detent feathers the prop: rpm down, torque up', () => {
    const before = run(initial());
    const s = run(press(before, 'prop', FEATHER));
    expect(govern(s).mode).toBe('feather');
    expect(s.L.blade).toBeCloseTo(BLADE.feather, 0);
    expect(s.L.np).toBeLessThan(before.L.np);
    expect(s.L.torque).toBeGreaterThan(before.L.torque);
    expect(oil(s).dump).toBe('primary');
  });

  test('an engine shut down on deck runs down and feathers on its springs', () => {
    const s = run(press(initial(), 'cond', 'cutoff'), 60);
    expect(running(s)).toBe(false);
    expect(govern(s).mode).toBe('stopped');
    expect(s.L.np).toBeLessThan(5);
    expect(s.L.blade).toBeCloseTo(BLADE.feather, 0);
    expect(oil(s).pressure).toBe(false);
  });

  test('the power lever aft of IDLE takes the blades to -5 and then -11 degrees', () => {
    expect(run(press(initial(), 'pwr', -0.5)).L.blade).toBeCloseTo(BLADE.zeroThrust, 0);
    const s = run(press(initial(), 'pwr', -1));
    expect(s.L.blade).toBeCloseTo(BLADE.reverse, 0);
    expect(govern(s).mode).toBe('beta');
  });

  test('a power lever does not go aft of IDLE with its engine not running', () => {
    const s = press(initial(), 'cond', 'cutoff');
    expect(press(s, 'pwr', -1).L.pwr).toBe(0);
    expect(press(press(initial(), 'pwr', -1), 'cond', 'cutoff').L.pwr).toBe(0);
  });
});

describe('autofeather', () => {
  test('ARM needs both power levers at the 90 percent position', () => {
    let s = press(initial(), 'autofeather', 'arm');
    expect(lights(run(s)).autofeatherL).toBe(false);
    s = run(both(s, 'pwr', AF_LEVER + 0.05));
    expect(lights(s)).toMatchObject({ autofeatherL: true, autofeatherR: true });
    // Retarding one power lever disarms the system.
    s = run(press(s, 'pwr', AF_LEVER - 0.1, 'R'), 0.2);
    expect(lights(s)).toMatchObject({ autofeatherL: false, autofeatherR: false });
  });

  test('the TEST position arms below the 90 percent position, and only above 410 lb-ft', () => {
    const idle = run(press(initial(), 'autofeather', 'test'));
    expect(armed(idle, 'L')).toBe(false);
    const up = run(both(press(initial(), 'autofeather', 'test'), 'pwr', leverFor(550)));
    expect(up.L.pwr).toBeLessThan(AF_LEVER);
    expect(lights(up)).toMatchObject({ autofeatherL: true, autofeatherR: true });
  });

  test('an engine failure disarms the other side at 410 and feathers its own prop at 200', () => {
    let s = run(both(press(press(initial(), 'gear', 'up'), 'autofeather', 'arm'), 'pwr', 0.9));
    s = setFault(s, 'engineFail', 'L');
    const at410 = run(s, 20, (n) => n.L.torque < AF_ARM);
    expect(armed(at410, 'R')).toBe(false);
    expect(lights(at410).autofeatherR).toBe(false);
    expect(at410.L.dump).toBe(false);
    const at200 = run(at410, 20, (n) => n.L.torque < AF_FEATHER);
    expect(at200.L.dump).toBe(true);
    expect(at200.R.dump).toBe(false);
    const end = run(at200, 60);
    expect(end.L.blade).toBeCloseTo(BLADE.feather, 0);
    expect(end.L.np).toBeLessThan(20);
    expect(oil(end).dump).toBe('autofeather');
    expect(lights(end)).toMatchObject({ autofeatherL: false, autofeatherR: false });
    // The operating engine is never feathered by the system.
    expect(govern(end, 'R').mode).not.toBe('feather');
  });

  test('not armed, a failed engine windmills; TEST held with 500 lb-ft opposite feathers it', () => {
    let s = run(both(press(initial(), 'gear', 'up'), 'pwr', leverFor(ALT_FEATHER_TRQ + 20)));
    s = run(setFault(s, 'engineFail', 'L'));
    expect(windmilling(s)).toBe(true);
    expect(govern(s).mode).toBe('lowpitch');
    expect(s.L.np).toBeGreaterThan(1000);
    expect(s.R.torque).toBeGreaterThanOrEqual(ALT_FEATHER_TRQ);
    const held = run(press(s, 'autofeather', 'test'), 60);
    expect(held.L.dump).toBe(true);
    expect(held.L.blade).toBeCloseTo(BLADE.feather, 0);
    // Pulling the operating engine to idle disarms it while feathering.
    const pulled = run(press(held, 'pwr', 0, 'R'));
    expect(pulled.L.dump).toBe(false);
  });

  test('the TEST position does nothing for a windmilling prop with the other engine below 410 lb-ft', () => {
    let s = run(setFault(press(initial(), 'gear', 'up'), 'engineFail', 'L'));
    s = run(press(s, 'autofeather', 'test'));
    expect(s.L.dump).toBe(false);
  });
});

describe('prop failures', () => {
  test('a governor failed to feather: rpm falls and torque rises', () => {
    const before = run(press(initial(), 'pwr', 0.9));
    const s = run(setFault(before, 'govFeather'));
    expect(s.L.np).toBeLessThanOrEqual(1100);
    expect(s.L.torque).toBeGreaterThan(before.L.torque);
    expect(s.L.blade).toBeCloseTo(BLADE.feather, 0);
  });

  test('a failed linkage leaves the prop at 2,200 or its last setting, whatever the lever does', () => {
    const base = run(press(press(initial(), 'pwr', 1), 'prop', 0.25));
    const last = setFault(base, 'linkage', 'L', () => 0.9);
    expect(setpoint(last)).toBe(1900);
    const high = setFault(base, 'linkage', 'L', () => 0.1);
    expect(setpoint(high)).toBe(NP_HIGH);
    expect(run(press(high, 'prop', 0)).L.np).toBeCloseTo(NP_HIGH, 0);
    // The lever no longer feathers it either.
    expect(govern(run(press(last, 'prop', FEATHER))).mode).toBe('primary');
  });

  test('a prop that fails to feather takes the Alternate Prop Feathering checklist', () => {
    let s = press(press(initial(), 'pwr', 1, 'L'), 'pwr', 1, 'R');
    s = run(press(press(s, 'autofeather', 'arm'), 'gear', 'up'));
    s = run(setFault(s, 'noFeather'));
    // Armed, it has not feathered by itself, and the prop lever does not feather it.
    expect(s.L.blade).toBeLessThan(BLADE.feather - 20);
    s = run(press(s, 'prop', FEATHER));
    expect(s.L.blade).toBeLessThan(BLADE.feather - 20);
    // AUTOFEATHER held in TEST with the operating engine above 500 lb-ft feathers it.
    s = run(press(s, 'autofeather', 'test'));
    expect(s.L.blade).toBeCloseTo(BLADE.feather, 0);
  });

  test('pressing a fault again clears it', () => {
    const s = setFault(initial(), 'govFeather');
    expect(setFault(s, 'govFeather').fault).toBe(null);
    expect(setFault(s, 'linkage').fault.id).toBe('linkage');
  });
});

describe('synchrophaser', () => {
  const cruise = () => run(both(both(press(initial(), 'gear', 'up'), 'pwr', 0.9), 'prop', 0.25));

  test('the right prop is trimmed to the left', () => {
    let s = run(press(cruise(), 'prop', 0.3, 'R'));
    expect(s.R.np - s.L.np).toBeCloseTo(20, 0);
    s = run(press(s, 'propSync', true));
    expect(s.R.np).toBeCloseTo(s.L.np, 0);
    expect(s.trim).toBeCloseTo(-20, 0);
  });

  test('its authority is 30 rpm either side of the governor setting', () => {
    let s = press(press(cruise(), 'propSync', true), 'prop', FEATHER, 'L');
    s = run(s, 60);
    expect(s.trim).toBe(-SYNC_LIMIT);
    expect(s.R.np).toBeCloseTo(1900 - SYNC_LIMIT, 0);
  });

  test('switched off, the actuator recentres in about 6 seconds', () => {
    let s = run(press(press(cruise(), 'propSync', true), 'prop', FEATHER, 'L'), 60);
    s = press(s, 'propSync', false);
    expect(run(s, SYNC_RECENTER_S - 1).trim).not.toBe(0);
    expect(run(s, SYNC_RECENTER_S + 0.5).trim).toBe(0);
  });
});

describe('lights', () => {
  test('PROP SYNC ON: the system on with the landing gear extended', () => {
    const s = press(initial(), 'propSync', true);
    expect(lights(s).propSync).toBe(true);
    expect(lights(press(s, 'gear', 'up')).propSync).toBe(false);
  });

  test('PROP REV NOT READY: gear handle down with a prop lever out of HIGH RPM', () => {
    expect(lights(initial()).revNotReady).toBe(false);
    const s = press(initial(), 'prop', 0.8, 'R');
    expect(lights(s).revNotReady).toBe(true);
    expect(lights(press(s, 'gear', 'up')).revNotReady).toBe(false);
  });
});
