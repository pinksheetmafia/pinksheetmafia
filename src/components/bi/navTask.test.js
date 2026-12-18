import { pointOn, scenario } from '../inav/inavModel';
import { step, vsOf } from './biModel';
import { NAV_IAS, isNav, kindsOf, navStart, slantDme, vorBearing, vorNav } from './navTask';

describe('the T-44C navigation tasks', () => {
  test('the menu ids', () => {
    expect(isNav('nav-arcing')).toBe(true);
    expect(isNav('oscar')).toBe(false);
    expect(kindsOf('nav-holding')).toEqual(['holding']);
    expect(kindsOf('nav-mixed')).toEqual(['intercepts', 'point', 'arcing', 'holding']);
  });

  test('a task starts level at 150 KIAS where the task puts it', () => {
    const task = scenario('point', {}, () => 0.3);
    const s = navStart(task);
    expect(s.x).toBe(task.start.x);
    expect(s.hdg).toBe(task.start.hdg);
    expect(Math.abs(vsOf(s, false))).toBeLessThan(150);
    const later = step(s, { torque: s.torque, bank: 0, nose: s.nose, config: false }, 60, false);
    expect(Math.abs(later.ias - NAV_IAS)).toBeLessThan(5);
  });

  test('the DME is slant range: overhead at 5,000 ft it reads 0.8', () => {
    expect(slantDme({ x: 0, y: 0, alt: 5000 })).toBeCloseTo(0.82, 2);
    expect(slantDme({ ...pointOn(90, 10), alt: 5000 })).toBeCloseTo(10.03, 2);
  });

  test('VOR 1 on CRP: on the 090 radial outbound, course 090, FROM and centred', () => {
    const s = { ...pointOn(90, 10), alt: 5000 };
    const nav = vorNav(s, 90);
    expect(nav).toMatchObject({ source: 'VOR1', freq: '115.50', ident: 'CRP', to: false });
    expect(nav.dots).toBeCloseTo(0, 6);
    // Course 095: the 095 radial lies to the right, a dot.
    expect(vorNav(s, 95).dots).toBeCloseTo(1, 6);
    expect(vorNav(s, 270).to).toBe(true);
  });

  test('the bearing pointer points at the station, and its legend names it unless it is the NAV source', () => {
    const s = { ...pointOn(90, 10), alt: 5000 };
    expect(vorBearing(s, true)).toEqual({ letter: 'V', bearing: 270 });
    expect(vorBearing(s, false)).toMatchObject({ ident: 'CRP' });
  });
});
