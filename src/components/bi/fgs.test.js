import { BANK_LIMIT, fgsInit, fgsPress, fgsRead, fgsSlew, fgsStep } from './fgs';
import { BASE_ALT, holdTorque, levelNose, levelTorque, step } from './biModel';
import { distance } from '../inav/inavModel';
import { CRP_FRAME, procOf } from './approachModel';
import { avInit, avRead } from './avionics';
import { plateOf } from './plates';

const LEVEL = { x: 0, y: 0, hdg: 0, alt: BASE_ALT, t: 0, vs: 0, vsi: 0, accel: 0, config: 0, flaps: 0, gear: 0, ias: 150, bank: 0 };
const s0 = (o = {}) => {
  const a = { ...LEVEL, ...o };
  return { torque: levelTorque(a, false), nose: levelNose(a, false), ...a };
};
const bugs = (o = {}) => ({ hdg: 0, alt: BASE_ALT, spd: 150, ...o });

// Fly the autopilot's commands (torque left alone) for `secs`.
function fly(st0, s, b, secs) {
  let st = st0;
  let a = s;
  for (let t = 0; t < secs; t += 0.1) {
    st = fgsStep(st, a, b, false);
    const set = { torque: a.torque, bank: st.cmd ? st.cmd.bank : a.bank, nose: st.cmd ? st.cmd.nose : a.nose };
    a = step(a, set, 0.1, false);
  }
  return { st, s: a };
}

describe('flight guidance', () => {
  it('turns the flight director on in ROLL and PTCH when a mode is chosen', () => {
    const st = fgsPress(fgsInit(), 'HDG', s0());
    expect(st.fd).toBe(true);
    expect([st.lat, st.vert]).toEqual(['HDG', 'PTCH']);
    expect(fgsPress(st, 'HDG', s0()).lat).toBe('ROLL');
  });

  it('turns to the heading bug at no more than 27 degrees of bank, half that with 1/2 BANK', () => {
    const st = fgsPress(fgsPress(fgsInit(), 'HDG', s0()), 'ALT', s0());
    expect(fgsStep(st, s0({ hdg: 0 }), bugs({ hdg: 90 }), false).cmd.bank).toBe(BANK_LIMIT);
    const half = fgsPress(st, 'HALF', s0());
    expect(fgsStep(half, s0({ hdg: 0 }), bugs({ hdg: 270 }), false).cmd.bank).toBe(-BANK_LIMIT / 2);
    const r = fly(st, s0({ hdg: 0 }), bugs({ hdg: 90 }), 60);
    expect(Math.abs(r.s.hdg - 90)).toBeLessThan(2);
    expect(Math.abs(r.s.alt - BASE_ALT)).toBeLessThan(50);
  });

  it('climbs in VS, captures the preselected altitude and holds it, at the power it had', () => {
    let st = fgsPress(fgsPress(fgsInit(), 'AP', s0()), 'VS', s0());
    st = fgsPress(st, 'WHEEL', s0(), 1);
    st = fgsPress(st, 'WHEEL', s0(), 1);
    expect(st.ref.vs).toBe(200);
    for (let i = 0; i < 8; i += 1) st = fgsPress(st, 'WHEEL', s0(), 1);
    const b = bugs({ alt: BASE_ALT + 1000 });
    const r = fly(st, s0(), b, 240);
    expect(r.st.vert).toBe('ALTS');
    expect(Math.abs(r.s.alt - (BASE_ALT + 1000))).toBeLessThan(TRACK_SLOP);
    expect(fgsRead(r.st, r.s, b).vert.text).toBe('ALTS');
  });

  it('holds the altitude it was at in ALT, and the preselect changed while tracking holds there', () => {
    const st = fgsPress(fgsInit(), 'ALT', s0({ alt: 6000 }));
    expect(st.ref.alt).toBe(6000);
    const tracking = { ...st, vert: 'ALTS' };
    expect(fgsPress(tracking, 'PRESELECT', s0({ alt: 6010 })).vert).toBe('ALT');
  });

  it('ALT near the preselect goes to it, and a pitch hold near it captures it', () => {
    const b = bugs({ alt: BASE_ALT + 80 });
    expect(fgsPress(fgsInit(), 'ALT', s0(), 0, b.alt).vert).toBe('ALTS CAP');
    expect(fgsPress(fgsInit(), 'ALT', s0(), 0, BASE_ALT + 150).vert).toBe('ALT');
    const ptch = fgsPress(fgsInit(), 'HDG', s0());
    expect(fgsStep(ptch, s0(), b, false).vert).toBe('ALTS CAP');
    const r = fly(fgsPress(ptch, 'AP', s0()), s0(), b, 60);
    expect(Math.abs(r.s.alt - b.alt)).toBeLessThan(TRACK_SLOP);
  });

  it('moves the bars toward the command at the aircraft\'s pace, never jumping', () => {
    const st = fgsPress(fgsInit(), 'HDG', s0());
    const a = fgsStep(st, s0(), bugs({ hdg: 90 }), false, 0.5);
    expect(a.cmd.bank).toBe(BANK_LIMIT);
    expect(a.bars.bank).toBeCloseTo(5);
    expect(fgsStep(a, s0(), bugs({ hdg: 90 }), false, 5).bars.bank).toBe(BANK_LIMIT);
  });

  it('never flies FLC away from the preselected altitude', () => {
    const st = fgsPress(fgsInit(), 'FLC', s0());
    const climbPower = s0({ torque: 1400 });
    const below = fgsStep(st, climbPower, bugs({ alt: BASE_ALT - 2000 }), false).cmd.nose;
    const above = fgsStep(st, climbPower, bugs({ alt: BASE_ALT + 2000 }), false).cmd.nose;
    expect(below).toBeCloseTo(s0().nose, 1);
    expect(above).toBeGreaterThan(below + 1);
  });

  it('turns the flight director off with FD, but not while the autopilot is on', () => {
    const on = fgsPress(fgsInit(), 'FD', s0());
    expect([on.fd, on.lat, on.vert]).toEqual([true, 'ROLL', 'PTCH']);
    const off = fgsPress(on, 'FD', s0());
    expect([off.fd, off.lat, off.vert]).toEqual([false, null, null]);
    const ap = fgsPress(fgsInit(), 'AP', s0());
    expect(fgsPress(ap, 'FD', s0()).fd).toBe(true);
  });

  it('will not engage with the bar down, and the bar or YD takes the autopilot off', () => {
    const down = fgsPress(fgsInit(), 'DISC', s0());
    expect(fgsPress(down, 'AP', s0()).ap).toBe(false);
    const on = fgsPress(fgsInit(), 'AP', s0());
    expect([on.ap, on.yd, on.fd]).toEqual([true, true, true]);
    expect(fgsPress(on, 'DISC', s0()).ap).toBe(false);
    const ydOff = fgsPress(on, 'YD', s0({ t: 3 }));
    expect([ydOff.ap, ydOff.yd, ydOff.apOff]).toEqual([false, false, 3]);
    expect(fgsRead(ydOff, s0({ t: 3.2 }), bugs()).ap).toEqual({ text: 'AP', color: 'red', flash: true });
    expect(fgsRead(ydOff, s0({ t: 6 }), bugs()).ap).toBeNull();
  });

  it('go-around levels the wings, raises the nose and takes the autopilot off', () => {
    const st = fgsPress(fgsPress(fgsInit(), 'AP', s0()), 'GA', s0({ bank: 20 }));
    expect([st.lat, st.vert, st.ap]).toEqual(['GA', 'GA', false]);
    const c = fgsStep(st, s0({ bank: 20 }), bugs(), false).cmd;
    expect(c.bank).toBe(0);
    expect(c.nose).toBeGreaterThan(5);
  });

});

// NAV and APPR on the radios, flown by the autopilot (NATOPS §20.5.1.1.1 d and g).
describe('NAV and APPR', () => {
  const ILS = procOf(plateOf('kngp-ilsz-13r'), 'ILS');
  const ctx = { frame: ILS.f, prefer: 'KNGP INGP' };
  const navOf = (av, crs, frame = ctx) => (a) => {
    const r = avRead(av, a, crs, a.t, 0, 0, frame).nav;
    return { ...r, key: `${av.source}:${av.source === 'TCN' ? av.tacan : av.nav1.active}`, crs, hdg: a.hdg };
  };
  // Fly the autopilot with the NAV source read afresh each step; the torque held for 150 KIAS.
  function flyNav(st0, s, b, navFor, secs) {
    let st = st0;
    let a = s;
    for (let t = 0; t < secs; t += 0.1) {
      st = fgsStep(st, a, { ...b, nav: navFor(a) }, false, 0.1);
      const set = { torque: holdTorque(a, 150, false), bank: st.cmd.bank, nose: st.cmd.nose };
      a = step(a, set, 0.1, false);
    }
    return { st, s: a };
  }
  const LOC = ILS.loc;
  // 9 NM out on the final, 1.5 NM left of it (north-east), cutting it at 40°.
  const start = (alt) => {
    const thr = LOC.rwy.thr;
    return s0({ x: thr.x - 9 * LOC.u.x - 1.5 * LOC.u.y, y: thr.y - 9 * LOC.u.y + 1.5 * LOC.u.x, alt, hdg: LOC.groundCrs + 40 });
  };
  const ilsAv = avInit({ nav1: { active: '111.30', preset: '115.50' } });

  it('arms APPR white on the localizer, captures it, then the glideslope, and flies the ILS', () => {
    const navFor = navOf(ilsAv, 132);
    const a = start(1600);
    let st = fgsPress(fgsPress(fgsInit(), 'HDG', a), 'AP', a);
    st = fgsPress(st, 'APPR', a, 0, 1600, navFor(a));
    const b = bugs({ hdg: Math.round(a.hdg), alt: 1600 });
    expect(fgsRead(st, a, { ...b, nav: navFor(a) }).latArmed).toEqual({ text: 'APPR LOC1', bad: false });
    expect(st.lat).toBe('HDG');
    const out = flyNav(st, a, b, navFor, 240);
    expect(out.st.lat).toBe('NAV');
    expect(out.st.vert).toBe('GS');
    expect(fgsRead(out.st, { ...out.s, t: 999 }, { ...b, nav: navFor(out.s) }).lat.text).toBe('APPR LOC1');
    // Down the glidepath, on the localizer, near the threshold.
    let r = { s: out.s, st: out.st };
    while (distance(r.s, LOC.rwy.thr) > 1.2) r = flyNav(r.st, r.s, b, navFor, 1);
    const nav = navFor(r.s);
    expect(Math.abs(nav.dots)).toBeLessThan(0.3);
    expect(Math.abs(nav.gs)).toBeLessThan(0.5);
  });
  it('tracks a VOR radial on NAV', () => {
    const av = avInit();
    const navFor = navOf(av, 180, { frame: CRP_FRAME });
    // 6 NM south of CRP, 2 NM east of R-180 (on R-161 or so), heading 230.
    const a = s0({ x: 2, y: -6, hdg: 230, alt: 2000 });
    let st = fgsPress(fgsPress(fgsInit(), 'HDG', a), 'AP', a);
    st = fgsPress(st, 'NAV', a, 0, 2000, navFor(a));
    const out = flyNav(st, a, bugs({ hdg: 230, alt: 2000 }), navFor, 300);
    expect(out.st.lat).toBe('NAV');
    expect(Math.abs(navFor(out.s).dots)).toBeLessThan(0.3);
    expect(out.st.gsArm).toBe(false);
  });
  it('captures a VOR by a dot and a half, however far from the station', () => {
    const av = avInit();
    const navFor = navOf(av, 180, { frame: CRP_FRAME });
    // 18 NM south of CRP, heading 210 to cut R-180 at about 30 degrees: 2 dots off it, then 1.4 (the frame is some 6 degrees off the station's north).
    const at = (deg) => s0({ x: 18 * Math.tan(deg * Math.PI / 180), y: -18, hdg: 210, alt: 2000 });
    const armed = (a) => fgsStep(fgsPress(fgsPress(fgsPress(fgsInit(), 'HDG', a), 'AP', a), 'NAV', a, 0, 2000, navFor(a)), a, { ...bugs({ hdg: 210, alt: 2000 }), nav: navFor(a) }, false, 0.1);
    expect(armed(at(4)).nav.cap).toBeFalsy();
    const st = armed(at(1));
    expect(st.nav.cap).toBeTruthy();
    const out = flyNav(st, at(1), bugs({ hdg: 210, alt: 2000 }), navFor, 400);
    expect(Math.abs(navFor(out.s).dots)).toBeLessThan(0.3);
  });
  it('drops NAV when the source or its frequency changes', () => {
    const navFor = navOf(ilsAv, 132);
    const a = start(1600);
    const st = fgsPress(fgsInit(), 'NAV', a, 0, 1600, navFor(a));
    const changed = { ...navFor(a), key: 'VOR1:115.50' };
    expect(fgsStep(st, a, bugs({ nav: changed }), false).nav).toBeNull();
  });
  it('calls a localizer flown the other way a back course, with no glideslope', () => {
    const navFor = navOf(ilsAv, 312);
    const a = start(1600);
    const st = fgsPress(fgsInit(), 'APPR', a, 0, 1600, navFor(a));
    expect(fgsRead(st, a, bugs({ nav: navFor(a) })).latArmed.text).toBe('APPR B/C1');
  });
  it('lines through an armed mode with nothing received', () => {
    const av = avInit({ nav1: { active: '113.00', preset: '115.50' } });
    const navFor = navOf(av, 132);
    const a = start(1600);
    const st = fgsPress(fgsInit(), 'NAV', a, 0, 1600, navFor(a));
    expect(fgsRead(st, a, bugs({ nav: navFor(a) })).latArmed.bad).toBe(true);
    expect(fgsStep(st, a, bugs({ nav: navFor(a) }), false).nav.cap).toBe(false);
  });
  it('shows VNAV yellow lined, with no FMS, and never while the glideslope flies', () => {
    const a = s0();
    const st = fgsPress(fgsInit(), 'VNAV', a);
    expect(fgsRead(st, a, bugs()).armed).toContainEqual({ text: 'VNAV', bad: true });
    expect(fgsPress(st, 'VNAV', a).vnav).toBe(false);
    const gs = { ...fgsPress(fgsInit(), 'HDG', a), vert: 'GS' };
    expect(fgsPress(gs, 'VNAV', a)).toBe(gs);
  });
});

const TRACK_SLOP = 30;

describe('slewing', () => {
  it('forgets the last step, and ALT holds the new altitude', () => {
    const a = s0();
    let st = fgsPress(fgsPress(fgsInit(), 'ALT', a), 'AP', a);
    st = fgsStep(st, a, bugs({ alt: 9000 }), false, 0.1);
    expect(st.last).not.toBeNull();
    st = fgsSlew(st, { alt: 3000, x: 40 });
    expect([st.last, st.gsKt, st.ref.alt, st.ap]).toEqual([null, null, 3000, true]);
    const n = fgsStep(st, { ...a, alt: 3000, x: 40 }, bugs({ alt: 9000 }), false, 0.1);
    expect(n.gsKt).toBeLessThan(250);
  });
});

describe('automatic disengage', () => {
  const engaged = (a) => fgsPress(fgsPress(fgsInit(), 'HDG', a), 'AP', a);
  it.each([
    ['a stall warning', { ias: 80 }],
    ['bank past the limit', { bank: 50 }],
    ['nose past the limit', { nose: -16 }],
  ])('lets go at %s, and flashes until acknowledged', (_, at) => {
    const a = s0();
    const off = fgsStep(engaged(a), { ...a, ...at, t: 1 }, bugs(), false, 0.1);
    expect([off.ap, off.yd, off.apAuto]).toEqual([false, true, true]);
    const later = { ...a, t: 60 };
    expect(fgsRead(off, later, bugs()).ap).toBeTruthy();
    const ack = fgsPress(off, 'AP', later);
    expect([ack.ap, ack.apAuto]).toEqual([false, false]);
    expect(fgsPress(ack, 'AP', later).ap).toBe(true);
  });
  it('holds on in normal flight', () => {
    const a = s0();
    expect(fgsStep(engaged(a), { ...a, bank: 27, t: 1 }, bugs(), false, 0.1).ap).toBe(true);
  });
});

// The FMS as the NAV source: the RNAV (GPS) Y 13 at KCRP from SKIDS flown coupled, with the mode
// band read as it goes (the avionics trainer's recording of the same approach).
describe('flight guidance on the FMS', () => {
  /* eslint-disable global-require */
  const { fmsInit, fmsKey, fmsLoad, fmsNav, fmsStep, fmsVnav, placesOf } = require('./fms');
  const { frameOf } = require('./navdb');
  const { tasOf } = require('./biModel');
  const { bearing } = require('../inav/inavModel');
  const { along } = require('./navdb');
  const f = frameOf('KCRP');

  function setUp() {
    let fms = fmsLoad(fmsInit(), { origin: 'KNGP', dest: 'KCRP', appr: 'KCRP R13-Y', apprTrans: 'SKIDS' });
    const P = placesOf(f, fms.act.legs);
    const iSkids = fms.act.legs.findIndex((g) => g.id === 'SKIDS');
    const crs = bearing(P[iSkids], P[iSkids + 1]);
    const at = along(along(P[iSkids], crs + 180, 4), crs + 90, 1.5);
    const a = s0({ x: at.x, y: at.y, hdg: crs - 30, alt: 3000, ias: 150 });
    const ctx = { f, ac: a, gs: 170, track: a.hdg, onGround: false, pre: 3000 };
    fms = ['S', 'K', 'I', 'D', 'S', 'L1', 'EXEC'].reduce((st, k) => fmsKey(st, k, ctx), fms);
    return { fms, a };
  }
  function run(state, secs, b, speed) {
    let { fms, a, st } = state;
    const seen = state.seen || [];
    for (let t = 0; t < secs; t += 0.1) {
      const ctx = { f, ac: a, gs: st.gsKt || tasOf(a.ias, a.alt), track: a.hdg + (st.drift || 0), onGround: false, pre: b.alt };
      const all = { ...b, nav: fmsNav(fms, ctx), vnav: fmsVnav(fms, ctx) };
      st = fgsStep(st, a, all, false, 0.1);
      const read = fgsRead(st, a, all);
      const line = `${read.lat ? read.lat.text : ''}/${read.vert ? read.vert.text : ''} [${read.latArmed ? read.latArmed.text : ''}|${read.armed.map((x) => x.text).join(',')}]`;
      if (seen[seen.length - 1] !== line) seen.push(line);
      fms = fmsStep(fms, { ...ctx, vert: read.vert && read.vert.text }, 0.1);
      const torque = speed ? holdTorque({ ...a, nose: st.cmd.nose }, speed, false) : a.torque;
      a = step(a, { torque, bank: st.cmd.bank, nose: st.cmd.nose }, 0.1, false);
    }
    return { fms, a, st, seen };
  }

  it('arms and captures FMS, flies the path to each altitude, then the glidepath', () => {
    const { fms, a } = setUp();
    let st = fgsPress(fgsPress(fgsPress(fgsInit(), 'AP', a), 'HDG', a), 'ALT', a);
    const nav0 = fmsNav(fms, { f, ac: a, gs: 170, track: a.hdg, onGround: false, pre: 3000 });
    expect(nav0.ident).toBe('SKIDS');
    st = fgsPress(st, 'NAV', a, 0, 3000, nav0);
    const b = { hdg: a.hdg, alt: 3000, spd: 150 };
    expect(fgsRead(st, a, { ...b, nav: nav0 }).latArmed.text).toBe('FMS');
    let r = run({ fms, a, st }, 90, b, 150);
    expect(r.st.lat).toBe('NAV');
    expect(fgsRead(r.st, r.a, { ...b, nav: fmsNav(r.fms, { f, ac: r.a, gs: 170 }) }).lat.text).toBe('FMS');
    // VNAV and APPR pushed, the preselect set down: the path arms, then is flown.
    const navNow = fmsNav(r.fms, { f, ac: r.a, gs: 170 });
    r.st = fgsPress(fgsPress(r.st, 'VNAV', r.a, 0, 3000, navNow), 'APPR', r.a, 0, 3000, navNow);
    const low = { ...b, alt: 600 };
    r = run({ ...r, seen: [] }, 1200, low, 130);
    const modes = r.seen.join(' > ');
    expect(modes).toMatch(/APPR FMS\/VALT \[\|.*PATH/);
    expect(modes).toMatch(/APPR FMS\/VPATH \[\|ALTV/);
    expect(modes).toMatch(/VALTV/);
    expect(modes).toMatch(/\[\|.*GP\]/);
    expect(modes).toMatch(/APPR FMS\/VGP/);
    const order = ['VPATH', 'VALTV', 'VGP'].map((m) => modes.indexOf(m));
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect(r.fms.msgs.map((m) => m.text)).not.toContain('NO VPATH-PILOT CMD');
  });

  it('holds the glidepath and the final course to the runway', () => {
    const { fms, a } = setUp();
    let st = fgsPress(fgsPress(fgsPress(fgsInit(), 'AP', a), 'HDG', a), 'ALT', a);
    const nav0 = fmsNav(fms, { f, ac: a, gs: 170, track: a.hdg, onGround: false, pre: 3000 });
    st = fgsPress(fgsPress(st, 'APPR', a, 0, 3000, nav0), 'VNAV', a, 0, 3000, nav0);
    let r = { fms, a, st };
    let worstX = 0;
    let worstV = 0;
    for (let i = 0; i < 1500 && !(r.fms.act.legs[1].id === 'RW13' && fmsNav(r.fms, { f, ac: r.a, gs: 130 }).dist < 1); i += 1) {
      r = run(r, 1, { hdg: a.hdg, alt: 600, spd: 150 }, 130);
      const nav = fmsNav(r.fms, { f, ac: r.a, gs: 130 });
      if (r.st.vert === 'GS' && nav.dist < 4) {
        worstX = Math.max(worstX, Math.abs(nav.xtk));
        worstV = Math.max(worstV, Math.abs(nav.gsFt));
      }
    }
    expect(r.st.vert).toBe('GS');
    expect(r.fms.act.legs[1].id).toBe('RW13');
    expect(worstX).toBeLessThan(0.05);
    expect(worstV).toBeLessThan(40);
    expect(r.a.alt).toBeGreaterThan(300);
    expect(r.a.alt).toBeLessThan(520);
  });

  it('without the FMS as the NAV source VNAV is not valid', () => {
    const st = fgsPress(fgsInit(), 'VNAV', s0());
    expect(fgsRead(st, s0(), bugs()).armed).toEqual([{ text: 'VNAV', bad: true }]);
  });
});
