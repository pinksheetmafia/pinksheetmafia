// The approaches: a plate's procedure (plates.js, the CIFP's legs or the plate's own) laid out in
// its airport's frame (navdb.js), where it starts, what the radios are set to, and how it goes.
// Pure, so approachModel.test.js pins it.

import { angleDiff, bearing, distance, norm360 } from '../inav/inavModel';
import {
  CYCLE_ID, NAVDATA, along, courseIn, fixIn, frameAt, frameOf, localizerIn, localizerRec, navaidIn, navaidRec, radialOf,
  onRadialOf, runwayIn,
} from './navdb';
import { CYCLE, MAGVAR } from './plates';

const RAD = Math.PI / 180;

// ---- CRP's frame: the navigation page's (CRP the origin, the variation MAGVAR).
const CRP = NAVDATA.navaids.CRP;
export const CRP_FRAME = frameAt(CRP.lat, CRP.lon, MAGVAR);
export const CRP_CTX = { frame: CRP_FRAME };
// From another frame about CRP whose north is `north` degrees east of true (the Primary trainer's
// is CRP's 9°) into CRP's: the position turned, the heading with it.
export function inFrame(s, north) {
  const a = (north - MAGVAR) * RAD;
  return { ...s, x: s.x * Math.cos(a) + s.y * Math.sin(a), y: -s.x * Math.sin(a) + s.y * Math.cos(a), hdg: norm360(s.hdg + north - MAGVAR) };
}

// ---- A plate flown as one of its kinds (ILS, LOC, VOR, TACAN…): the frame, the legs, the final
// approach fix and missed approach point, the runway, the localizer if any, the minimums.
function locKeyOf(plate, legs) {
  if (plate.loc) return plate.loc;
  const id = legs.map((g) => g.navaid).find((n) => n && /^I/.test(n) && !navaidRec(n)?.freq);
  if (!id) return null;
  const all = NAVDATA.localizers;
  return Object.keys(all).find((k) => k === `${plate.icao} ${id}` || all[k].ident === id) || null;
}
const procs = new Map();
export function procOf(plate, kind) {
  const key = `${plate.id}:${kind}`;
  if (procs.has(key)) return procs.get(key);
  const k = plate.kinds[kind];
  const raw = typeof k.proc === 'string' ? NAVDATA.procedures[k.proc] : k.proc;
  const f = frameOf(plate.icao);
  const at = (id) => fixIn(f, id, plate.icao);
  let transitions = Object.entries(raw.transitions || {}).map(([id, legs]) => ({ id, label: `Via ${id}`, iaf: id, legs }));
  // A plate with no transitions starts at the final's first fix.
  if (!transitions.length) transitions = [{ id: raw.final[0].fix, label: `Via ${raw.final[0].fix}`, iaf: raw.final[0].fix, legs: [] }];
  const fafIdx = raw.final.findIndex((g) => (g.desc || '')[3] === 'F');
  const mapLeg = raw.final[raw.final.length - 1];
  const holdLeg = [...raw.missed].reverse().find((g) => g.fix);
  const lk = locKeyOf(plate, raw.final);
  const loc = lk && localizerRec(lk) ? localizerIn(f, lk) : null;
  const finalCrs = courseIn(f, mapLeg.crs, mapLeg.navaid);
  const p = {
    plate, kind, f, at, raw, min: k.min, short: k.short, tacan: !!k.tacan, transitions, loc,
    faf: fafIdx >= 0 ? { id: raw.final[fafIdx].fix, at: at(raw.final[fafIdx].fix), alt: raw.final[fafIdx].alt1 } : null,
    map: { id: mapLeg.fix, at: at(mapLeg.fix) },
    finalU: { x: Math.sin(finalCrs * RAD), y: Math.cos(finalCrs * RAD) },
    finalCrs: mapLeg.crs,
    missedFix: holdLeg ? holdLeg.fix : null,
    runway: runwayIn(f, plate.icao, plate.runway),
  };
  procs.set(key, p);
  return p;
}

// ---- The plan view: each leg drawn as the procedure flies it, from where the last ended.
const unitOf = (b) => ({ x: Math.sin(b * RAD), y: Math.cos(b * RAD) });
const dot = (a, b) => a.x * b.x + a.y * b.y;
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
// Where a ray from `p` along `b` meets the line through `q` along `c`, if ahead within `far`.
function meet(p, b, q, c, far = 25) {
  const u = unitOf(b);
  const v = unitOf(c);
  const den = u.x * v.y - u.y * v.x;
  if (Math.abs(den) < 1e-6) return null;
  const w = sub(q, p);
  const t = (w.x * v.y - w.y * v.x) / den;
  return t > 0.05 && t < far ? along(p, b, t) : null;
}
function arcPts(f, st, rho, from, to, turn) {
  const span = turn === 'L' ? -norm360(from - to) : norm360(to - from);
  const n = Math.max(2, Math.ceil(Math.abs(span) / 3));
  const pts = [];
  for (let i = 1; i <= n; i += 1) pts.push(onRadialOf(f, st, from + (span * i) / n, rho));
  return pts;
}
// A semicircle of radius `r` from `p` about the centre `r` off to the side `side` (a bearing),
// turning `dir` (1 right, -1 left).
function halfTurn(p, side, r, dir) {
  const c = along(p, side, r);
  const a0 = bearing(c, p);
  const pts = [];
  for (let i = 1; i <= 12; i += 1) {
    const a = (a0 + dir * 15 * i) * RAD;
    pts.push({ x: c.x + r * Math.sin(a), y: c.y + r * Math.cos(a) });
  }
  return pts;
}
// A holding pattern on its fix: inbound course (in the frame), turns right or left, legs of
// `legNm`, turns about 0.8 NM across.
export function holdPts(fix, inbound, right, legNm) {
  const r = 0.4;
  const dir = right ? 1 : -1;
  const side = inbound + 90 * dir;
  const pts = [fix, ...halfTurn(fix, side, r, dir)];
  const out1 = along(pts[pts.length - 1], inbound + 180, legNm);
  pts.push(out1, ...halfTurn(out1, side + 180, r, dir));
  pts.push(fix);
  return pts;
}
const legNmOf = (g) => (g.dist == null ? 2.5 : g.time ? g.dist * 2.5 : g.dist);

// Lay out `legs` from `start` (a point, or null to begin at the first fix): `lines` (polylines
// with `kind`), `fixes` met. `kind` names the segment: feeder, final or missed. `then`, the legs
// that follow (a transition's final), tells a procedure turn its inbound course.
function layout(P, legs, start, kind, startAlt, then = []) {
  const { f, at } = P;
  const lines = [];
  const fixes = [];
  let pts = start ? [start] : [];
  let cur = start;
  const flush = () => {
    if (pts.length > 1) lines.push({ kind, pts });
    pts = cur ? [cur] : [];
  };
  const to = (p) => {
    if (!p) return;
    if (!cur) pts = [p];
    else pts.push(p);
    cur = p;
  };
  const mark = (id) => {
    if (id && !/^RW/.test(id) && !fixes.some((x) => x.id === id)) fixes.push({ id, at: at(id) });
  };
  legs.forEach((g, i) => {
    const fx = g.fix ? at(g.fix) : null;
    const crsF = g.crs != null ? courseIn(f, g.crs, g.navaid) : null;
    // A route that opens on a course reversal or a hold starts over its fix.
    if (!cur && fx && g.pt !== 'IF') {
      cur = fx;
      pts = [fx];
      if (g.pt !== 'PI' && g.pt[0] !== 'H') return mark(g.fix);
    }
    switch (g.pt) {
      case 'IF':
        flush();
        cur = fx;
        pts = [fx];
        break;
      case 'TF':
      case 'DF':
        to(fx);
        break;
      case 'CF': {
        if (cur && fx && crsF != null) {
          // Onto the course before the fix: an intercept where the aircraft is off it.
          const off = Math.abs((cur.x - fx.x) * Math.cos(crsF * RAD) - (cur.y - fx.y) * Math.sin(crsF * RAD));
          if (off > 0.3) {
            const foot = along(fx, crsF, dot(sub(cur, fx), unitOf(crsF)));
            const lead = Math.min(1.5, distance(foot, fx) * 0.5);
            if (dot(sub(fx, foot), unitOf(crsF)) > lead) to(along(foot, crsF, lead));
          }
        }
        to(fx);
        break;
      }
      case 'AF': {
        const st = navaidIn(f, g.navaid);
        const from = cur ? radialOf(f, st, cur) : g.theta;
        arcPts(f, st, g.rho, from, g.theta, g.turn).forEach(to);
        break;
      }
      case 'PI': {
        // A procedure turn at its fix: out on the reciprocal of the inbound course, the barb
        // (the leg's course), a turn away from the course, back in at 45° to the course.
        const next = [...legs.slice(i + 1), ...then].find((x) => x.pt === 'CF');
        if (!next || !cur) break;
        const inb = courseIn(f, next.crs, next.navaid);
        const p1 = along(cur, inb + 180, 2);
        to(p1);
        const p2 = along(p1, crsF, 2.5);
        to(p2);
        // The barb leaves the course to one side; the turn back goes on away from it.
        const sideOf = angleDiff(crsF, inb + 180) > 0 ? 1 : -1;
        halfTurn(p2, crsF + 90 * sideOf, 0.5, sideOf).forEach(to);
        const hit = meet(cur, crsF + 180, fx || p1, inb);
        if (hit) to(hit);
        break;
      }
      case 'HF':
      case 'HM':
      case 'HA': {
        flush();
        lines.push({ kind: kind === 'missed' ? 'hold' : 'hold-feeder', pts: holdPts(fx, crsF, g.turn !== 'L', legNmOf(g)) });
        cur = fx;
        pts = [fx];
        break;
      }
      case 'CA': {
        const nm = Math.min(3, Math.max(1, ((g.alt1 || 0) - (startAlt || 0)) / 400));
        to(along(cur, crsF, nm));
        break;
      }
      case 'VI':
      case 'VA':
      case 'VM': {
        const next = legs[i + 1];
        const nf = next && next.fix ? at(next.fix) : null;
        const hit = nf && next.crs != null && meet(cur, crsF, nf, courseIn(f, next.crs, next.navaid));
        to(hit || along(cur, crsF, 2));
        break;
      }
      default:
        if (fx) to(fx);
    }
    mark(g.fix);
  });
  flush();
  return { lines, fixes, end: cur };
}

// Everything the plate draws: every transition, the final, the runway, the missed approach and
// its hold. Lines `kind`: feeder, final, runway, missed, hold (and hold-feeder, a hold in lieu of
// a procedure turn).
export function planOf(P) {
  const lines = [];
  const points = [];
  const add = (r, group) => {
    lines.push(...r.lines);
    r.fixes.forEach((x) => { if (!points.some((p) => p.id === x.id)) points.push({ ...x, group }); });
  };
  P.transitions.forEach((tr) => add(layout(P, tr.legs, null, 'feeder', 0, P.raw.final), 'approach'));
  const fin = layout(P, P.raw.final, null, 'final');
  add(fin, 'approach');
  if (P.runway) lines.push({ kind: 'runway', pts: [P.runway.thr, P.runway.endAt] });
  add(layout(P, P.raw.missed, fin.end, 'missed', P.min.alt), 'missed');
  return { lines, points };
}

// ---- Where a transition starts: over its IAF at its altitude, 150 KIAS (NATOPS §18.3.8: slow to
// 150 when cleared for the approach), heading along its first leg; and the radios set for it.
export function transitionStart(P, id) {
  const tr = P.transitions.find((x) => x.id === id) || P.transitions[0];
  const legs = tr.legs.length ? tr.legs : P.raw.final;
  const first = legs[0];
  const at = P.at(first.fix);
  const next = first.pt === 'PI' || first.pt === 'HF' ? first : legs[1];
  const after = next ? [...legs.slice(legs.indexOf(next) + 1), ...P.raw.final].find((g) => g.pt === 'CF') : null;
  let hdg = courseIn(P.f, P.finalCrs, null);
  if (next && next.pt === 'PI' && after) hdg = norm360(courseIn(P.f, after.crs, after.navaid) + 180);
  else if (next && next.pt === 'HF') hdg = courseIn(P.f, next.crs, next.navaid);
  else if (next && next.pt === 'AF') hdg = norm360(bearing(navaidIn(P.f, next.navaid).at, at) + (next.turn === 'L' ? -90 : 90));
  else if (next && (next.pt === 'VI' || next.pt === 'VA')) hdg = courseIn(P.f, next.crs, next.navaid);
  else if (next && next.fix) hdg = bearing(at, P.at(next.fix));
  const alt = first.alt1 || (legs[1] && legs[1].alt1) || (P.faf && P.faf.alt);
  return { tr, at, hdg, alt, radios: radiosFor(P, tr) };
}

// The radios as the run starts (§20.3.1.3.1): NAV 1 on the station the first legs are flown on,
// with the approach's own (its localizer, or the final's station) preset; NAV 2 the other way
// round; the TACAN on a TACAN or VORTAC the procedure uses, else the airport's nearest; the NAV
// source the first legs' (TACAN where only a TACAN serves them); the course theirs.
function radiosFor(P, tr) {
  const legs = [...tr.legs, ...P.raw.final];
  const freqOf = (id) => {
    if (!id) return null;
    if (P.loc && P.loc.ident.replace('-', '') === id.replace('-', '')) return P.loc.freq;
    const n = navaidRec(id);
    return n && n.freq ? n.freq : null;
  };
  const tacanOf = (id) => {
    const n = id && navaidRec(id);
    return n && n.chan && (n.kind === 'TACAN' || n.kind === 'VORTAC') ? n.chan : null;
  };
  const guide = legs.find((g) => g.navaid && g.crs != null && g.pt !== 'PI');
  const finalNav = P.raw.final.map((g) => g.navaid).find(Boolean);
  const own = P.loc ? P.loc.freq : freqOf(finalNav);
  const first = guide ? freqOf(guide.navaid) : null;
  const nearest = Object.values(NAVDATA.navaids).filter((n) => n.kind === 'TACAN' || n.kind === 'VORTAC')
    .map((n) => [n, distance(navaidIn(P.f, n.ident).at, { x: 0, y: 0 })]).sort((a, b) => a[1] - b[1])[0][0].chan;
  const tacan = legs.map((g) => tacanOf(g.navaid)).find(Boolean) || nearest;
  // A TACAN approach (a VOR or TACAN plate flown as its TACAN) is flown on the TACAN.
  const tacanOnly = !!guide && !!tacanOf(guide.navaid) && (P.tacan || !first);
  const nav1 = first || own || null;
  return {
    nav1: { active: nav1, preset: own || nav1 },
    nav2: { active: own || nav1, preset: nav1 },
    tacan: tacanOnly ? tacanOf(guide.navaid) : tacan,
    source: tacanOnly ? 'TCN' : 'VOR1',
    crs: guide ? guide.crs : P.finalCrs,
    brg1: 'VOR1', brg2: 'TCN',
  };
}

// ---- The weather, and seeing the runway.
// The ceiling (feet above the touchdown zone) and the visibility (statute miles): with `mode`
// 'random' about half the approaches break out above minimums and half do not; 'out' always
// breaks out, 'missed' never does. The weather is the site's, not any forecast.
export function weatherOf(mode, min, random = Math.random) {
  const out = mode === 'out' || (mode !== 'missed' && random() < 0.5);
  if (out) return { out: true, ceiling: Math.round(min.hat + 100 + random() * 500), vis: 2 + Math.round(random() * 3) };
  return { out: false, ceiling: Math.round(min.hat * (0.3 + random() * 0.4)), vis: 0.5 };
}
const NM_PER_SM = 0.869;
// Under the ceiling, the threshold within the visibility and no more than 45° off the nose.
export function runwayInSight(P, w, s) {
  const rw = P.runway;
  if (s.alt - rw.elev > w.ceiling) return false;
  return distance(s, rw.thr) <= w.vis * NM_PER_SM + 0.1 && Math.abs(angleDiff(bearing(s, rw.thr), s.hdg)) < 45;
}

// Along the final course: NM to the missed approach point (negative past it), and off it.
export const toMap = (P, p) => dot(sub(P.map.at, p), P.finalU);
const offFinal = (P, p) => Math.abs((p.x - P.map.at.x) * P.finalU.y - (p.y - P.map.at.y) * P.finalU.x);

// ---- How the approach goes. `p` is what was kept (null at first); `s` the aircraft now.
// Phases: 'approach'; 'visual' once the runway is in sight inside the FAF (land); 'missed' at
// the DA, or at the MAP at or below the MDA, with no runway in sight (fly the published missed
// approach); 'done', `how` 'landed' (over the threshold below 100 ft with the runway in sight) or
// 'missed' (at the missed approach's holding fix). `calls` are said once each, in order.
export function approachProgress(P, w, p, s) {
  const q = p || { phase: 'approach', calls: [] };
  if (q.phase === 'done') return q;
  const say = (next, call) => (next.calls.includes(call) ? next : { ...next, calls: [...next.calls, call] });
  if (q.phase === 'missed') {
    return P.missedFix && distance(s, P.at(P.missedFix)) < 0.6 ? { ...q, phase: 'done', how: 'missed' } : q;
  }
  const { min } = P;
  const d = toMap(P, s);
  const fafD = P.faf ? toMap(P, P.faf.at) : 6;
  const inside = d <= fafD + 0.2 && d > -1.5 && offFinal(P, s) < 2;
  let next = q;
  if (inside && next.phase === 'approach' && runwayInSight(P, w, s)) next = say({ ...next, phase: 'visual' }, 'Runway in sight');
  if (inside && next.phase === 'approach') {
    if (s.alt <= min.alt + 100) next = say(next, `100 above ${min.kind === 'DA' ? 'DA' : 'MDA'}`);
    const atMap = min.kind === 'DA' ? s.alt <= min.alt : d <= 0;
    if (atMap) next = say({ ...next, phase: 'missed' }, 'Minimums, no runway: missed approach');
  }
  if (next.phase === 'visual' && P.runway) {
    const ru = unitOf(P.runway.crs);
    const past = dot(sub(s, P.runway.thr), ru);
    const side = Math.abs((s.x - P.runway.thr.x) * ru.y - (s.y - P.runway.thr.y) * ru.x);
    if (past >= 0 && side < 0.3 && s.alt - P.runway.elev < 100) return { ...next, phase: 'done', how: 'landed' };
  }
  return next;
}

// At or below the minimums: the PFD's boxed MIN (NATOPS §20.3, the minimum altitude annunciator).
export const atMinimums = (P, s) => s.alt <= P.min.alt;

export const cycleNote = `FAA d-TPP and CIFP, cycle ${CYCLE.id} (${CYCLE.from} to ${CYCLE.to}). Practice only, not for navigation.`;
export const DATA_CYCLE = CYCLE_ID;
