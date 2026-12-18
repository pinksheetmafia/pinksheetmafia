import { distance } from '../inav/inavModel';
import {
  CRP_FRAME, approachProgress, atMinimums, inFrame, planOf, procOf, runwayInSight, toMap, transitionStart, weatherOf,
} from './approachModel';
import { FT_PER_NM, NAVDATA, bearingIn, fixIn, gsAngle, navaidIn, radialOf, receiveIn, runwayIn, slant } from './navdb';
import { APPROACHES } from './navTask';
import { CYCLE, MAGVAR, PLATES, plateOf } from './plates';
import { tuneNav, tuneTacan } from './radios';

const ILS = procOf(plateOf('kngp-ilsz-13r'), 'ILS');
const LOCZ = procOf(plateOf('kngp-ilsz-13r'), 'LOC');
const f = ILS.f;
const LOC = ILS.loc;
const at = (id) => fixIn(f, id, 'KNGP');
const NGP = navaidIn(f, 'NGP');
const CRP = navaidIn(f, 'CRP');
const ctx = { frame: f, prefer: 'KNGP INGP' };

const every = () => PLATES.flatMap((pl) => Object.keys(pl.kinds).map((kind) => [pl, kind]));

describe('every approach has a plate', () => {
  it('names its plate file, its amendment, its title and its Category B minimums', () => {
    every().forEach(([pl, kind]) => {
      expect(pl.plate).toMatch(/^\d{5}[A-Z0-9]+\.PDF$/);
      expect(pl.amdt).toMatch(/^(Orig|Amdt)/);
      expect(pl.title).toMatch(/RWY/);
      const { min } = pl.kinds[kind];
      expect(['DA', 'MDA']).toContain(min.kind);
      expect(min.alt).toBeGreaterThan(min.hat);
      expect(min.vis).toBeTruthy();
    });
    expect(CYCLE.id).toMatch(/^\d{4}$/);
  });
  it('flies only coded procedures the CIFP has, and no RNAV', () => {
    const coded = every().map(([pl, kind]) => pl.kinds[kind].proc).filter((proc) => typeof proc === 'string');
    coded.forEach((proc) => expect(NAVDATA.procedures[proc]).toBeTruthy());
    every().forEach(([pl, kind]) => expect(pl.kinds[kind].short).not.toMatch(/RNAV|GPS|RNP/));
  });
  it('covers the seven airports, each offered as its approaches', () => {
    expect([...new Set(PLATES.map((p) => p.icao))].sort()).toEqual(['KBRO', 'KCLL', 'KCRP', 'KHRL', 'KMFE', 'KNGP', 'KVCT']);
    expect(APPROACHES.length).toBe(every().length);
    expect(APPROACHES.map((a) => a.id)).toContain('apch:kngp-ilsz-13r:ILS');
  });
  it('lays every one out: transitions, a FAF, a MAP, a runway and a missed approach', () => {
    every().forEach(([pl, kind]) => {
      const P = procOf(pl, kind);
      expect(P.runway).toBeTruthy();
      expect(P.faf).toBeTruthy();
      expect(P.map.at).toBeTruthy();
      expect(P.missedFix).toBeTruthy();
      const plan = planOf(P);
      plan.lines.forEach((l) => l.pts.forEach((p) => expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true)));
      P.transitions.forEach((tr) => {
        const st = transitionStart(P, tr.id);
        expect(Number.isFinite(st.hdg)).toBe(true);
        expect(st.alt).toBeGreaterThan(P.min.alt);
      });
      // The MAP lies within 3 NM of the threshold, the FAF further out on the final.
      expect(distance(P.map.at, P.runway.thr)).toBeLessThan(3);
      expect(toMap(P, P.faf.at)).toBeGreaterThan(2);
    });
  });
});

describe('the CIFP positions agree with the plates', () => {
  it('puts NAS Corpus Christi fixes where the plates say', () => {
    expect(distance(NGP.at, at('TYLLR'))).toBeCloseTo(10, 1);
    expect(distance(CRP.at, at('TYLLR'))).toBeCloseTo(5.8, 1);
    expect(distance(NGP.at, at('RYNOL'))).toBeCloseTo(10, 1);
    expect(Math.abs(radialOf(f, NGP, at('RYNOL')) - 41)).toBeLessThan(0.5);
    expect(distance(NGP.at, at('HAULS'))).toBeCloseTo(12, 0);
    expect(Math.abs(radialOf(f, NGP, at('HAULS')) - 111)).toBeLessThan(0.5);
    // TACAN 36: DEVVO NGP 5, GLENZ NGP 12 on R-147; TACAN X 31L: STOWS NGP 5.4.
    expect(distance(NGP.at, at('DEVVO'))).toBeCloseTo(5, 1);
    expect(Math.abs(radialOf(f, NGP, at('GLENZ')) - 147)).toBeLessThan(0.5);
    expect(distance(NGP.at, at('STOWS'))).toBeCloseTo(5.4, 1);
    // VOR/DME Y 13R: ROAMM CRP 9.5, ZAMGU 13.8, VICCC 21.
    expect(distance(CRP.at, at('ROAMM'))).toBeCloseTo(9.5, 1);
    expect(distance(CRP.at, at('VICCC'))).toBeCloseTo(21, 0);
  });
  it('runs the ILS Z on 132° with the localizer DME as the plate reads it', () => {
    expect(Math.abs(ILS.runway.crs - 132)).toBeLessThan(0.5);
    expect(distance(LOC.dmeAt, at('GEMJO'))).toBeCloseTo(5, 1);
    expect(Math.abs(distance(LOC.dmeAt, at('TYLLR')) - 9.3)).toBeLessThan(0.15);
    expect(gsAngle(LOC, at('GEMJO'), 1600)).toBeCloseTo(0, 1);
  });
  it('agrees the CIFP localizers with their runways', () => {
    Object.entries(NAVDATA.localizers).forEach(([key, l]) => {
      const fr = procOf(PLATES.find((p) => p.icao === l.airport), Object.keys(PLATES.find((p) => p.icao === l.airport).kinds)[0]).f;
      const rw = runwayIn(fr, l.airport, l.runway);
      expect(rw).toBeTruthy();
      // A back course runs the other way along its runway's reciprocal; either way it lies along it.
      const off = Math.abs(((rw.crs - (l.crs + l.decl - fr.magvar) + 540) % 180) - 0);
      expect(Math.min(off, 180 - off)).toBeLessThan(4);
      expect(key).toMatch(/^K[A-Z]{3} I[A-Z]{3}$/);
    });
  });
  it('puts the typed plates\' fixes on their radials and arcs', () => {
    const mfe = procOf(plateOf('kmfe-vor-14'), 'VOR');
    const MFE = navaidIn(mfe.f, 'MFE');
    expect(distance(MFE.at, mfe.at('WOPSI'))).toBeCloseTo(13, 1);
    expect(distance(MFE.at, mfe.at('MEKVE'))).toBeCloseTo(13, 1);
    const cll = procOf(plateOf('kcll-ilsloc-35'), 'ILS');
    expect(distance(navaidIn(cll.f, 'CLL').at, cll.at('JERBA'))).toBeCloseTo(15, 1);
    expect(distance(cll.loc.dmeAt, cll.at('ROWDY'))).toBeCloseTo(6.5, 1);
  });
});

describe('the receivers', () => {
  const onCourse = (d, alt) => ({ x: LOC.rwy.thr.x - d * LOC.u.x, y: LOC.rwy.thr.y - d * LOC.u.y, alt, hdg: 132 });
  const loc = (s) => receiveIn(ctx, tuneNav('111.30'), '1', s, 132);
  it('centres the localizer and the glideslope on the final', () => {
    const r = loc(onCourse(3, 47 + 9 + 3 * FT_PER_NM * Math.tan((3 * Math.PI) / 180)));
    expect(r.source).toBe('LOC1');
    expect(Math.abs(r.dots)).toBeLessThan(0.05);
    expect(Math.abs(r.gs)).toBeLessThan(0.1);
    expect(r.to).toBe(true);
  });
  it('reads fly right left of course and fly up below the path', () => {
    const p = onCourse(4, 600);
    expect(loc(p).gs).toBeGreaterThan(0);
    expect(loc({ ...p, x: p.x - 0.2 * LOC.u.y, y: p.y + 0.2 * LOC.u.x }).dots).toBeGreaterThan(0);
    expect(loc({ ...p, x: p.x + 0.2 * LOC.u.y, y: p.y - 0.2 * LOC.u.x }).dots).toBeLessThan(0);
  });
  it('shows no glideslope where the plate calls it unusable', () => {
    const p = onCourse(5, 1600);
    expect(loc({ ...p, x: p.x - 1.5 * LOC.u.y, y: p.y + 1.5 * LOC.u.x }).gs).toBeNull();
  });
  it('picks the approach\'s own localizer where two share a frequency, else the nearest', () => {
    const crp = procOf(plateOf('kcrp-ilsloc-13'), 'ILS');
    const s = { ...crp.at('CEVUS'), alt: 1700, hdg: 132 };
    // I-CRP and I-EKI (KCRP) and I-BRO all use 110.30.
    expect(receiveIn({ frame: crp.f, prefer: 'KCRP ICRP' }, tuneNav('110.30'), '1', s, 132).ident).toBe('I-CRP');
    expect(receiveIn({ frame: crp.f, prefer: 'KCRP IEKI' }, tuneNav('110.30'), '1', s, 312).ident).toBe('I-EKI');
    const bro = procOf(plateOf('kbro-ilsloc-13'), 'ILS');
    expect(receiveIn({ frame: bro.f }, tuneNav('110.30'), '1', { ...bro.at('DEPOO'), alt: 1900 }, 132).ident).toBe('I-BRO');
  });
  it('reads the TACAN radial and slant range', () => {
    const p = { ...at('TYLLR'), alt: 1600 };
    const r = receiveIn(ctx, tuneTacan('87X'), 'TCN', p, 314);
    expect(r.source).toBe('TCN');
    expect(Math.abs(r.dots)).toBeLessThan(0.3);
    expect(r.to).toBe(false);
    expect(r.dist).toBeCloseTo(slant(NGP.dmeAt, p), 5);
  });
  it('gives a localizer DME on the TACAN distance only', () => {
    const r = receiveIn(ctx, tuneTacan('50X'), 'TCN', { ...at('GEMJO'), alt: 1600 }, 132);
    expect(r.dots).toBeNull();
    expect(r.dist).toBeCloseTo(5, 0);
  });
  it('shows a radio receiving nothing as invalid', () => {
    expect(receiveIn(ctx, null, '1', { x: 0, y: 0, alt: 0 }, 90).invalid).toBe(true);
  });
  it('points a bearing pointer at a VOR or a TACAN, never a localizer', () => {
    expect(bearingIn({ frame: CRP_FRAME }, tuneNav('115.50'), { x: 0, y: -5 }).bearing).toBeCloseTo(0, 5);
    expect(bearingIn(ctx, tuneNav('111.30'), { x: 0, y: -5 })).toBeNull();
  });
  it('turns a position from the Primary trainer frame into this one', () => {
    const p = inFrame({ x: 0, y: 10, hdg: 0 }, 9);
    expect(radialOf(CRP_FRAME, navaidIn(CRP_FRAME, 'CRP'), p)).toBeCloseTo(0, 5);
    expect(p.hdg).toBeCloseTo(9 - MAGVAR, 5);
  });
});

describe('how an approach goes', () => {
  const on = (d, alt) => ({ x: LOC.rwy.thr.x - d * LOC.u.x, y: LOC.rwy.thr.y - d * LOC.u.y, alt, hdg: 132 });
  const fly = (P, w) => {
    let p = null;
    for (let d = 6; d >= -0.2; d -= 0.02) {
      const glide = 9 + 47 + Math.max(0, d) * FT_PER_NM * Math.tan((3 * Math.PI) / 180);
      const alt = P.min.kind === 'MDA' ? Math.max(P.min.alt, Math.min(1600, glide)) : glide;
      p = approachProgress(P, w, p, on(d, alt));
      if (p.phase === 'done' || p.phase === 'missed') break;
    }
    return p;
  };
  it('lands when the runway is in sight', () => {
    const p = fly(ILS, { ceiling: 800, vis: 3 });
    expect(p.how).toBe('landed');
    expect(p.calls).toContain('Runway in sight');
  });
  it('goes missed at the DA with no runway', () => {
    const p = fly(ILS, { ceiling: 100, vis: 0.5 });
    expect(p.phase).toBe('missed');
    expect(p.calls).toContain('100 above DA');
  });
  it('goes missed at STUFN on the LOC with no runway', () => {
    const p = fly(LOCZ, { ceiling: 100, vis: 0.5 });
    expect(p.phase).toBe('missed');
    expect(distance(LOCZ.map.at, at('STUFN'))).toBeLessThan(0.01);
  });
  it('ends the missed approach at HAULS', () => {
    const p = approachProgress(ILS, { ceiling: 0, vis: 0 }, { phase: 'missed', calls: [] }, { ...at('HAULS'), alt: 1600 });
    expect(p.how).toBe('missed');
  });
  it('lights MIN at the minimums', () => {
    expect(atMinimums(ILS, { alt: 213 })).toBe(true);
    expect(atMinimums(LOCZ, { alt: 461 })).toBe(false);
  });
  it('draws weather above or below the minimums as asked', () => {
    expect(weatherOf('out', ILS.min).ceiling).toBeGreaterThan(200);
    expect(weatherOf('missed', ILS.min).ceiling).toBeLessThan(200);
    expect(runwayInSight(ILS, { ceiling: 100, vis: 0.5 }, on(1, 500))).toBe(false);
  });
});

describe('the starts and the plan view', () => {
  it('starts over CRP at 2000, and at RYNOL on the arc', () => {
    const c = transitionStart(ILS, 'CRP');
    expect(c.alt).toBe(2000);
    expect(c.radios.crs).toBe(159);
    expect(distance(c.at, CRP.at)).toBeLessThan(0.01);
    const r = transitionStart(ILS, 'RYNOL');
    expect(r.alt).toBe(1600);
    expect(distance(r.at, at('RYNOL'))).toBeLessThan(0.1);
  });
  it('flies a TACAN-only plate on the TACAN', () => {
    const P = procOf(plateOf('kngp-tacan-36'), 'TACAN');
    const st = transitionStart(P, 'HAULS');
    expect(st.radios.source).toBe('TCN');
    expect(st.radios.tacan).toBe('87X');
  });
  it('draws the feeders, the final, the runway, the missed approach and the hold', () => {
    expect(planOf(ILS).lines.map((l) => l.kind)).toEqual(['feeder', 'feeder', 'final', 'runway', 'missed', 'hold']);
  });
});
