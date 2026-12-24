import { planFromRoute, fmsFix, fmsGoAround, fmsInit, fmsKey, fmsLoad, fmsNav, fmsRead, fmsRoute, fmsStep, fmsVnav, entryKind, placesOf } from './fms';
import { airport, apprLegs, apprsOf, arrivalsOf, airwayBetween, lookup, runway, runwaysOf, starsOf } from './fmsDb';
import { frameOf, placeIn, receiveIn } from './navdb';
import { tuneNav } from './radios';
import { PILOT_ROUTES, routeTokens } from './fmsRoutes';
import CODED from './codedPlans.json';
import { bearing, distance } from '../inav/inavModel';

// A fixed day, so the data bases' cycles and the clock are the same on every run.
const DAY = new Date(2026, 11, 21, 5, 0, 0);

const f = frameOf('KNGP');
const at = (id) => placeIn(f, lookup(id));
const ctxOf = (over = {}) => {
  const ac = { x: at('KNGP').x, y: at('KNGP').y, hdg: 131, alt: 18, ias: 0, t: 0, ...(over.ac || {}) };
  return { f, gs: 0, track: ac.hdg, onGround: true, pre: 3000, vert: null, ...over, ac };
};
const air = (p, hdg, alt = 3000, t = 100, over = {}) => ctxOf({ onGround: false, gs: 180, track: hdg, ...over, ac: { x: p.x, y: p.y, hdg, alt, ias: 170, t } });
// Keys: a function key or line key by name, anything else typed a character at a time.
const NAMES = /^(L[1-6]|R[1-6]|EXEC|CLR|MSG|NEXT|PREV|FPLN|LEGS|IDX|DIR|DEPARR|PERF|TUN|MFDMENU)$/;
const press = (st, ctx, ...keys) => keys.reduce((s, k) => (NAMES.test(k) ? fmsKey(s, k, ctx) : [...k].reduce((a, ch) => fmsKey(a, ch, ctx), s)), st);
const text = (runs) => runs.map((r) => r.t).join('');
const screen = (st, ctx) => {
  const v = fmsRead(st, ctx);
  return [`${text(v.title)} ${v.pageNo}`, ...v.rows.flatMap((r) => [`${text(r.L)}|${text(r.C)}|${text(r.R)}`, `${text(r.l)}|${text(r.c)}|${text(r.r)}`]), `[${v.scratch}] ${v.msg}${v.exec ? ' EXEC' : ''}`];
};
const ids = (st, which = 'act') => (which === 'mod' ? st.mod : st[which]).legs.map((g) => (g.t === 'hold' ? `HOLD ${g.id}` : g.id));
// Fly the active leg: the aircraft put on the path each step, as the flight guidance would hold it.
function fly(st0, ctx0, secs, onStep) {
  let st = st0;
  let { ac } = ctx0;
  let ctx = ctx0;
  for (let t = 0; t < secs; t += 1) {
    const nav = fmsNav(st, ctx);
    if (nav.invalid) { st = fmsStep(st, ctx, 1); break; }
    const want = nav.crs + Math.max(-45, Math.min(45, nav.xtk * 60));
    const turn = Math.max(-3, Math.min(3, ((want - ac.hdg + 540) % 360) - 180));
    const hdg = (ac.hdg + turn + 360) % 360;
    const d = ctx.gs / 3600;
    ac = { ...ac, hdg, x: ac.x + Math.sin(hdg * Math.PI / 180) * d, y: ac.y + Math.cos(hdg * Math.PI / 180) * d, t: ac.t + 1 };
    ctx = { ...ctx, ac, track: hdg };
    st = fmsStep(st, ctx, 1);
    if (onStep) onStep(st, ctx);
  }
  return { st, ctx };
}

describe('the database', () => {
  test('names what the recordings use', () => {
    expect(lookup('CRP').kind).toBe('navaid');
    expect(lookup('SKIDS')).toBeTruthy();
    expect(lookup('KSAT').kind).toBe('apt');
    expect(lookup('ZZZZZ')).toBeNull();
    expect(runwaysOf('KNGP')).toEqual(expect.arrayContaining(['13R', '31L', '13L', '18']));
    expect(starsOf('KSAT')).toContain('LEMIG2');
    expect(apprsOf('KCRP').map((a) => a.name)).toEqual(expect.arrayContaining(['ILS13', 'GPS13']));
  });
  test('the RNAV 13 at KCRP from SKIDS reads as the trainer LEGS page does', () => {
    const legs = apprLegs('KCRP R13-Y', 'SKIDS', 'GPS13');
    expect(legs.map((g) => g.id)).toEqual(['SKIDS', 'JAGRU', 'CEVUS', 'RW13', '(500)', 'SOLON', 'SOLON']);
    expect(legs.map((g) => g.alt && `${g.alt.a}${g.alt.d}`)).toEqual([null, '2100A', '1700A', '96', '500A', '2000A', '2000A']);
    expect(legs[3].ang).toBe(3);
    expect(legs[6].t).toBe('hold');
  });
  test('airways run both ways', () => {
    const out = airwayBetween('V13', 'CRP', 'BRO') || airwayBetween('V163', 'CRP', 'BRO');
    expect(out === null || out[out.length - 1] === 'BRO').toBe(true);
  });
});

describe('preflight, as the Before Takeoff recording', () => {
  const ctx = ctxOf();
  let st = fmsInit({ cold: true, date: DAY });
  test('STATUS: the out-of-date data base is swapped', () => {
    expect(screen(st, ctx)[0]).toMatch(/STATUS/);
    expect(fmsRead(st, ctx).rows[1].l[0].c).toBe('y');
    expect(fmsRead(press(st, ctx, 'L2'), ctx).scratch).toBe('INVALID ENTRY');
    st = press(st, ctx, 'L3', 'L2');
    expect(fmsRead(st, ctx).rows[1].l[0].c).toBe('w');
    expect(text(fmsRead(st, ctx).rows[1].l)).toBe('26NOV26 23DEC26');
    // The cycles are the trainer's: 28 days, one of them 25DEC25 to 21JAN26.
    const then = fmsInit({ cold: true, date: new Date(2025, 11, 30) }).dates;
    expect([then.old, then.current]).toEqual(['27NOV25 24DEC25', '25DEC25 21JAN26']);
  });
  test('POS INIT: the position is set to the GPS', () => {
    st = press(st, ctx, 'R6');
    expect(screen(st, ctx)[0]).toMatch(/POS INIT 1\/2/);
    expect(st.posSet).toBe(false);
    st = press(st, ctx, 'R4', 'R5');
    expect(st.posSet).toBe(true);
    expect(text(fmsRead(st, ctx).rows[0].l)).toMatch(/^N27°41\.\d\d W097°17\.\d\d$/);
  });
  test('FPLN: origin, destination, runway, arrival and approach, then EXEC', () => {
    st = press(st, ctx, 'R6');
    expect(screen(st, ctx)[0]).toMatch(/ACT FPLN/);
    st = press(st, ctx, 'KNGP', 'L1');
    expect(screen(st, ctx)[0]).toMatch(/MOD FPLN/);
    st = press(st, ctx, 'KSAT', 'R1');
    expect(text(fmsRead(st, ctx).rows[0].c)).toBe('127');
    st = press(st, ctx, 'DEPARR');
    expect(screen(st, ctx)[0]).toMatch(/KNGP DEPART/);
    expect(text(fmsRead(st, ctx).rows[0].l)).toBe(' NONE');
    const rw = fmsRead(st, ctx).rows.findIndex((r) => text(r.r) === 'RW13R');
    st = press(st, ctx, `R${rw + 1}`);
    expect(st.mod.origRwy).toBe('13R');
    expect(text(fmsRead(st, ctx).rows[0].r)).toBe('<SEL> RW13R');
    st = press(st, ctx, 'L6');
    expect(screen(st, ctx)[0]).toMatch(/DEP\/ARR INDEX/);
    st = press(st, ctx, 'R2');
    expect(screen(st, ctx)[0]).toMatch(/KSAT ARRIVAL/);
    const star = fmsRead(st, ctx).rows.findIndex((r) => text(r.l) === 'LEMIG2');
    st = press(st, ctx, `L${star + 1}`);
    expect(text(fmsRead(st, ctx).rows[0].l)).toBe('LEMIG2 <SEL>');
    const trans = fmsRead(st, ctx).rows.findIndex((r) => text(r.l) === 'CRP');
    st = press(st, ctx, `L${trans + 1}`);
    // The arrival does not join the runway: a discontinuity, as on the trainer.
    expect(ids(st, 'mod')).toEqual(['RW13R', 'DISC', 'CRP', 'SKIDS', 'SLENA', 'WELLN', 'LEMIG', 'WENDL', 'ELKAY']);
    st = press(st, ctx, 'EXEC');
    expect(st.mod).toBeNull();
    expect(text(fmsRead(st, ctx).rows[0].l)).toBe('LEMIG2 <ACT>');
    const fp = screen(press(st, ctx, 'FPLN'), ctx);
    expect(fp[8]).toBe('-----||□□□□□');
    expect(screen(press(st, ctx, 'FPLN', 'NEXT'), ctx).slice(1, 3)).toEqual(['---- DISCONTINUITY ----||', '||CRP']);
    st = press(st, ctx, 'LEGS');
    const open = fmsRead(st, ctx);
    expect(text(open.rows[1].L)).toBe(' THEN');
    expect(text(open.rows[1].l)).toBe('□□□□□ - DISCONTINUITY -');
    expect(open.rows[0].r.find((r) => r.t === 'INHIBIT').c).toBe('g');
    expect(fmsRead(fmsStep(st, ctx, 1), ctx).msg).toBe('FPLN DISCONTINUITY');
    // CRP copied down and pressed onto the boxes closes it.
    st = press(st, ctx, 'L3', 'L2');
    expect(screen(st, ctx)[0]).toMatch(/MOD LEGS/);
    st = press(st, ctx, 'EXEC');
    expect(ids(st)).toEqual(['RW13R', 'CRP', 'SKIDS', 'SLENA', 'WELLN', 'LEMIG', 'WENDL', 'ELKAY']);
    expect(fmsRead(st, ctx).rows[0].r.find((r) => r.t === 'AUTO').c).toBe('g');
    const s = screen(st, ctx);
    expect(s[0]).toMatch(/ACT LEGS 1\/2/);
    expect(s[2]).toMatch(/^RW13R\|\|AUTO\/INHIBIT$/);
    expect(s[3]).toMatch(/^ 3\d\d° +1\d\.\dNM/);
    expect(s[4]).toMatch(/^CRP\|/);
    expect(s[12]).toMatch(/^<RWY UPDATE\|\|LEG WIND>$/);
  });
  test('the FPLN page groups the arrival under its name', () => {
    const v = screen(press(st, ctx, 'FPLN'), ctx);
    expect(v[0]).toMatch(/ACT FPLN 1\/2/);
    expect(v[2]).toMatch(/^KNGP\|1\d\d\|KSAT$/);
    expect(v[6]).toBe('||RW13R');
    expect(v[7]).toBe(' VIA||TO ');
    expect(v[8]).toBe('DIRECT||CRP');
    expect(v[10]).toBe('<COPY ACTIVE||');
    expect(v[12]).toBe('<SEC FPLN||PERF INIT>');
    const p2 = screen(press(st, ctx, 'FPLN', 'NEXT'), ctx);
    expect(p2[2]).toBe('CRP.LEMIG2||ELKAY');
    // In the air both rows are on the first page, with the offset.
    const up = screen(press(st, ctx, 'FPLN'), air(at('KNGP'), 320));
    expect(up[6]).toBe('DIRECT||CRP');
    expect(up[8]).toBe('CRP.LEMIG2||ELKAY');
    expect(up[12]).toBe('<SEC FPLN||---');
  });
  test('an unexecuted change is called after fifteen seconds', () => {
    let s2 = press(st, ctx, 'LEGS', 'SKIDS', 'L2');
    expect(s2.mod).toBeTruthy();
    s2 = fmsStep(s2, ctxOf({ ac: { t: 20 } }), 1);
    expect(fmsRead(s2, ctx).msg).toBe('EXEC FPLN MOD');
    s2 = press(s2, ctx, 'L6');
    expect(s2.mod).toBeNull();
    expect(fmsStep(s2, ctx, 1).msgs).toEqual([]);
  });
});

const loaded = () => fmsLoad(fmsInit({ date: DAY }), { origin: 'KNGP', rwy: '13R', dest: 'KSAT', star: 'LEMIG2', starTrans: 'CRP' });

describe('in flight', () => {
  test('the active leg is flown and the legs sequence', () => {
    const st = loaded();
    const start = air({ x: at('KNGP').x + 2, y: at('KNGP').y - 2 }, 320);
    const nav = fmsNav(st, start);
    expect(nav.source).toBe('FMS');
    expect(nav.ident).toBe('CRP');
    const { st: after } = fly(st, start, 400);
    expect(ids(after).slice(0, 2)).toEqual(['CRP', 'SKIDS']);
  });
  test('the ILS 13 at KCRP from CRP has the procedure turn and the heading to intercept, as the trainer', () => {
    const st0 = fmsLoad(fmsInit({ date: DAY }), { origin: 'KNGP', rwy: '13R', dest: 'KCRP', route: ['CRP'], appr: 'KCRP I13', apprTrans: 'CRP' });
    expect(ids(st0).slice(1)).toEqual(['CRP', 'CEVUS', '(INTC)', 'CEVUS', 'RW13', '(500)', '(INTC)', 'SOLON', 'HOLD SOLON']);
    const start = air({ x: at('CRP').x + 3, y: at('CRP').y - 3 }, 315, 2100, 100, { gs: 190 });
    const st1 = fmsStep(st0, start, 1);
    const all = [1, 2].flatMap((n) => screen({ ...st1, page: { id: 'LEGS', n, which: 'act' } }, start));
    expect(all.join('\n')).toMatch(/P-TURN/);
    expect(all.find((l) => /CEVUS.*1700/.test(l))).toBeTruthy();
    expect(all.find((l) => /^ 13[23]°\s+12\.4NM/.test(l))).toBeTruthy();
    expect(all.find((l) => /^ 13\d°H\s+\d\.\dNM/.test(l))).toBeTruthy();
    // Flown: out from CEVUS, round the turn, and back over CEVUS to the runway.
    let far = 0; const seen = [];
    const { st } = fly(st1, start, 1500, (s, c) => {
      if (s.act.legs[1].t === 'pt') far = Math.max(far, distance(c.ac, at('CEVUS')));
      const id = `${s.act.legs[1].t}:${s.act.legs[1].id}`;
      if (seen[seen.length - 1] !== id) seen.push(id);
    });
    expect(seen.slice(0, 5)).toEqual(['wp:CRP', 'wp:CEVUS', 'pt:(INTC)', 'wp:CEVUS', 'rwy:RW13']);
    expect(far).toBeGreaterThan(11.5);
    expect(far).toBeLessThan(15);
    expect(st.act.legs[1].id).toBe('RW13');
    // The turn is drawn beside the line out.
    expect(fmsRoute(st1, start).lines.some((l) => l.pts.length > 8)).toBe(true);
  });
  test('a turn is begun before its waypoint', () => {
    const st = loaded();
    let seen = null;
    let flashed = null;
    fly(st, air({ x: at('KNGP').x + 2, y: at('KNGP').y - 2 }, 320), 900, (s, c) => {
      if (!flashed && s.act.legs[1].id === 'CRP' && fmsNav(s, c).alert) flashed = distance(c.ac, at('CRP'));
      if (!seen && s.act.legs[0].id === 'CRP') seen = distance(c.ac, at('CRP'));
    });
    // The waypoint's name flashes from a quarter mile before the turn.
    expect(flashed - seen).toBeGreaterThan(0.15);
    expect(flashed - seen).toBeLessThan(0.4);
    // The lead is the turn's radius times the tangent of half the course change.
    const turn = Math.abs(((bearing(at('CRP'), at('SKIDS')) - bearing(at('KNGP'), at('CRP')) + 540) % 360) - 180);
    const lead = ((180 * 180) / (11.26 * Math.tan(16 * Math.PI / 180)) / 6076) * Math.tan((turn / 2) * Math.PI / 180);
    expect(lead).toBeGreaterThan(0.05);
    expect(seen).toBeGreaterThan(lead - 0.15);
    expect(seen).toBeLessThan(lead + 0.25);
  });
  test('direct to a waypoint of the plan: (DIR), then EXEC', () => {
    const ctx = air({ x: at('CRP').x + 8, y: at('CRP').y + 3 }, 250);
    let st = press(loaded(), ctx, 'LEGS', 'SLENA', 'L1');
    expect(screen(st, ctx)[0]).toMatch(/MOD LEGS/);
    expect(ids(st, 'mod').slice(0, 3)).toEqual(['(DIR)', 'SLENA', 'WELLN']);
    expect(screen(st, ctx)[11]).toMatch(/INTC CRS/);
    expect(screen(st, ctx)[12]).toMatch(/^<CANCEL MOD\|\|\d{3}°>$/);
    st = press(st, ctx, 'EXEC');
    expect(st.act.legs[0].lat).toBeCloseTo(27.9 + 3 / 60, 0);
    const nav = fmsNav(st, ctx);
    expect(nav.ident).toBe('SLENA');
    expect(Math.abs(nav.xtk)).toBeLessThan(0.01);
    expect(nav.crs).toBeCloseTo(bearing(ctx.ac, at('SLENA')), 0);
  });
  test('direct to a waypoint off the plan leaves a discontinuity after it', () => {
    const ctx = air({ x: at('CRP').x + 8, y: at('CRP').y + 3 }, 250);
    let st = press(loaded(), ctx, 'LEGS', 'ROKKI', 'L1', 'EXEC');
    expect(ids(st).slice(0, 4)).toEqual(['(DIR)', 'ROKKI', 'DISC', 'CRP']);
    const s = screen(st, ctx);
    expect(s[5]).toMatch(/^ THEN/);
    expect(s[6]).toMatch(/□□□□□ - DISCONTINUITY -/);
    // Flown to it, the plan stops there and says so.
    const { st: after } = fly(st, ctx, 1500);
    expect(ids(after)[1]).toBe('DISC');
    expect(fmsRead(after, ctx).msg).toBe('FPLN DISCONTINUITY');
    expect(fmsNav(after, ctx).invalid).toBe(true);
    // The next waypoint entered over the boxes closes it.
    st = press(after, ctx, 'LEGS', 'L3');
    expect(st.scratch).toBe('CRP');
    st = press(st, ctx, 'L2', 'EXEC');
    expect(ids(st).slice(0, 2)).toEqual(['ROKKI', 'CRP']);
  });
  test('an intercept course is flown into the waypoint', () => {
    const ctx = air({ x: at('CRP').x + 8, y: at('CRP').y + 3 }, 250);
    const st = press(loaded(), ctx, 'LEGS', 'CRP', 'L1', '270', 'R6', 'EXEC');
    const nav = fmsNav(st, ctx);
    expect(nav.crs).toBeCloseTo(270, 0);
    expect(Math.abs(nav.xtk)).toBeCloseTo(3, 0);
  });
  test('a leg is deleted, and a restriction entered', () => {
    const ctx = air(at('KNGP'), 320);
    let st = press(loaded(), ctx, 'LEGS', 'CLR', 'L3', 'EXEC');
    expect(ids(st).slice(0, 3)).toEqual(['RW13R', 'CRP', 'SLENA']);
    st = press(st, ctx, '/4000A', 'R3', 'EXEC');
    expect(st.act.legs[2].alt).toEqual({ a: 4000, d: 'A' });
    expect(screen(st, ctx)[6]).toMatch(/---\/ 4000A$/);
    expect(fmsRead(press(st, ctx, 'XX', 'R3'), ctx).scratch).toBe('INVALID ENTRY');
    expect(fmsRead(press(st, ctx, 'QQQQQ', 'L3'), ctx).scratch).toBe('NOT IN DATA BASE');
  });
});

describe('holds', () => {
  test('entries by the track to the fix', () => {
    expect(entryKind(349, true, 349)).toBe('direct');
    expect(entryKind(349, true, 349 - 150)).toBe('parallel');
    expect(entryKind(349, true, 349 + 150)).toBe('teardrop');
    expect(entryKind(349, false, 349 + 150)).toBe('parallel');
  });
  test('HOLD from the index asks where, and opens FPLN HOLD', () => {
    const ctx = air({ x: at('CRP').x + 3, y: at('CRP').y - 9 }, 340);
    let st = press(loaded(), ctx, 'IDX', 'R4');
    expect(screen(st, ctx)[11]).toMatch(/HOLD AT/);
    st = press(st, ctx, 'CRP', 'L6');
    const s = screen(st, ctx);
    expect(s[0]).toMatch(/MOD FPLN HOLD/);
    expect(s[2]).toMatch(/^CRP +DIRECT\|\|FAA\/ICAO$/);
    expect(s[4]).toMatch(/\|\|175$/);
    expect(s[6]).toMatch(/^\d{3}°\/R TURN/);
    expect(s[8]).toMatch(/^1\.0 MIN/);
    expect(s[10]).toMatch(/^2\.9 NM/);
    expect(ids(st, 'mod').slice(0, 3)).toEqual(['RW13R', 'CRP', 'HOLD CRP']);
    st = press(st, ctx, '090/L', 'L3');
    expect(screen(st, ctx)[6]).toMatch(/^090°\/L TURN/);
    st = press(st, ctx, '5', 'L5');
    expect(screen(st, ctx)[10]).toMatch(/^5\.0 NM/);
    expect(screen(st, ctx)[8]).toMatch(/^1\.7 MIN/);
  });
  test('a hold is entered, flown round and left on EXIT HOLD', () => {
    const start = air({ x: at('CRP').x + 3, y: at('CRP').y - 9 }, 340);
    let st = press(loaded(), start, 'IDX', 'R4', 'CRP', 'L6', 'EXEC');
    let overFix = 0;
    let wasNear = false;
    const run = fly(st, start, 1500, (s, c) => {
      const near = distance(c.ac, at('CRP')) < 0.3;
      if (near && !wasNear) overFix += 1;
      wasNear = near;
    });
    expect(ids(run.st).slice(0, 2)).toEqual(['CRP', 'HOLD CRP']);
    expect(overFix).toBeGreaterThanOrEqual(3);
    expect(screen(press(run.st, run.ctx, 'LEGS'), run.ctx)[12]).toMatch(/^<EXIT HOLD/);
    st = press(run.st, run.ctx, 'LEGS', 'L6');
    expect(screen(st, run.ctx)[12]).toMatch(/^<CANCEL EXIT/);
    expect(screen(st, run.ctx)[11]).toMatch(/EXIT SEL/);
    // Taking the exit back is a modification: EXIT CANCLD, then EXEC.
    const back = press(st, run.ctx, 'L6');
    expect(screen(back, run.ctx)[0]).toMatch(/^MOD LEGS/);
    expect(screen(back, run.ctx)[11]).toMatch(/EXIT CANCLD/);
    expect(press(back, run.ctx, 'EXEC').exitHold).toBe(false);
    expect(press(back, run.ctx, 'L6').exitHold).toBe(true);
    expect(fmsNav(run.st, run.ctx).holding).toBe(true);
    const out = fly(st, run.ctx, 600);
    expect(ids(out.st).some((x) => x.startsWith('HOLD'))).toBe(false);
    expect(ids(out.st)[1]).not.toBe('CRP');
  });
  test('a hold being flown is kept when another approach is loaded', () => {
    const st0 = fmsLoad(fmsInit({ date: DAY }), { origin: 'KNGP', rwy: '13R', dest: 'KCRP', appr: 'KCRP I13', apprTrans: 'CRP' });
    // In the missed approach's hold: SOLON behind, the hold the active leg.
    const k = st0.act.legs.findIndex((g) => g.t === 'hold');
    const st1 = { ...st0, posSet: true, ga: true, act: { ...st0.act, legs: st0.act.legs.slice(k - 1) } };
    const ctx = air({ x: at('SOLON').x + 1, y: at('SOLON').y + 2 }, 349);
    let st = press(fmsStep(st1, ctx, 1), ctx, 'DEPARR', 'DEPARR', 'R2');
    expect(screen(st, ctx)[0]).toMatch(/KCRP ARRIVAL/);
    st = press(st, ctx, 'R1');
    const row = fmsRead(st, ctx).rows.findIndex((r) => text(r.r) === 'GPS13');
    expect(row).toBeGreaterThanOrEqual(0);
    st = press(st, ctx, `R${row + 1}`, 'EXEC');
    expect(ids(st).slice(0, 2)).toEqual(['SOLON', 'HOLD SOLON']);
    expect(st.hold).toBeTruthy();
    expect(ids(st)).toContain('RW13');
  });
  test('the route drawn for the map has the racetrack', () => {
    const ctx = air({ x: at('CRP').x + 3, y: at('CRP').y - 9 }, 340);
    const st = press(loaded(), ctx, 'IDX', 'R4', 'CRP', 'L6', 'EXEC');
    const r = fmsRoute(st, ctx);
    expect(r.lines.some((l) => l.kind === 'hold' && l.pts.length > 20)).toBe(true);
    expect(r.points.find((p) => p.to).id).toBe('CRP');
  });
});

describe('the second flight plan and the RNAV 13 at KCRP, as the recording', () => {
  const ctx = air({ x: at('CRP').x - 2, y: at('CRP').y + 14 }, 200, 3000);
  let st = loaded();
  test('SEC FPLN is built apart from the active plan', () => {
    st = press(st, ctx, 'IDX', 'R6');
    expect(screen(st, ctx)[0]).toMatch(/SEC FPLN/);
    st = press(st, ctx, 'KNGP', 'L1', 'KCRP', 'R1', 'DEPARR');
    expect(st.mod).toBeNull();
    st = press(st, ctx, 'L6', 'R4');
    expect(screen(st, ctx)[0]).toMatch(/KCRP ARRIVAL/);
    const row = fmsRead(st, ctx).rows.findIndex((r) => text(r.r) === 'GPS13');
    st = press(st, ctx, `R${row + 1}`);
    const tr = fmsRead(st, ctx).rows.findIndex((r) => text(r.r) === 'SKIDS');
    st = press(st, ctx, `R${tr + 1}`);
    expect(ids(st, 'sec')).toEqual(['KNGP', 'DISC', 'SKIDS', 'JAGRU', 'CEVUS', 'RW13', '(500)', 'SOLON', 'HOLD SOLON']);
    expect(ids(st)[1]).toBe('CRP');
  });
  test('ACTIVATE then direct to SKIDS', () => {
    st = press(st, ctx, 'R6');
    expect(screen(st, ctx)[0]).toMatch(/SEC FPLN/);
    st = press(st, ctx, 'R5');
    expect(screen(st, ctx)[0]).toMatch(/MOD LEGS/);
    st = press(st, ctx, 'EXEC');
    expect(ids(st).slice(0, 3)).toEqual(['KNGP', 'DISC', 'SKIDS']);
    st = press(st, ctx, 'SKIDS', 'L1', 'EXEC');
    const s = screen(st, ctx);
    expect(s.slice(2, 11).filter((_, i) => i % 2 === 0).map((l) => l.split('|')[0])).toEqual(['(DIR)', 'SKIDS', 'JAGRU', 'CEVUS', 'RW13']);
    expect(s[6]).toMatch(/---\/ 2100A$/);
    expect(s[8]).toMatch(/---\/ 1700A$/);
    expect(s[7]).toMatch(/3\.0°/);
    expect(s[10]).toMatch(/---\/ {3}RWY$/);
    const p2 = screen(press(st, ctx, 'NEXT'), ctx);
    expect(p2[1]).toMatch(/MISSED APPR$/);
    expect(p2[2]).toMatch(/^\(500\).*500A$/);
    expect(p2[4]).toMatch(/^SOLON.*2000A$/);
    expect(p2[5]).toMatch(/HOLD AT/);
  });
  test('the path to the next altitude, and the glidepath inside the final approach fix', () => {
    const v = fmsVnav(st, ctx);
    expect(v.id).toBe('JAGRU');
    expect(v.alt).toBe(2100);
    expect(v.tod).toBeGreaterThan(0);
    expect(fmsNav(st, ctx).gsFt).toBeUndefined();
    // At CEVUS on the final course at 1,700 ft the aircraft is near the 3° path to the runway.
    let s2 = st;
    while (s2.act.legs[1].id !== 'RW13') s2 = { ...s2, act: { ...s2.act, legs: s2.act.legs.slice(1) } };
    const P = placesOf(f, s2.act.legs);
    const nav = fmsNav(s2, air(P[0], bearing(P[0], P[1]), 1700));
    expect(nav.ident).toBe('RW13');
    expect(nav.gsDeg).toBe(3);
    expect(Math.abs(nav.gsFt)).toBeLessThan(150);
    expect(nav.scale).toBe(0.3);
  });
  test('the runway is held until the go-around, then the missed approach is flown to its hold', () => {
    let s2 = st;
    while (s2.act.legs[1].id !== 'RW13') s2 = { ...s2, act: { ...s2.act, legs: s2.act.legs.slice(1) } };
    const P = placesOf(f, s2.act.legs);
    const start = air(P[0], bearing(P[0], P[1]), 1700, 100, { gs: 120 });
    const past = fly(s2, start, 200);
    expect(ids(past.st)[1]).toBe('RW13');
    const ga = fly(fmsGoAround(past.st), { ...past.ctx, ac: { ...past.ctx.ac, alt: 600 } }, 30);
    expect(ids(ga.st)[1]).toBe('SOLON');
    expect(ga.st.act.legs[0].id).toBe('(DIR)');
    const hold = fly(ga.st, ga.ctx, 900);
    expect(ids(hold.st)[1]).toBe('HOLD SOLON');
    expect(hold.st.hold).toBeTruthy();
  });
});

describe('other pages', () => {
  const ctx = air({ x: at('CRP').x, y: at('CRP').y - 5 }, 355);
  test('MFD MENU has two pages, MFD ADV a page of its own and MFD DATA is not active', () => {
    let st = press(loaded(), ctx, 'MFDMENU');
    expect(screen(st, ctx)[0]).toBe('LEFT DISPLAY MENU 1/2');
    expect(screen(st, ctx)[2]).toBe('NEAREST APTS||ETA');
    st = press(st, ctx, 'NEXT');
    expect(screen(st, ctx).filter((_, i) => i % 2 === 0 && i > 0).slice(0, 4)).toEqual(['NDBS||', 'RNG: ALT SEL||', 'LRN POS||', 'ALTN FPLN||']);
    st = fmsKey(press(loaded(), ctx, 'LEGS'), 'MFDADV', ctx);
    expect(screen(st, ctx)[0].trim()).toBe('LEFT DISPLAY ADVANCE');
    expect(screen(st, ctx).join(' ')).toContain('FUNCTION NOT AVAILABLE');
    st = fmsKey(st, 'MFDADV', ctx);
    expect(st.page.id).toBe('LEGS');
    expect(fmsRead(fmsKey(st, 'MFDDATA', ctx), ctx).scratch).toBe('KEY NOT ACTIVE');
  });
  test('DEP ARR pressed twice opens the DEP/ARR INDEX', () => {
    const st = press(loaded(), ctx, 'DEPARR');
    expect(['DEP', 'ARR']).toContain(st.page.id);
    expect(press(st, ctx, 'DEPARR').page.id).toBe('DEPARR');
  });
  test('INDEX leads to each page and back', () => {
    const st = press(loaded(), ctx, 'IDX');
    expect(screen(st, ctx).filter((_, i) => i % 2 === 0 && i > 0).slice(0, 6)).toEqual([
      '<STATUS||GPS POS>', '<POS INIT||FREQUENCY>', '<VORDME CTL||FIX>', '<GPS CTL||HOLD>', '<FMS CTL||PROG>', '||SEC FPLN>',
    ]);
    expect(screen(press(st, ctx, 'NEXT'), ctx)[2]).toBe('||ROUTE MENU>');
    expect(screen(press(st, ctx, 'R5'), ctx)[0]).toMatch(/PROGRESS 1\/2/);
    expect(screen(press(st, ctx, 'R1'), ctx)[0]).toMatch(/GPS/);
  });
  test('GPS CONTROL: the approach RAIM prediction is pending, then available', () => {
    let st = press(loaded(), ctx, 'IDX', 'L4', 'R5');
    expect(screen(st, ctx)[10]).toMatch(/^KSAT {2}REQ PENDING/);
    st = fmsStep(st, air(at('CRP'), 355, 3000, 120), 1);
    expect(screen(st, ctx)[10]).toMatch(/^KSAT {2}AVAILABLE/);
  });
  test('the scratchpad: CLR DEL, DELETE and the message page', () => {
    let st = press(loaded(), ctx, 'AB', 'CLR');
    expect(st.scratch).toBe('A');
    st = press(st, ctx, 'CLR', 'CLR');
    expect(st.scratch).toBe('DELETE');
    st = press(st, ctx, 'CLR', 'MSG');
    expect(screen(st, ctx)[0]).toMatch(/MESSAGES/);
    expect(press(st, ctx, 'MSG').page.id).toBe('LEGS');
  });
  test('PERF INIT works out the gross weight', () => {
    const st = press(loaded(), ctx, 'PERF', 'L1', '2', 'L2', '2000', 'L4');
    expect(screen(st, ctx)[8]).toMatch(/10300 LB$/);
  });
  test('TUNE sends a NAV frequency to the radios', () => {
    const st = press(loaded(), ctx, 'TUN', '115.5', 'L3');
    expect(st.out).toEqual([{ type: 'nav1', freq: '115.50' }]);
  });
  test('a leg with no data base name is brought up the plan', () => {
    const st0 = fmsLoad(fmsInit({ date: DAY }), { origin: 'KNGP', rwy: '13R', dest: 'KCRP', appr: 'KCRP I13', apprTrans: 'CRP' });
    const k = ids(st0).indexOf('(INTC)');
    const row = (k % 5) + 1;
    let st = press(st0, ctx, 'LEGS', ...Array(Math.floor(k / 5)).fill('NEXT'), `L${row}`);
    expect(st.scratch).toBe('(INTC)');
    st = press(st, ctx, 'LEGS', 'L2');
    expect(fmsRead(st, ctx).msg).not.toMatch(/NOT IN DATA BASE/);
    expect(ids(st, 'mod')[1]).toBe('(INTC)');
  });
  test('TUNE 2/2 takes the flight ID', () => {
    let st = press(loaded(), ctx, 'TUN', 'NEXT', 'MNTNA02', 'L1');
    expect(st.flightId).toBe('MNTNA02');
    expect(screen(st, ctx).join(' ')).toMatch(/FLIGHT ID.*MNTNA02/);
    st = press(st, ctx, 'TOOLONG12', 'L1');
    expect(st.flightId).toBe('MNTNA02');
  });
  test('every page draws within the screen', () => {
    const pages = ['STATUS', 'POSINIT', 'INDEX', 'FPLN', 'LEGS', 'DIR', 'DEPARR', 'HOLD', 'HOLDLIST', 'PROG', 'GPSCTL', 'GPSPOS', 'FIX', 'PERF', 'PERFINIT', 'VNAVSETUP', 'FUELMGMT', 'FLTLOG', 'MSG', 'TUNE', 'DISPLAY', 'DATABASE', 'DEFAULTS', 'VORDME', 'ARRDATA', 'PILOTROUTES', 'SELECTWPT', 'DISPLAYADV'];
    pages.forEach((id) => {
      [1, 2, 3].forEach((n) => {
        const v = fmsRead({ ...loaded(), page: { id, n, which: 'act', icao: 'KSAT' } }, ctx);
        expect(v.rows).toHaveLength(6);
        v.rows.forEach((r) => {
          const wide = (a, b, c) => text(a).length + text(b).length + text(c).length;
          if (wide(r.L, r.C, r.R) > 24 || wide(r.l, r.c, r.r) > 24) throw new Error(`${id} ${n}: "${text(r.L)}|${text(r.C)}|${text(r.R)}" / "${text(r.l)}|${text(r.c)}|${text(r.r)}"`);
        });
      });
    });
  });
});

// Every RNAV (GPS) approach the FMS offers, against the figures read from its plate (plates.js).
describe('the RNAV (GPS) plates', () => {
  // eslint-disable-next-line global-require
  const { RNAV_PLATES } = require('./plates');
  // eslint-disable-next-line global-require
  const FMSDATA = require('./fmsdata').default;
  const R = Math.PI / 180;
  const brg = (a, b) => {
    const y = Math.sin((b.lon - a.lon) * R) * Math.cos(b.lat * R);
    const x = Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lon - a.lon) * R);
    return ((Math.atan2(y, x) / R) + 360) % 360;
  };
  test('every coded RNAV approach at the eight airports has its plate, and no plate lacks its procedure', () => {
    expect(RNAV_PLATES.map((p) => p.rnav).sort()).toEqual(Object.keys(FMSDATA.approaches).sort());
    expect(new Set(RNAV_PLATES.map((p) => p.plate)).size).toBe(RNAV_PLATES.length);
  });
  test.each(RNAV_PLATES.map((p) => [p.rnav, p]))('%s: the final approach fix, its altitude and the course are the plate\'s', (key, p) => {
    const proc = FMSDATA.approaches[key];
    expect(proc.airport).toBe(p.icao);
    const faf = proc.final.find((g) => (g.desc || '')[3] === 'F');
    expect(faf.fix).toBe(p.faf);
    expect(faf.alt1).toBe(p.fafAlt);
    const legs = apprLegs(key, null);
    const at = legs.find((g) => g.id === p.faf);
    const rw = legs.find((g) => g.t === 'rwy');
    const mag = (brg(at, rw) - airport(p.icao).magvar + 360) % 360;
    expect(Math.abs(((mag - p.crs + 540) % 360) - 180)).toBeLessThan(1.5);
    // The minimums as printed: a DA or MDA above its height above touchdown.
    Object.values(p.min).filter(Boolean).forEach((m) => {
      expect(m.alt).toBeGreaterThan(m.hat);
      expect(m.vis).toBeTruthy();
    });
    expect(p.amdt).toMatch(/^(Orig(-[A-Z])?|Amdt \d+[A-Z]?) \d\d[A-Z]{3}\d\d$/);
  });
});

describe('the pilot route list', () => {
  const ctx = ctxOf();
  const ids = (p) => p.legs.map((g) => g.id);
  const route = (name) => planFromRoute(PILOT_ROUTES.find((r) => r.name === name), f);
  const crp = placeIn(f, lookup('CRP'));
  const norm = (b) => ((b % 360) + 360) % 360;
  const fromCrp = (g) => { const q = placeIn(f, g); return [norm(bearing(crp, q) - (lookup('CRP').decl - f.magvar)), distance(crp, q)]; };
  const near = (legs, want) => legs.forEach((g, i) => {
    const [r, d] = fromCrp(g);
    expect([i, Math.abs(r - want[i][0]) < 0.5, Math.abs(d - want[i][1]) < 0.15]).toEqual([i, true, true]);
  });
  test('the Seagull routes go round the pilot waypoints that bound the area, from the one the course rules lead to', () => {
    expect(ids(route('NORTH'))).toEqual(['KNGP', 'CRP05', 'CRP10', 'CRP07', 'CRP06', 'CRP08', 'CRP10']);
    expect(ids(route('CENT'))).toEqual(['KNGP', 'CRP01', 'CRP02', 'CRP03', 'CRP04', 'CRP01']);
    expect(ids(route('SOUTH'))).toEqual(['KNGP', 'CRP01', 'CRP11', 'CRP12', 'CRP02', 'CRP01']);
    near(route('NORTH').legs.slice(1), [[100, 26], [100, 33], [100, 60], [76.7, 60], [72, 50], [100, 33]]);
    near(route('CENT').legs.slice(1), [[130, 33.8], [130, 60], [100, 60], [100, 33], [130, 33.8]]);
    near(route('SOUTH').legs.slice(1), [[130, 33.8], [141, 39], [156, 60], [130, 60], [130, 33.8]]);
    // North's far corner is where the THX 100R meets the CRP 60 DME arc.
    const thx = placeIn(f, lookup('THX'));
    expect(Math.abs(norm(bearing(thx, placeIn(f, lookup('CRP06'))) - (lookup('THX').decl - f.magvar)) - 100)).toBeLessThan(0.5);
  });
  test('Cheetah and the two Foxtrots are four corners each, all in the data base', () => {
    expect(ids(route('CHEETA'))).toEqual(['KNGP', 'CHET1', 'CHET2', 'CHET3', 'CHET4', 'CHET1']);
    expect(ids(route('NFOX'))).toEqual(['KNGP', 'NFOX1', 'NFOX2', 'NFOX3', 'NFOX4', 'NFOX1']);
    expect(ids(route('SFOX'))).toEqual(['KNGP', 'SFOX1', 'SFOX2', 'SFOX3', 'SFOX4', 'SFOX1']);
    // Counterclockwise from the north-west, the north and the west corner.
    const turn = (name) => { const q = route(name).legs.slice(1, 5).map((g) => placeIn(f, g)); let a = 0; q.forEach((p, i) => { const n = q[(i + 1) % 4]; a += p.x * n.y - n.x * p.y; }); return a; };
    ['CHEETA', 'NFOX', 'SFOX', 'CENT'].forEach((n) => expect([n, turn(n) > 0]).toEqual([n, true]));
    expect(lookup('CHET1').lat).toBeCloseTo(26 + 55.39 / 60, 4);
    expect(lookup('CHET1').lon).toBeCloseTo(-(97 + 21.31 / 60), 4);
    // A pilot waypoint is typed like any other, and DATA BASE shows what made it.
    let st = press(fmsInit({ date: DAY }), ctx, 'IDX', 'NEXT', 'R2', 'CRP01', 'L1');
    expect(screen(st, ctx).join('|')).toMatch(/PILOT WPT[\s\S]*CRP 130\.0.\/33\.8/);
    st = press(loaded(), ctx, 'DIR', 'CRP01', 'L1');
    expect(st.mod.legs.map((g) => g.id)).toContain('CRP01');
  });
  test('every coded flight plan is in the list, and every fix it names is in its route', () => {
    expect(CODED).toHaveLength(73);
    CODED.forEach((c) => {
      const plan = route(c.code);
      expect(plan.origin).toBe(`K${c.from}`);
      expect(plan.dest).toBe(`K${c.to}`);
      const have = ids(plan);
      const lost = routeTokens(c.route).filter((t) => t.fix && t.fix !== 'K4MOA' && !have.includes(t.fix) && !have.includes(`K${t.fix}`)).map((t) => t.fix);
      expect([c.code, lost]).toEqual([c.code, []]);
      // No two legs share a name unless they are the same place.
      const clash = plan.legs.filter((g, i) => plan.legs.slice(i + 1).some((h) => h.id === g.id && h.lat !== g.lat)).map((g) => g.id);
      expect([c.code, clash]).toEqual([c.code, []]);
    });
  });
  test('an airway is flown fix by fix, and an arrival is the data base\'s', () => {
    expect(ids(route('GEE-6'))).toEqual(['KNGP', 'JETTY', 'LOCOE', 'JIMIE', 'BRO']);
    expect(ids(route('HILLS-2R')).slice(0, 2)).toEqual(['KSAT', 'SAT']);
    expect(route('HILLS-2').star).toMatch(/^LEMIG\d$/);
    expect(ids(route('HILLS-2')).slice(-3)).toEqual(['WENDL', 'ELKAY', 'SAT']);
    expect(ids(route('FUNKY-2'))).toEqual(['KNGP', 'NGP01', 'NGP02', 'NGP03']);
  });
  test('INDEX 2/2, ROUTE MENU, the list: a route goes to SEC FPLN, then ACTIVATE and EXEC', () => {
    let st = press(fmsInit({ date: DAY }), ctx, 'IDX', 'NEXT', 'R1');
    expect(screen(st, ctx)[0]).toMatch(/ROUTE MENU/);
    st = press(st, ctx, 'L1');
    expect(screen(st, ctx)[0]).toMatch(/PILOT ROUTE LIST/);
    expect(text(fmsRead(st, ctx).rows[0].l)).toBe('<AGGIE-1');
    const names = [];
    let page = st;
    for (let n = 0; n < Number(fmsRead(st, ctx).pageNo.split('/')[1]); n += 1) {
      fmsRead(page, ctx).rows.slice(0, 4).forEach((r) => names.push(text(r.l).slice(1)));
      fmsRead(page, ctx).rows.slice(0, 4).forEach((r) => names.push(text(r.r).slice(0, -1)));
      page = press(page, ctx, 'NEXT');
    }
    expect(names.filter(Boolean).sort()).toEqual(PILOT_ROUTES.map((r) => r.name).sort());
    st = press(st, ctx, 'L1');
    expect(screen(st, ctx)[0]).toMatch(/SEC FPLN AGGIE-1/);
    st = press(st, ctx, 'R5', 'EXEC');
    expect(st.act.dest).toBe('KCLL');
    expect(st.act.legs.map((g) => g.id)).toContain('PSX');
  });
  test('ACT STORE keeps the active plan under a name', () => {
    let st = press(loaded(), ctx, 'IDX', 'NEXT', 'R1', 'L1');
    expect(text(fmsRead(st, ctx).rows[5].l)).toBe('<KNGPKSAT');
    st = press(st, ctx, 'MYRTE', 'L6', 'L6');
    expect(st.stored.map((x) => x.name)).toEqual(['MYRTE']);
  });
  test('a route named on the ROUTE line is asked for, then loaded: a modification on the active plan', () => {
    let st = press(fmsInit({ date: DAY }), ctx, 'FPLN', 'CENT', 'L2');
    expect(screen(st, ctx).join('|')).toMatch(/LOAD NEW ROUTE/);
    expect(screen(st, ctx)[0]).toMatch(/MOD FPLN/);
    expect(text(fmsRead(st, ctx).rows[5].l)).toBe('<YES');
    expect(press(st, ctx, 'R6').mod).toBeNull();
    st = press(st, ctx, 'L6');
    expect(st.mod.legs.map((g) => g.id)).toEqual(['KNGP', 'CRP01', 'CRP02', 'CRP03', 'CRP04', 'CRP01']);
    expect(text(fmsRead(st, ctx).rows[1].l)).toBe('CENT');
    expect(fmsRoute(st, ctx).lines.every((l) => l.mod)).toBe(true);
    // South over an active Central: the active plan stays, and only the legs that differ are
    // drawn as the modification.
    st = press(st, ctx, 'EXEC', 'FPLN', 'SOUTH', 'L2', 'L6');
    const { lines } = fmsRoute(st, ctx);
    expect(lines.filter((l) => !l.mod)).toHaveLength(5);
    expect(lines.filter((l) => l.mod)).toHaveLength(4);
    expect(press(fmsInit({ date: DAY }), ctx, 'FPLN', 'NOPE', 'L2').err).toBe('NOT IN DATA BASE');
  });
  test('the second plan is on the map apart from the active one', () => {
    const st = press(fmsInit({ date: DAY }), ctx, 'IDX', 'NEXT', 'R1', 'L1', 'L1');
    expect(fmsRoute(st, ctx).lines).toHaveLength(0);
    expect(fmsRoute(st, ctx).sec.lines.length).toBeGreaterThan(3);
  });
  test('a plan not yet executed has no green on the map', () => {
    const st = press(fmsInit({ date: DAY }), ctx, 'FPLN', 'CENT', 'L2', 'L6');
    expect(fmsRoute(st, ctx).points.some((p) => p.to)).toBe(false);
    expect(fmsRoute(press(st, ctx, 'EXEC'), ctx).points.filter((p) => p.to).map((p) => p.id)).toEqual(['CRP01']);
  });
  test('Cabaniss is in the data base, and the runways follow the approaches as visual approaches', () => {
    expect(airport('KNGW')).toBeTruthy();
    expect(runwaysOf('KNGW').length).toBeGreaterThan(1);
    const names = arrivalsOf('KCRP').map((a) => a.name);
    expect(names.indexOf('RW13')).toBeGreaterThan(names.indexOf('ILS13'));
    expect(names.slice(-runwaysOf('KCRP').length).every((n) => n.startsWith('RW'))).toBe(true);
    expect(arrivalsOf('KNGW').map((a) => a.name)).toEqual(runwaysOf('KNGW').map((r) => `RW${r}`));
    const [rx, rw] = apprLegs('VIS KNGW 13', null);
    expect([rx.id, rw.id]).toEqual(['RX13', 'RW13']);
    expect(distance(placeIn(f, rx), placeIn(f, rw))).toBeCloseTo(5, 1);
    const off = bearing(placeIn(f, rx), placeIn(f, rw)) - bearing(placeIn(f, rw), placeIn(f, runway('KNGW', '31')));
    expect(Math.abs(((off + 540) % 360) - 180)).toBeLessThan(0.5);
  });
  test('FIX INFO: direct to the reference, and a radial, a distance and an abeam fix on the plan', () => {
    const at = { ...ctx, ac: { ...ctx.ac, ...placeIn(f, airport('KNGP')), hdg: 130 }, onGround: false, gs: 180 };
    let st = press(fmsInit({ date: DAY }), at, 'FPLN', 'SOUTH', 'L2', 'L6', 'EXEC', 'IDX', 'R3', 'CRP', 'L1');
    const crp = placeIn(f, lookup('CRP'));
    expect(fmsFix(st, at).crs).toBeCloseTo(bearing(at.ac, crp), 3);
    expect(fmsFix(st, at).dist).toBeCloseTo(distance(at.ac, crp), 3);
    // South goes CRP01 (CRP 130/33.8), CRP11 (141/39), CRP12 (156/60): the 45 NM circle crosses
    // the leg from CRP11 to CRP12.
    st = press(st, at, '4', '5', 'L3');
    let x = fmsFix(st, at);
    expect(x.hit.dis).toBeCloseTo(45, 1);
    const [p1, p11] = ['CRP01', 'CRP11'].map((id) => placeIn(f, lookup(id)));
    expect(x.hit.dist).toBeCloseTo(distance(at.ac, p1) + distance(p1, p11) + distance(p11, x.hit.at), 1);
    expect(screen(st, at).join('|')).toMatch(/45\.0/);
    expect(fmsRoute(st, at).fixes[0].radius).toBe(45);
    // The radial to CRP12 (CRP 156/60) crosses the plan at CRP12 or before it.
    const rad = Math.round(bearing(crp, placeIn(f, lookup('CRP12'))));
    st = press(st, at, ...String(rad).padStart(3, '0').split(''), 'L2');
    x = fmsFix(st, at);
    expect(Math.abs(x.hit.rad - rad)).toBeLessThan(0.01);
    st = press(st, at, 'L4');
    expect(fmsFix(st, at).by.kind).toBe('abeam');
    expect(fmsFix(press(st, at, 'CLR', 'L2'), at).hit).toBeNull();
    expect(press(st, at, 'CLR', 'L1').fixes[0].ref).toBeNull();
  });
  test('RW and RX alone are the arrival airport\'s; a distance circle is drawn with no crossing; FIX pages', () => {
    const none = press(fmsInit({ date: DAY }), ctx, 'IDX', 'R3', 'RX13', 'L1');
    expect(none.err).toBe('NOT IN DATA BASE');
    let st = fmsLoad(fmsInit({ date: DAY }), { origin: 'KNGP', dest: 'KNGW' });
    st = press(st, ctx, 'IDX', 'R3');
    expect(fmsRead(st, ctx).pageNo).toBe('1/2');
    st = press(st, ctx, 'RW13', 'L1', '1', 'L3', 'NEXT', 'RW31', 'L1', '1', 'L3');
    expect(st.err).toBeNull();
    const { fixes } = fmsRoute(st, ctx);
    expect(fixes.map((x) => x.radius)).toEqual([1, 1]);
    expect(distance(fixes[0].ref, placeIn(f, runway('KNGW', '13')))).toBeLessThan(0.01);
    expect(distance(fixes[1].ref, placeIn(f, runway('KNGW', '31')))).toBeLessThan(0.01);
    expect(fmsRead(st, ctx).pageNo).toBe('2/3');
    st = press(st, ctx, 'NEXT', 'KNGW', 'L1', '2', 'L3');
    expect(fmsRoute(st, ctx).fixes.map((x) => x.radius)).toEqual([1, 1, 2]);
    expect(fmsRead(st, ctx).pageNo).toBe('3/4');
    // Another destination: every fix stays where it was made, and a new one of the same name is
    // the new airport's.
    let moved = { ...st, act: { ...st.act, dest: 'KCRP' } };
    expect(fmsRoute(moved, ctx).fixes.map((x) => x.radius)).toEqual([1, 1, 2]);
    expect(distance(fmsRoute(moved, ctx).fixes[0].ref, placeIn(f, runway('KNGW', '13')))).toBeLessThan(0.01);
    moved = press(moved, ctx, 'NEXT', 'RW13', 'L1', '1', 'L3');
    expect(distance(fmsRoute(moved, ctx).fixes[3].ref, placeIn(f, runway('KCRP', '13')))).toBeLessThan(0.01);
    // A runway both airports have: SELECT WPT asks which, the origin's first.
    let ask = press(fmsLoad(fmsInit({ date: DAY }), { origin: 'KNGP', dest: 'KNGW' }), ctx, 'IDX', 'R3', 'RW18', 'L1');
    expect(screen(ask, ctx)[0]).toMatch(/SELECT WPT/);
    expect(text(fmsRead(ask, ctx).rows[1].l)).toMatch(/RW18 +KNGP/);
    expect(text(fmsRead(ask, ctx).rows[3].l)).toMatch(/RW18 +KNGW/);
    ask = press(ask, ctx, 'L2');
    expect(fmsRead(ask, ctx).id).toBe('FIX');
    expect(distance(fmsFix(ask, ctx).ref, placeIn(f, runway('KNGP', '18')))).toBeLessThan(0.01);
    // The same question on LEGS, DIR and FPLN.
    const both = fmsLoad(fmsInit({ date: DAY }), { origin: 'KNGP', dest: 'KNGW' });
    const at18 = (icao) => placeIn(f, runway(icao, '18'));
    [['LEGS', 'L2'], ['DIR', 'L1'], ['FPLN', 'R4']].forEach(([page, key]) => {
      ['KNGP', 'KNGW'].forEach((icao, k) => {
        let q = press(both, ctx, page, 'RW18', key);
        expect([page, fmsRead(q, ctx).id]).toEqual([page, 'SELECTWPT']);
        q = press(q, ctx, k ? 'L4' : 'L2');
        expect([page, fmsRead(q, ctx).id]).toEqual([page, page === 'DIR' ? 'LEGS' : page]);
        const g = q.mod.legs.find((x) => x.id === 'RW18');
        expect(distance(placeIn(f, g), at18(icao))).toBeLessThan(0.01);
      });
    });
    // The visual approach: RX, then a 3.0 degree path to the runway.
    const [, rw] = apprLegs('VIS KNGW 13', null);
    expect(rw.ang).toBe(3);
    st = press(st, ctx, 'DIR', 'RX13', 'L1');
    expect(st.mod.legs.map((g) => g.id)).toContain('RX13');
    st = press(fmsLoad(fmsInit({ date: DAY }), { origin: 'KNGP', dest: 'KNGW' }), ctx, 'IDX', 'R3', 'KNGW', 'L1', '2', 'L3');
    expect(fmsRoute(st, ctx).fixes[0].radius).toBe(2);
  });
});

describe('approaches as the CIFP codes them', () => {
  const idsOf = (key, trans) => apprLegs(key, trans).map((g) => `${g.id}${g.t === 'hold' ? '(H)' : g.t === 'pt' ? '(PT)' : ''}`);
  test('a procedure turn coded before a course back to its fix, or first, or at a navaid on the final', () => {
    expect(idsOf('KVCT S13', 'PSX').slice(0, 5)).toEqual(['PSX', 'VCT', '(INTC)(PT)', 'VCT', 'RW13']);
    expect(idsOf('KCRP S18', 'CRP').slice(0, 3)).toEqual(['CRP', '(INTC)(PT)', 'CRP']);
    expect(idsOf('KVCT I13', 'PSX').slice(0, 6)).toEqual(['PSX', 'VCT', '(INTC)(PT)', 'CFLFN', 'HEMKU', 'RW13']);
  });
  test('after a course reversal at one of the final\'s fixes the final goes on from that fix', () => {
    expect(idsOf('KMFE I32', 'MFE').slice(0, 5)).toEqual(['MFE', 'GASHS', 'GASHS(H)', 'GASHS', 'RW32']);
    expect(apprLegs('KMFE I32', 'MFE')[2].hold.once).toBe(true);
    // The missed approach's hold is held until the exit is asked for.
    expect(apprLegs('KMFE I32', 'MFE').find((g) => g.seg === 'missed' && g.t === 'hold').hold.once).toBeUndefined();
  });
});

describe('two localizers on one frequency', () => {
  test('the one received is the one whose front course the aircraft is on', () => {
    const tune = tuneNav('110.30');
    const rw = at('KCRP');
    const out = (brg, d) => ({ x: rw.x + Math.sin(brg * Math.PI / 180) * d, y: rw.y + Math.cos(brg * Math.PI / 180) * d, alt: 2000 });
    // North-west of the field, on the ILS 13's final: I-CRP, though I-EKI's antenna is nearer.
    expect(receiveIn({ frame: f }, tune, '1', out(312, 6), 132, '110.30').ident).toBe('I-CRP');
    expect(receiveIn({ frame: f }, tune, '1', out(132, 6), 312, '110.30').ident).toBe('I-EKI');
    // Down to the runway's end, where the other localizer's antenna is passed.
    const thr = placeIn(f, runway('KCRP', '31'));
    expect(receiveIn({ frame: f }, tune, '1', { ...thr, alt: 100 }, 312, '110.30').ident).toBe('I-EKI');
    expect(receiveIn({ frame: f }, tune, '1', { ...placeIn(f, runway('KCRP', '13')), alt: 100 }, 132, '110.30').ident).toBe('I-CRP');
  });
});
