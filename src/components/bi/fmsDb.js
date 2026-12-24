// The FMS's navigation database: what a flight plan can name (fmsdata.js and navdata.js, both
// generated from the FAA CIFP by tools/cifp-extract.py), and its procedures turned into flight
// plan legs. Pure; fms.test.js.
//
// A leg: { t, id, lat, lon } with t 'wp' (a waypoint), 'apt' (the origin airport), 'rwy' (a
// runway threshold), 'alt' (a course flown to an altitude, shown as the altitude in brackets),
// 'hold' (HOLD AT its fix), 'disc' (a discontinuity) or 'dir' (where a direct-to began). `alt` is
// its altitude { a, d } with d 'A' at or above, 'B' at or below, '' at; `spd` knots; `ang` the
// coded path angle; `seg` the part of the plan it came with (sid, star, appr, missed); `via` what
// the FPLN page shows it flown by.

import FMSDATA from './fmsdata';
import NAVDATA from './navdata';
import { PILOT_WPTS } from './pilotWpts';
import { placeIn } from './navdb';

export const DB_CYCLE = FMSDATA.cycle;
const rec = (id, r, kind) => ({ id, lat: r.lat, lon: r.lon, kind, decl: r.decl == null ? null : r.decl });

// A waypoint, navaid or airport by ident, or null.
export function lookup(id) {
  if (!id) return null;
  if (PILOT_WPTS[id]) return { id, lat: PILOT_WPTS[id].lat, lon: PILOT_WPTS[id].lon, kind: 'pilot', decl: null };
  if (FMSDATA.navaids[id]) return rec(id, FMSDATA.navaids[id], 'navaid');
  if (FMSDATA.waypoints[id]) return { id, lat: FMSDATA.waypoints[id][0], lon: FMSDATA.waypoints[id][1], kind: 'wp', decl: null };
  if (FMSDATA.airports[id]) return rec(id, FMSDATA.airports[id], 'apt');
  if (NAVDATA.navaids[id]) return rec(id, NAVDATA.navaids[id], 'navaid');
  if (NAVDATA.fixes[id]) return rec(id, NAVDATA.fixes[id], 'wp');
  return null;
}
export const pilotWpt = (id) => PILOT_WPTS[id] || null;
export const navaidOf = (id) => FMSDATA.navaids[id] || NAVDATA.navaids[id] || null;
export const airport = (id) => FMSDATA.airports[id] || null;
export const runwaysOf = (icao) => Object.keys(FMSDATA.runways).filter((k) => k.startsWith(`${icao} `)).map((k) => k.slice(5)).sort();
export const runway = (icao, rw) => FMSDATA.runways[`${icao} ${rw}`] || null;
const idsOf = (group, icao) => Object.values(group).filter((p) => p.airport === icao).map((p) => p.id).sort();
export const sidsOf = (icao) => idsOf(FMSDATA.sids, icao);
export const starsOf = (icao) => idsOf(FMSDATA.stars, icao);

// ---- Approaches. The navaid ones are navdata.js's; the RNAV (GPS) ones fmsdata.js's, offered
// only where the plate has been read (`rnavOk`, plates.js): never an approach without its plate.
// The ARRIVAL page names them as the trainer does: ILS13, LOC13, GPS13. A letter follows where a
// runway has two of a kind (ESTIMATE: no video shows such a runway).
const KIND_NAME = { I: 'ILS', L: 'LOC', B: 'BC', V: 'VOR', S: 'VOR', D: 'VOR', T: 'TCN', N: 'NDB', Q: 'NDB', R: 'GPS', P: 'GPS', X: 'LDA', U: 'SDF' };
export function apprsOf(icao, rnavOk = () => true) {
  const all = [
    ...Object.entries(NAVDATA.procedures).filter(([, p]) => p.airport === icao),
    ...Object.entries(FMSDATA.approaches).filter(([k, p]) => p.airport === icao && rnavOk(k)),
  ].map(([key, p]) => {
    const m = p.id.match(/^([A-Z])(\d\d[LRC]?)-?([A-Z])?$/);
    return m ? { key, kind: KIND_NAME[m[1]] || m[1], rw: m[2], letter: m[3] || '', trans: Object.keys(p.transitions) } : null;
  }).filter(Boolean);
  const count = {};
  all.forEach((a) => { count[a.kind + a.rw] = (count[a.kind + a.rw] || 0) + 1; });
  return all.map((a) => ({ ...a, name: a.kind + a.rw + (count[a.kind + a.rw] > 1 ? a.letter : '') }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
// The runways themselves follow the approaches on the ARRIVAL page, each a visual approach:
// RX13, a point 5 NM out on the extended centreline, then RW13, the runway. ESTIMATE: the names,
// the 5 NM and that there is no missed approach; no publication or recording on hand shows one.
// The centreline is the line through the runway's two ends.
const VISUAL_FINAL = 5; // NM
const VISUAL_ANGLE = 3.0;
const PT_INSIDE = 2.6; // NM (the trainer: 12.4 NM back to the fix on a turn limited to 15)
const otherEnd = (rw) => {
  const n = ((parseInt(rw, 10) + 17) % 36) + 1;
  return String(n).padStart(2, '0') + ({ L: 'R', R: 'L', C: 'C' }[rw.slice(2)] || '');
};
// The point `nm` past `b` on the line from `a` through `b` (a flat earth over these few miles).
const beyond = (a, b, nm) => {
  const k = Math.cos(b.lat * Math.PI / 180);
  const dx = (b.lon - a.lon) * k; const dy = b.lat - a.lat;
  const d = Math.hypot(dx, dy);
  return { lat: b.lat + (dy / d) * (nm / 60), lon: b.lon + (dx / d) * (nm / 60) / k };
};
export const visualsOf = (icao) => runwaysOf(icao).map((rw) => ({ key: `VIS ${icao} ${rw}`, kind: 'RW', rw, letter: '', trans: [], name: `RW${rw}`, visual: true }));
export const arrivalsOf = (icao, rnavOk) => [...apprsOf(icao, rnavOk), ...visualsOf(icao)];
const apprRec = (key) => FMSDATA.approaches[key] || NAVDATA.procedures[key] || null;

const altOf = (g) => {
  if (g.alt1 == null) return null;
  // A lone 18000 on a procedure's first fix is the transition altitude, no constraint.
  return { a: g.alt1, d: g.altDesc === '+' || g.altDesc === 'H' || g.altDesc === 'J' ? 'A' : g.altDesc === '-' ? 'B' : '' };
};
// One coded leg (ARINC 424 path terminator) as a flight plan leg, or null for a leg the FMS shows
// no line for: a stepdown fix (the RNAV 13's DOMIW is not on the trainer's LEGS page) or a leg to
// no fix and no altitude.
function legOf(g, icao, seg) {
  if ((g.desc || '')[2] === 'S') return null;
  const base = { seg };
  // A hold to a fix (HF) is a course reversal: ARINC 424 ends it at the fix after the entry.
  if (['HM', 'HF', 'HA'].includes(g.pt)) {
    const at = lookup(g.fix);
    if (!at) return null;
    return { ...base, t: 'hold', id: g.fix, lat: at.lat, lon: at.lon, alt: altOf(g),
      hold: { inbound: g.crs, right: g.turn !== 'L', time: g.time ? g.dist : null, dist: g.time ? null : g.dist || null, coded: true, once: g.pt === 'HF' || undefined } };
  }
  if (!g.fix) {
    if (g.alt1 == null || !['CA', 'VA', 'FA'].includes(g.pt)) return null;
    return { ...base, t: 'alt', id: `(${g.alt1})`, crs: g.crs, alt: { a: g.alt1, d: 'A' } };
  }
  if (g.fix.startsWith('RW')) {
    const r = runway(icao, g.fix.slice(2)) || (NAVDATA.runways[`${icao} ${g.fix.slice(2)}`]);
    if (!r) return null;
    return { ...base, t: 'rwy', id: g.fix, lat: r.lat, lon: r.lon, alt: g.alt1 == null ? null : { a: g.alt1, d: '' }, ang: g.vangle ? Math.abs(g.vangle) : null };
  }
  const at = lookup(g.fix);
  if (!at) return null;
  const transitionAlt = g.pt === 'IF' && g.alt1 == null;
  return { ...base, t: 'wp', id: g.fix, lat: at.lat, lon: at.lon, alt: transitionAlt ? null : altOf(g), faf: (g.desc || '')[3] === 'F' || undefined, df: g.pt === 'DF' || undefined };
}
// A heading to an intercept (VI) before a course to a fix: the trainer's `132°H (INTC)`. The
// point is where the heading meets that course into the fix (the trainer: 2.7 NM on 132, then
// 169 for 18.2 NM to SOLON).
function intcOf(g, next, seg) {
  if (g.pt !== 'VI' || g.fix || !next || next.pt !== 'CF' || !next.fix || next.fix.startsWith('RW')) return null;
  const to = lookup(next.fix);
  if (!to) return null;
  return { seg, t: 'intc', id: '(INTC)', crs: g.crs, toCrs: next.crs, to: { lat: to.lat, lon: to.lon }, alt: null };
}
function legsOf(raw, icao, seg) {
  const out = [];
  raw.forEach((g, k) => {
    const leg = intcOf(g, raw[k + 1], seg) || legOf(g, icao, seg);
    if (!leg) return;
    const last = out[out.length - 1];
    // A fix coded twice running (a transition's end and the final's start) is one leg, with the
    // later constraint.
    if (last && last.t === 'wp' && leg.t === 'wp' && last.id === leg.id) out[out.length - 1] = { ...last, ...leg, alt: leg.alt || last.alt };
    else out.push(leg);
  });
  return out;
}
const tagged = (legs, via) => legs.map((g, n) => ({ ...g, via: n === 0 ? 'DIRECT' : via }));

// An approach's legs from a transition (or the final alone, VECTORS): the final to the runway,
// then the missed approach.
export function apprLegs(key, trans, name) {
  if (key.startsWith('VIS ')) {
    const [, icao, rw] = key.split(' ');
    const r = runway(icao, rw);
    if (!r) return [];
    // The FMS trainer: a 3.0° path to the runway from RX, on the runway's course.
    const rwy = { seg: 'appr', t: 'rwy', id: `RW${rw}`, lat: r.lat, lon: r.lon, alt: r.elev == null ? null : { a: Math.round(r.elev + (r.tch || 50)), d: '' }, ang: r.elev == null ? null : VISUAL_ANGLE };
    const far = runway(icao, otherEnd(rw));
    if (!far) return tagged([rwy], name || `RW${rw}`);
    const x = beyond(far, r, VISUAL_FINAL);
    return tagged([{ seg: 'appr', t: 'wp', id: `RX${rw}`, lat: x.lat, lon: x.lon, alt: null, faf: true }, rwy], name || `RW${rw}`);
  }
  const p = apprRec(key);
  if (!p) return [];
  let feed = trans && p.transitions[trans] ? p.transitions[trans] : [];
  let fin = p.final;
  // A transition that ends in a procedure turn (PI): the trainer's ` P-TURN` leg to `(INTC)`,
  // the point on the course inbound, PT_INSIDE short of the turn's limit, and the final from
  // the turn's own fix (the ILS 13 at KCRP: CEVUS, P-TURN (INTC), 12.4 NM to CEVUS, RW13).
  let turn = null;
  // The turn may be coded last in the transition, or before a course back to its own fix (the
  // VOR 13 at KVCT), or first of all (the VOR 18 at KCRP); its fix may be the final's own or a
  // navaid on the final course short of it (the ILS 13 at KVCT, turned at VCT). ESTIMATE where
  // the fix is not the final's: the final is then flown from the first of its fixes inside the
  // turn.
  const iPi = feed.findIndex((g) => g.pt === 'PI');
  const pi = iPi >= 0 ? feed[iPi] : null;
  if (pi) {
    const placeOf = (id) => (id.startsWith('RW') ? runway(p.airport, id.slice(2)) || NAVDATA.runways[`${p.airport} ${id.slice(2)}`] : lookup(id));
    const k = fin.findIndex((g) => g.fix === pi.fix);
    const fix = lookup(pi.fix);
    const ahead = k >= 0 ? fin[k + 1] : [...fin].reverse().find((g) => g.fix && g.crs != null);
    const nx = ahead && ahead.fix && placeOf(ahead.fix);
    if (fix && nx) {
      const far = Math.max(4, (pi.dist || 10) - PT_INSIDE);
      const at = beyond(nx, fix, far);
      // The barb's side of the outbound course: -1 left, 1 right.
      const side = (((pi.crs - (ahead.crs + 180)) % 360) + 540) % 360 - 180 < 0 ? -1 : 1;
      turn = { seg: 'appr', t: 'pt', id: '(INTC)', lat: at.lat, lon: at.lon, alt: altOf(pi), turn: { lat: fix.lat, lon: fix.lon, side } };
      feed = feed.slice(0, iPi);
      // The turn is begun over its fix.
      if (!feed.length || feed[feed.length - 1].fix !== pi.fix) feed = [...feed, { pt: 'IF', fix: pi.fix, desc: '    ', altDesc: pi.altDesc, alt1: pi.alt1 }];
      if (k >= 0) fin = fin.slice(k);
      else {
        const nm = (a, b) => Math.hypot((a.lat - b.lat) * 60, (a.lon - b.lon) * 60 * Math.cos(a.lat * Math.PI / 180));
        const reach = nm(at, nx);
        fin = fin.filter((g) => !g.fix || !placeOf(g.fix) || nm(placeOf(g.fix), nx) < reach - 0.5);
      }
    }
  }
  // A transition that ends in a course reversal at one of the final's fixes (the ILS 32 at KMFE,
  // held at GASHS): the final is flown on from that fix, not from a fix behind it.
  const rev = !turn && feed.length && feed[feed.length - 1].pt === 'HF' ? fin.findIndex((g) => g.fix === feed[feed.length - 1].fix) : -1;
  if (rev > 0) fin = fin.slice(rev);
  const legs = turn ? [...legsOf(feed, p.airport, 'appr'), turn, ...legsOf(fin, p.airport, 'appr')] : legsOf([...feed, ...fin], p.airport, 'appr');
  const missed = legsOf(p.missed, p.airport, 'missed');
  if (missed.length) missed[0] = { ...missed[0], missedStart: true };
  return tagged([...legs, ...missed], name || p.id);
}
export function starLegs(icao, id, trans, rw) {
  const p = FMSDATA.stars[`${icao} ${id}`];
  if (!p) return [];
  const raw = [...(p.transitions[trans] || []), ...p.common, ...(p.runways[`RW${rw}`] || [])];
  return tagged(legsOf(raw, icao, 'star'), trans ? `${trans}.${id}` : id);
}
export function sidLegs(icao, id, trans, rw) {
  const p = FMSDATA.sids[`${icao} ${id}`];
  if (!p) return [];
  const raw = [...(p.runways[`RW${rw}`] || []), ...p.common, ...(p.transitions[trans] || [])];
  return tagged(legsOf(raw, icao, 'sid'), trans ? `${id}.${trans}` : id);
}
export const starOf = (icao, id) => FMSDATA.stars[`${icao} ${id}`] || null;
export const sidOf = (icao, id) => FMSDATA.sids[`${icao} ${id}`] || null;

// The fixes of an airway from one of its fixes to another, the first left out; null if either is
// not on it.
export function airwayBetween(name, from, to) {
  const runs = FMSDATA.airways[name];
  if (!runs) return null;
  for (const run of runs) {
    const a = run.indexOf(from);
    const b = run.indexOf(to);
    if (a >= 0 && b >= 0 && a !== b) return a < b ? run.slice(a + 1, b + 1) : run.slice(b, a).reverse();
  }
  return null;
}
export const isAirway = (name) => !!FMSDATA.airways[name];

// Every airport and navaid of the data base placed in a frame, for the PFD's map: { id, at, kind }
// with kind 'apt' or 'nav'. Worked out once a frame.
const PLACED = new WeakMap();
export function mapPlaces(f) {
  if (!PLACED.has(f)) {
    PLACED.set(f, [
      ...Object.entries(FMSDATA.airports).map(([id, a]) => ({ id, at: placeIn(f, a), kind: 'apt' })),
      ...Object.entries(FMSDATA.navaids).map(([id, n]) => ({ id, at: placeIn(f, n), kind: 'nav' })),
    ]);
  }
  return PLACED.get(f);
}
