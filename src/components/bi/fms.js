// The T-44C's flight management system (Collins FMS-3000) as its CDU presents it: NATOPS §20.3.2
// (Figs. 20.3-13 to 20.3-50) and, page by page, the avionics trainer. Pure; tested in fms.test.js.
//
// The state holds the active flight plan (`act`), a modified copy while one is being edited
// (`mod`: nothing changes the active plan until EXEC), the second flight plan (`sec`), the page
// shown, the scratchpad and the messages. `fmsKey` is a key pressed, `fmsStep` time passing,
// `fmsRead` the page as the CDU draws it, `fmsNav` what the PFD and the flight guidance fly.
//
// A page's caller passes `ctx`: { f, ac, gs, track, onGround, pre, vert, utc } — the frame the
// aircraft is flown in (navdb.js: nautical miles, magnetic north up), the aircraft, its
// groundspeed and track, whether it is parked, the altitude preselect and the flight guidance's
// vertical mode. Courses are the frame's, so they read as the HSI does.
//
// Values marked ESTIMATE are the site's: no figure or recording gives them.

import { angleDiff, bearing, distance, norm360 } from '../inav/inavModel';
import { along, latLonIn, placeIn } from './navdb';
import { PILOT_ROUTES, routeTokens } from './fmsRoutes';
import {
  airport, airwayBetween, apprLegs, arrivalsOf, isAirway, lookup, navaidOf, runway, runwaysOf, sidLegs, sidOf, sidsOf, starLegs,
  pilotWpt, starOf, starsOf,
} from './fmsDb';

const RAD = Math.PI / 180;
const FT_PER_NM = 6076;
export const COLS = 24;
const BOX = '\u25A1';
const BOXES = BOX.repeat(5);
const DEG = '\u00B0';

// ---- Figures.
export const HOLD_KIAS = 175; // the trainer's MAX KIAS (FAA, below 6,000 ft... its page shows 175)
const HOLD_TIME = 1.0; // minutes, the trainer's default
const EXEC_REMIND = 15; // seconds without a key before EXEC FPLN MOD (NATOPS Fig. 20.3-43)
const RAIM_WAIT = 12; // seconds REQ PENDING shows (the trainer: about 12)
const CLIMB_FT_PER_NM = 500; // ESTIMATE: a leg to an altitude is shown this long (the trainer: 0.8 NM to 500 ft)
// A turn between legs. The avionics trainer began a 105 degree turn about 3 NM before the
// waypoint, the waypoint's name flashing from about a quarter mile before that, at about 215 knots: the
// lead of a turn planned at 16 degrees of bank. ESTIMATE: the most lead.
const TURN_BANK = 16;
const LEAD_MOST = 5;
const TURN_ALERT = 0.25; // NM before the turn its waypoint begins to flash
const VNAV_ANGLE = 3.0; // the trainer's default path angle
const PRESELECT_WARN = 45; // seconds before the descent point (Fig. 20.3-43, CHECK PRESELECTOR)
// Full scale (two dots) of the lateral deviation, NM (as the avionics trainer scales it).
const SCALE = { enroute: 5, terminal: 1, approach: 0.3 };
const TERMINAL_NM = 30;

// ---- Plans.
const emptyPlan = () => ({
  origin: null, dest: null, altn: null, origRwy: null, sid: null, sidTrans: null, star: null, starTrans: null,
  appr: null, apprTrans: null, legs: [], intc: null, via: null,
});
const disc = () => ({ t: 'disc', id: 'DISC' });
const wpLeg = (r, extra) => ({ t: 'wp', id: r.id, lat: r.lat, lon: r.lon, via: 'DIRECT', ...extra });
const positioned = (g) => g && g.lat != null;
const fixId = (g) => (g.t === 'hold' ? null : g.id);

// The data bases are 28-day cycles, as the FMS trainer's (27NOV25 24DEC25, then 25DEC25 21JAN26),
// by the device's date: as the unit is found, the cycle before is the active one (out of date,
// yellow) and this cycle the second, to be swapped in on STATUS. `date` is the day (the device's
// by default), `utc` the clock's start in seconds.
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const two = (n) => String(n).padStart(2, '0');
const dayText = (d) => `${two(d.getDate())}${MONTHS[d.getMonth()]}${two(d.getFullYear() % 100)}`;
const CYCLE_DAYS = 28;
const CYCLE_FROM = Date.UTC(2025, 10, 27);
function cycleText(n) {
  const day = (k) => { const d = new Date(CYCLE_FROM + k * 86400000); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
  return `${dayText(day(n * CYCLE_DAYS))} ${dayText(day((n + 1) * CYCLE_DAYS - 1))}`;
}
function datesOf(date) {
  const n = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - CYCLE_FROM) / (CYCLE_DAYS * 86400000));
  return {
    today: dayText(date),
    slashed: `${two(date.getMonth() + 1)}/${two(date.getDate())}/${two(date.getFullYear() % 100)}`,
    current: cycleText(n),
    old: cycleText(n - 1),
  };
}
const utcNow = (d) => d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds();
export const fmsInit = ({ cold = false, date = new Date(), utc = utcNow(date) } = {}) => ({
  page: { id: cold ? 'STATUS' : 'LEGS', n: 1, which: 'act' }, back: null,
  scratch: '', err: null, msgs: [], keyT: 0, utc0: utc,
  db: 'old', dates: datesOf(date), posSet: !cold, refApt: null, stored: [], storeAs: { act: '', sec: '' },
  act: emptyPlan(), mod: null, sec: emptyPlan(), seq: 'AUTO',
  hold: null, exitHold: false, ga: false, holdPrompt: false,
  perf: { bow: 7960, pax: 0, cargo: 0, fuel: null, crzAlt: null }, vnav: { angle: VNAV_ANGLE, enabled: true },
  raim: null, fix: null, dbIdent: null,
  display: { nearest: true, ndbs: false, rngAlt: true, lrn: false, altn: false, apts: false, hi: false, lo: false, inters: false, term: false, eta: false, speed: false, altitude: true, missed: true, window: 'OFF', side: 'L' },
  com1: { active: '118.00', other: '118.00', label: 'PRESET' }, atc: '1200', flightId: '', out: [],
  wasPath: false, warned: null,
});

// ---- Geometry, in the frame.
const unitOf = (b) => ({ x: Math.sin(b * RAD), y: Math.cos(b * RAD) });
// Where each leg is: a waypoint at its place, a leg to an altitude a climb's length along its
// course from the leg before.
// Where a heading to an intercept ends: where it meets the course to the next fix.
function intercept(f, from, g) {
  const q = placeIn(f, g.to);
  const c = g.toCrs;
  const u = unitOf(g.crs); const w = unitOf(c);
  const det = u.x * w.y - u.y * w.x;
  const t = Math.abs(det) < 1e-6 ? -1 : ((q.x - from.x) * w.y - (q.y - from.y) * w.x) / det;
  return along(from, g.crs, t > 0.2 && t < 40 ? t : 2.5);
}
// A procedure turn's path (the trainer's P-TURN leg): out from the fix `F` on the reciprocal of
// the course inbound, the barb at 45 degrees to its side, a half turn away from the course, and
// back at 45 degrees to meet the course at `I`. ESTIMATE: the shape's proportions.
function turnPath(F, I, side, r0) {
  const out = bearing(F, I);
  const L = distance(F, I);
  const r = Math.max(0.3, Math.min(r0, (L - 1) / 2.83));
  const barb = out + 45 * side;
  const p1 = along(F, out, L - 2.83 * r);
  const p2 = along(p1, barb, 2 * r + 1);
  const c = along(p2, barb - 90 * side, r);
  const p3 = along(c, barb + 90 * side + 180, r);
  return [
    { k: 'line', a: F, b: p1 },
    { k: 'line', a: p1, b: p2 },
    { k: 'arc', c, r, dir: -side, a0: bearing(c, p2), sweep: 180 },
    { k: 'line', a: p3, b: I, lead: r * 0.41 },
  ];
}
const turnOf = (f, g, gs) => turnPath(placeIn(f, g.turn), placeIn(f, g), g.turn.side, Math.max(gs || 0, 120) / 3600 / (3 * RAD));
const flown = (g) => g.t === 'hold' || g.t === 'pt';
export function placesOf(f, legs) {
  const P = [];
  let lastAlt = 0;
  legs.forEach((g, i) => {
    if (positioned(g)) P[i] = placeIn(f, g);
    else if (g.t === 'intc' && i > 0 && P[i - 1]) P[i] = intercept(f, P[i - 1], g);
    else if (g.t === 'alt' && i > 0 && P[i - 1]) P[i] = along(P[i - 1], g.crs, Math.max(0.3, (g.alt.a - lastAlt) / CLIMB_FT_PER_NM));
    else P[i] = null;
    if (g.alt && g.t !== 'alt') lastAlt = g.alt.a;
    if (g.t === 'alt') lastAlt = g.alt.a;
  });
  return P;
}
// The leg before `i` that has a place (a discontinuity has none, and breaks the chain).
const prevPlace = (legs, P, i) => (i > 0 && legs[i - 1].t !== 'disc' && P[i - 1] ? P[i - 1] : null);
function courseInto(f, legs, i) {
  const P = placesOf(f, legs);
  const a = prevPlace(legs, P, i);
  return a && P[i] ? bearing(a, P[i]) : null;
}
const turnRadius = (gs) => (gs * gs) / (11.26 * Math.tan(TURN_BANK * RAD)) / FT_PER_NM;

// The holding entry for an aircraft reaching the fix on `trk` (AIM Fig 5-3-4), as inavModel's.
const ENTRY_BUFFER = 10; // ESTIMATE: about 10 degrees
export function entryKind(inbound, right, trk) {
  let a = angleDiff(trk, inbound) * (right ? 1 : -1);
  if (a === -180) a = 180;
  // Within ENTRY_BUFFER of a line the teardrop is preferred (the avionics trainer: teardrop 6
  // degrees onto the parallel side).
  return a > 110 - ENTRY_BUFFER || a < -180 + ENTRY_BUFFER ? 'teardrop' : a <= -70 ? 'parallel' : 'direct';
}
const ENTRY_TEXT = { direct: 'DIRECT', teardrop: 'TEARDP', parallel: 'PARALL' };

// A hold's path as lines and arcs: the entry, then the racetrack (`lap`), turns of radius `r`.
function holdPath(F, h, kind, r, L) {
  const dir = h.right ? 1 : -1;
  const ci = h.inbound;
  const side = unitOf(ci + 90 * dir);
  const out = ci + 180;
  const c1 = { x: F.x + side.x * r, y: F.y + side.y * r };
  const abeam = { x: F.x + side.x * 2 * r, y: F.y + side.y * 2 * r };
  const far = along(abeam, out, L);
  const c2 = along(c1, out, L);
  const inb = along(F, out, L);
  const lap = [
    { k: 'arc', c: c1, r, dir, a0: bearing(c1, F), sweep: 180 },
    { k: 'line', a: abeam, b: far },
    { k: 'arc', c: c2, r, dir, a0: bearing(c2, far), sweep: 180 },
    { k: 'line', a: inb, b: F, inbound: true },
  ];
  let entry = [];
  if (kind === 'teardrop') {
    const h1 = out - 30 * dir;
    const p1 = along(F, h1, L);
    const c = along(p1, h1 + 90 * dir, r);
    const end = along(c, bearing(c, p1) + 210 * dir, r);
    entry = [{ k: 'line', a: F, b: p1 }, { k: 'arc', c, r, dir, a0: bearing(c, p1), sweep: 210 }, { k: 'line', a: end, b: F, inbound: true }];
  } else if (kind === 'parallel') {
    const p1 = along(F, out, L);
    const c = along(p1, out - 90 * dir, r);
    const end = along(c, bearing(c, p1) - 225 * dir, r);
    entry = [{ k: 'line', a: F, b: p1 }, { k: 'arc', c, r, dir: -dir, a0: bearing(c, p1), sweep: 225 }, { k: 'line', a: end, b: F, inbound: true }];
  }
  return { entry, lap };
}
const arcPts = (e) => Array.from({ length: Math.ceil(e.sweep / 15) + 1 }, (_, n) => along(e.c, e.a0 + e.dir * Math.min(e.sweep, n * 15), e.r));
const holdDefaults = (f, legs, i, gs) => {
  // The course into the fix, read as the fix's own navaid reads it (the trainer: 349 into CRP
  // on a leg its LEGS page calls 355).
  const crs = courseInto(f, legs, i);
  const nav = navaidOf(legs[i].id);
  const decl = nav && nav.decl != null ? nav.decl - f.magvar : 0;
  return { inbound: Math.round(norm360((crs == null ? 360 : crs) - decl)) || 360, right: true, time: HOLD_TIME, dist: null, gs };
};
const holdLen = (h, gs) => (h.dist != null ? h.dist : ((h.time || HOLD_TIME) * Math.max(gs || 0, 120)) / 60);

// ---- Editing a plan.
const cur = (st) => st.mod || st.act;
const planOf = (st, which) => (which === 'sec' ? st.sec : cur(st));
const edit = (st, which, fn) => (which === 'sec' ? { ...st, sec: fn(st.sec) } : { ...st, mod: fn(st.mod || st.act) });
const bad = (st, text = 'INVALID ENTRY') => ({ ...st, err: text });
const used = (st) => ({ ...st, scratch: '' });
const go = (st, id, extra = {}) => ({ ...st, routeAsk: null, page: { id, n: 1, which: st.page.which || 'act', ...extra } });
const post = (st, text) => (st.msgs.some((m) => m.text === text) ? st : { ...st, msgs: [{ text, fresh: true }, ...st.msgs] });
// A message put up from outside the unit (the cockpit poster's Hint): the one such message it
// holds, marked so the CDU can pick it out.
// `text` null takes the hint away.
export const fmsHint = (st, text) => ({ ...st, msgs: [...(text ? [{ text, fresh: true, hint: true }] : []), ...st.msgs.filter((m) => !m.hint)] });
const unpost = (st, text) => (st.msgs.some((m) => m.text === text) ? { ...st, msgs: st.msgs.filter((m) => m.text !== text) } : st);

// Legs put in at `at`, with a discontinuity where they do not join what is there, and a fix that
// ends one block and begins the next kept once.
function splice(legs, at, block) {
  if (!block.length) return legs;
  let before = legs.slice(0, at);
  let after = legs.slice(at);
  let mid = block;
  const last = before[before.length - 1];
  if (last && last.t !== 'disc' && fixId(last) === fixId(mid[0])) {
    mid = [{ ...mid[0], ...last, alt: mid[0].alt || last.alt, seg: mid[0].seg, via: last.via }, ...mid.slice(1)];
    before = before.slice(0, -1);
  }
  else if (last && last.t !== 'disc') before = [...before, disc()];
  const end = mid[mid.length - 1];
  if (after[0] && after[0].t !== 'disc') {
    if (fixId(after[0]) === fixId(end)) after = after.slice(1);
    else after = [disc(), ...after];
  }
  return tidy([...before, ...mid, ...after]);
}
// No discontinuity first, last or twice running.
function tidy(legs) {
  const out = legs.filter((g, i) => !(g.t === 'disc' && (i === 0 || legs[i - 1].t === 'disc')));
  while (out.length && out[out.length - 1].t === 'disc') out.pop();
  return out;
}
const without = (legs, seg) => tidy(legs.filter((g, i) => i === 0 || !seg.includes(g.seg)));

function withOrigin(plan) {
  const a = airport(plan.origin);
  if (!a) return { ...plan, legs: [] };
  let first = { t: 'apt', id: plan.origin, lat: a.lat, lon: a.lon, seg: 'orig' };
  const r = plan.origRwy && runway(plan.origin, plan.origRwy);
  if (r) first = { t: 'rwy', id: `RW${plan.origRwy}`, lat: r.lat, lon: r.lon, seg: 'orig' };
  const rest = plan.legs.length && plan.legs[0].seg === 'orig' ? plan.legs.slice(1) : plan.legs;
  return { ...plan, legs: tidy([first, ...rest]) };
}
function withSid(plan) {
  const legs = without(plan.legs, ['sid']);
  if (!plan.sid) return { ...plan, legs };
  return { ...plan, legs: splice(legs, 1, sidLegs(plan.origin, plan.sid, plan.sidTrans, plan.origRwy)) };
}
const apprRw = (plan, icao) => {
  const a = plan.appr && arrivalsOf(icao).find((x) => x.key === plan.appr);
  return a ? a.rw : null;
};
function withStar(plan, icao) {
  const legs = without(plan.legs, ['star']);
  if (!plan.star) return { ...plan, legs };
  const at = legs.findIndex((g, i) => i > 0 && (g.seg === 'appr' || g.seg === 'missed'));
  return { ...plan, legs: splice(legs, at < 0 ? legs.length : at, starLegs(icao, plan.star, plan.starTrans, apprRw(plan, icao))) };
}
function withAppr(plan, icao) {
  // The hold being flown is kept when its approach is replaced: it is left only by EXIT HOLD.
  const held = plan.legs.map((g, i) => (i === 1 && g.t === 'hold' && ['appr', 'missed'].includes(g.seg) ? { ...g, seg: undefined } : g));
  const legs = without(held, ['appr', 'missed']);
  if (!plan.appr) return { ...plan, legs };
  const a = arrivalsOf(icao).find((x) => x.key === plan.appr);
  return { ...plan, legs: splice(legs, legs.length, apprLegs(plan.appr, plan.apprTrans, a ? a.name : null)) };
}

// A waypoint named in the scratchpad: an ident, or a place, bearing and distance (CRP045/12).
// A point of the plans that the data base does not hold under that name alone (a runway, RW13,
// or a visual approach's RX13): known once it is among the legs.
function inPlans(st, text) {
  if (!st) return null;
  const g = [...cur(st).legs, ...st.sec.legs].find((x) => x.id === text && x.lat != null && x.t !== 'hold');
  return g ? { id: g.id, lat: g.lat, lon: g.lon, kind: 'wp', decl: null } : null;
}
// RW13 alone is a runway of the plan's airports, and RX13 the point 5 NM out on its extended
// centreline (the visual approach's legs, fmsDb.js). With that runway at both the origin and the
// destination the FMS asks which (SELECT WPT, the FMS trainer); until answered it is the
// destination's.
const destOf = (st) => cur(st).dest || st.sec.dest;
const RWY_POINT = /^R[WX]\d\d[LRC]?$/;
function atAirports(st, text) {
  const m = st && text.match(/^R[WX](\d\d[LRC]?)$/);
  if (!m) return [];
  const fields = [destOf(st), cur(st).origin || st.sec.origin].filter((x, i, all) => x && all.indexOf(x) === i);
  return fields.map((icao) => {
    const g = apprLegs(`VIS ${icao} ${m[1]}`, null).find((x) => x.id === text);
    return g ? { id: g.id, lat: g.lat, lon: g.lon, kind: 'wp', decl: null, icao } : null;
  }).filter(Boolean);
}
const atDest = (st, text) => atAirports(st, text)[0] || null;
// Asks which of two airports' runways is meant, then goes on with `then` (a key to press again
// with the choice made).
const choosing = (st, text) => RWY_POINT.test(text) && !st.chosen && atAirports(st, text).length > 1;
const choose = (st, text, key) => ({ ...st, select: { text, key, from: st.page }, page: { ...st.page, id: 'SELECTWPT', n: 1 } });
const known = (st, text) => (st && st.chosen && st.chosen.id === text ? st.chosen : null) || atDest(st, text) || lookup(text) || inPlans(st, text);
function named(text, f, st) {
  const hit = known(st, text);
  if (hit) return hit;
  // A latitude and longitude (NATOPS Fig. 20.3-50: N3825.09W09331.32).
  const ll = text.match(/^([NS])(\d{2})(\d{2}(?:\.\d{1,2})?)([EW])(\d{3})(\d{2}(?:\.\d{1,2})?)$/);
  if (ll) {
    const lat = (Number(ll[2]) + Number(ll[3]) / 60) * (ll[1] === 'S' ? -1 : 1);
    const lon = (Number(ll[5]) + Number(ll[6]) / 60) * (ll[4] === 'W' ? -1 : 1);
    return { id: `${ll[1]}${ll[2]}${ll[4]}${ll[5]}`, lat, lon, kind: 'wp', decl: null };
  }
  const m = text.match(/^([A-Z0-9]{2,5}?)(\d{3}(?:\.\d)?)\/(\d{1,3}(?:\.\d)?)$/);
  if (!m || !f) return null;
  const base = lookup(m[1]);
  if (!base) return null;
  const nav = navaidOf(m[1]);
  const brg = Number(m[2]) + (nav && nav.decl != null ? nav.decl - f.magvar : 0);
  const at = latLonIn(f, along(placeIn(f, base), brg, Number(m[3])));
  return { id: `${m[1].slice(0, 3)}${String(Math.round(Number(m[3]))).padStart(2, '0')}`, lat: at.lat, lon: at.lon, kind: 'wp', decl: null };
}

// A stored route made into a plan (fmsRoutes.js). A three-letter name the data base has no navaid
// for is the airport (NGT, Goliad). An airway joins the fix before it to the one after; a route
// that begins with one begins at the origin's own navaid (SAT V163 CRP). What the data base cannot
// place (the K4 MOA) is left out.
const magOf = (id, f) => { const nav = navaidOf(id); return nav && nav.decl != null ? nav.decl - f.magvar : 0; };
function crossing(f, [a, ra], [b, rb]) {
  const A = lookup(a);
  const B = lookup(b);
  if (!A || !B) return null;
  const p = placeIn(f, A);
  const q = placeIn(f, B);
  const u = unitOf(ra + magOf(a, f));
  const v = unitOf(rb + magOf(b, f));
  const det = u.x * v.y - u.y * v.x;
  if (Math.abs(det) < 1e-6) return null;
  const t = ((q.x - p.x) * v.y - (q.y - p.y) * v.x) / det;
  const at = latLonIn(f, { x: p.x + u.x * t, y: p.y + u.y * t });
  return { id: `${a}${b.slice(0, 2)}`, lat: at.lat, lon: at.lon, kind: 'wp', decl: null };
}
const pointOf = (id) => lookup(id) || (airport(`K${id}`) ? { id: `K${id}`, ...airport(`K${id}`) } : null);
export function planFromRoute(r, f) {
  let plan = withOrigin({ ...emptyPlan(), origin: r.origin, dest: r.dest, name: r.name });
  if (!plan.legs.length) return null;
  let via = null;
  const made = {};
  const last = () => plan.legs[plan.legs.length - 1];
  // A point made from a radial and distance is numbered after its place, in the order made.
  const numbered = (pt, place) => {
    const id = () => `${place.slice(0, 3)}${String(made[place]).padStart(2, '0')}`;
    do { made[place] = (made[place] || 0) + 1; } while (lookup(id()));
    return pt && { ...pt, id: id() };
  };
  const add = (pt) => {
    if (!pt) { via = null; return; }
    if (via && plan.legs.length === 1 && lookup(r.origin.slice(1)) && r.origin.slice(1) !== pt.id) plan = { ...plan, legs: [...plan.legs, wpLeg(lookup(r.origin.slice(1)))] };
    const ids = via ? airwayBetween(via, last().id, pt.id) : null;
    if (ids) plan = { ...plan, legs: [...plan.legs, ...ids.map((id) => wpLeg(lookup(id), { via }))] };
    else if (last().lat !== pt.lat || last().lon !== pt.lon) plan = { ...plan, legs: [...plan.legs, wpLeg(pt)] };
    via = null;
  };
  routeTokens(r.route).forEach((t) => {
    if (t.airway) via = t.airway;
    else if (t.radials) add(numbered(crossing(f, t.radials[0], t.radials[1]), t.radials[0][0]));
    else if (t.place) add(numbered(named(`${t.place}${String(t.brg).padStart(3, '0')}/${t.dist}`, f), t.place));
    else {
      const pbd = t.fix.match(/^([A-Z]{3,5})\d{3}(?:\.\d)?\//);
      add(pbd ? numbered(named(t.fix, f), pbd[1]) : named(t.fix, f) || pointOf(t.fix));
      // An arrival is the data base's of that name, whatever its number has become since printing.
      const star = t.star && starsOf(r.dest).find((id) => id.replace(/\d+$/, '') === t.star.replace(/\d+$/, ''));
      if (star) plan = withStar({ ...plan, star, starTrans: (starOf(r.dest, star).transitions || {})[t.fix] ? t.fix : null }, r.dest);
    }
  });
  return { ...plan, legs: plan.legs.filter((g) => g.t !== 'disc') };
}

// A direct-to: the waypoint becomes the active one, flown from where the aircraft is when EXEC is
// pushed. On the flight plan, the legs before it go; off it, a discontinuity follows it (NATOPS
// §20.3.2, Direct-To). Parked, the trainer makes the waypoint the first line instead.
function directTo(plan, r, ctx) {
  const k = plan.legs.findIndex((g, i) => i >= 1 && g.t !== 'hold' && g.id === r.id);
  const into = k >= 1 ? courseInto(ctx.f, plan.legs, k) : null;
  // Parked, a waypoint off the plan takes the first line's place and the plan goes on from it.
  if (ctx.onGround) return k >= 1 ? { ...plan, legs: plan.legs.slice(k) } : { ...plan, legs: tidy([wpLeg(r), ...plan.legs.slice(1)]) };
  const dir = { t: 'dir', id: '(DIR)', pending: true };
  if (k >= 1) return { ...plan, legs: [dir, ...plan.legs.slice(k)], intc: null, intcDefault: into, direct: true };
  return { ...plan, legs: tidy([dir, wpLeg(r), disc(), ...plan.legs.slice(1)]), intc: null, intcDefault: null, direct: true };
}
// A waypoint entered on line `i` of LEGS. Already further down the plan, the legs between go (a
// discontinuity closes so); else it is put in there.
function enterLeg(plan, i, r, ctx) {
  if (i <= 0) return directTo(plan, r, ctx);
  const j = plan.legs.findIndex((g, n) => n >= i && g.t !== 'hold' && g.id === r.id);
  if (j >= i) return { ...plan, legs: tidy([...plan.legs.slice(0, i), ...plan.legs.slice(j)]) };
  const here = plan.legs[i];
  const legs = here && here.t === 'disc'
    ? [...plan.legs.slice(0, i), wpLeg(r), ...plan.legs.slice(i + 1)]
    : [...plan.legs.slice(0, i), wpLeg(r), ...plan.legs.slice(i)];
  return { ...plan, legs: tidy(legs) };
}
function parseRestriction(text) {
  const m = text.match(/^(\d{2,3})?\/?(FL\d{3}|\d{3,5})?([AB])?$/);
  if (!m || (!m[1] && !m[2]) || (!text.includes('/') && m[1] && m[2])) return null;
  let spd = m[1] ? Number(m[1]) : undefined;
  let a = m[2] ? (m[2].startsWith('FL') ? Number(m[2].slice(2)) * 100 : Number(m[2])) : undefined;
  // Digits alone: a speed up to 399, else an altitude.
  if (!text.includes('/')) { a = undefined; spd = undefined; const v = Number(text.replace(/[AB]$/, '')); if (v >= 400 || /[AB]$/.test(text)) a = v; else spd = v; }
  return { spd, alt: a == null ? undefined : { a, d: m[3] || '' } };
}

// ---- The active leg.
function finalize(plan, ctx) {
  let legs = plan.legs;
  if (legs[0] && legs[0].t === 'dir' && legs[0].pending) {
    let at = { x: ctx.ac.x, y: ctx.ac.y };
    // An intercept course: the leg is that course into the waypoint.
    const P = placesOf(ctx.f, legs);
    if (plan.intc != null && P[1]) at = along(P[1], plan.intc + 180, Math.max(1, distance(at, P[1])));
    const ll = latLonIn(ctx.f, at);
    legs = [{ t: 'dir', id: '(DIR)', lat: ll.lat, lon: ll.lon }, ...legs.slice(1)];
  }
  const { intc, intcDefault, direct, ...rest } = plan;
  return { ...rest, legs, intc: null };
}
// The path flown now: a line (from, to, course), or a hold's element.
function activeOf(st, ctx) {
  const { legs } = st.act;
  if (!st.posSet || legs.length < 2) return null;
  const P = placesOf(ctx.f, legs);
  const to = legs[1];
  if (to.t === 'disc') return null;
  if (flown(to) && st.hold) {
    const e = st.hold.path[st.hold.i];
    return { hold: true, e, to, P };
  }
  if (!P[1]) return null;
  const a = P[0] || { x: ctx.ac.x, y: ctx.ac.y };
  const crs = to.t === 'alt' ? to.crs : (distance(a, P[1]) > 0.01 ? bearing(a, P[1]) : bearing(ctx.ac, P[1]));
  return { a, b: P[1], crs, to, P };
}
const alongTo = (ac, b, crs) => { const u = unitOf(crs); return (b.x - ac.x) * u.x + (b.y - ac.y) * u.y; };
const offCourse = (ac, b, crs) => { const u = unitOf(crs); return (b.x - ac.x) * u.y - (b.y - ac.y) * u.x; };

// How far before its waypoint the turn onto the next leg begins (0: the waypoint is flown over).
function leadOf(st, ctx, act) {
  const { legs } = st.act;
  const to = legs[1]; const next = legs[2]; const { P } = act;
  const flyOver = !next || next.t === 'disc' || flown(next) || next.t === 'alt' || to.t === 'rwy' || next.df;
  if (flyOver || !P[2]) return 0;
  const turn = Math.min(120, Math.abs(angleDiff(bearing(P[1], P[2]), act.crs)));
  return Math.min(LEAD_MOST, turnRadius(Math.max(ctx.gs || 0, 100)) * Math.tan((turn / 2) * RAD));
}

function scaleOf(st, ctx, to) {
  if (to.seg === 'appr' || to.t === 'rwy') return SCALE.approach;
  const { act } = st;
  const near = [act.origin, act.dest].some((id) => { const a = airport(id); return a && distance(placeIn(ctx.f, a), ctx.ac) < TERMINAL_NM; });
  return near ? SCALE.terminal : SCALE.enroute;
}

// What the PFD and the flight guidance fly (as navdb.js receiveIn's reading): `crs` the desired
// track, `xtk` NM off it (fly right positive), `dots`, `bank` the turn's own bank on an arc, the
// TO waypoint and the distance to it; on an approach's final, the glidepath.
export function fmsNav(st, ctx) {
  const base = { source: 'FMS', key: 'FMS', fms: true, hdg: ctx.ac.hdg };
  const act = activeOf(st, ctx);
  if (!act) return { ...base, invalid: true, crs: ctx.ac.hdg };
  const gs = Math.max(ctx.gs || 0, 60);
  let crs; let xtk; let bank = 0; let dist;
  if (act.hold && act.e.k === 'arc') {
    const { c, r, dir } = act.e;
    crs = norm360(bearing(c, ctx.ac) + 90 * dir);
    xtk = (distance(c, ctx.ac) - r) * dir;
    bank = dir * Math.atan((gs * gs) / (11.26 * r * FT_PER_NM)) / RAD;
    dist = distance(ctx.ac, act.P[1]);
  } else {
    const line = act.hold ? { a: act.e.a, b: act.e.b, crs: bearing(act.e.a, act.e.b) } : act;
    crs = line.crs;
    xtk = offCourse(ctx.ac, line.b, crs);
    dist = act.hold ? distance(ctx.ac, act.P[1]) : distance(ctx.ac, line.b);
  }
  const scale = scaleOf(st, ctx, act.to);
  // The waypoint's name flashes as the turn onto the next leg comes up.
  const lead = act.hold || act.to.t === 'alt' ? 0 : leadOf(st, ctx, act);
  const alert = lead > 0 && st.seq !== 'INHIBIT' && alongTo(ctx.ac, act.b, act.crs) <= lead + TURN_ALERT;
  const nav = {
    alert, holding: !!act.hold && act.to.t === 'hold',
    ...base, crs: norm360(crs), xtk, bank, dots: Math.max(-2, Math.min(2, (xtk / scale) * 2)), to: true, scale,
    ident: act.to.id, dist, range: null, brg: act.P[1] ? bearing(ctx.ac, act.P[1]) : null,
  };
  const gp = glidepath(st, ctx);
  if (gp) Object.assign(nav, { gsFt: gp.below, gsDeg: gp.angle, gs: Math.max(-2, Math.min(2, gp.below / gp.ftPerDot)) });
  return nav;
}

// ---- The vertical path.
// The approach's glidepath: the coded angle up from the runway's crossing altitude, while the
// active waypoint is the final approach fix or after it. `below` feet below it (fly up positive).
function glidepath(st, ctx) {
  const { legs } = st.act;
  const k = legs.findIndex((g, i) => i >= 1 && g.t === 'rwy' && g.ang && g.seg === 'appr');
  if (k < 1 || !st.posSet) return null;
  const f = legs.findIndex((g, i) => i >= 1 && g.faf);
  if (f > 1 || legs.slice(1, k).some((g) => g.t === 'disc' || flown(g))) return null;
  const P = placesOf(ctx.f, legs);
  let d = distance(ctx.ac, P[1]);
  for (let i = 2; i <= k; i += 1) d += distance(P[i - 1], P[i]);
  const path = legs[k].alt.a + d * FT_PER_NM * Math.tan(legs[k].ang * RAD);
  // A dot is a fixed angle, as a glideslope's (ESTIMATE: 0.35° a dot, half a 0.7° full scale).
  return { below: path - ctx.ac.alt, angle: legs[k].ang, d, ftPerDot: Math.max(25, d * FT_PER_NM * Math.tan(0.35 * RAD)) };
}
// The descent path: the next waypoint with an altitude, a straight path at the VNAV angle (or the
// leg's coded one) ending there at its altitude. `dev` feet above it, `tod` NM to where the path
// meets the altitude the aircraft is at, `fpm` the path's rate at the groundspeed. ESTIMATE
// throughout: no recording shows a descent planned by the crew.
export function fmsVnav(st, ctx) {
  const { legs } = st.act;
  if (!st.posSet || !st.vnav.enabled || legs.length < 2 || legs[1].t === 'disc') return null;
  const P = placesOf(ctx.f, legs);
  let d = P[1] ? distance(ctx.ac, P[1]) : 0;
  for (let i = 1; i < legs.length; i += 1) {
    const g = legs[i];
    if (g.t === 'disc' || g.seg === 'missed') break;
    if (i > 1) { if (!P[i] || !P[i - 1]) break; d += distance(P[i - 1], P[i]); }
    if (g.alt && g.t !== 'alt' && g.t !== 'hold') {
      const angle = g.ang || st.vnav.angle;
      const path = g.alt.a + d * FT_PER_NM * Math.tan(angle * RAD);
      const gs = Math.max(ctx.gs || 0, 60);
      return {
        id: g.id, alt: g.alt.a, desc: g.alt.d, angle, dev: ctx.ac.alt - path, d,
        tod: ctx.ac.alt > g.alt.a + 50 ? d - (ctx.ac.alt - g.alt.a) / (FT_PER_NM * Math.tan(angle * RAD)) : null,
        fpm: -gs * 101.27 * Math.tan(angle * RAD), level: ctx.ac.alt <= g.alt.a + 50,
      };
    }
  }
  return null;
}

// ---- Time passing.
function sequence(st, ctx) {
  let n = { ...st, act: { ...st.act, legs: st.act.legs.slice(1) }, hold: null, exitHold: false };
  const { legs } = n.act;
  // A leg flown direct to its fix starts from where the aircraft is.
  if (legs[1] && legs[1].df) {
    const ll = latLonIn(ctx.f, ctx.ac);
    n = { ...n, act: { ...n.act, legs: [{ t: 'dir', id: '(DIR)', lat: ll.lat, lon: ll.lon }, ...legs.slice(1)] } };
  } else if (legs[1] && !positioned(legs[0]) && legs[0].t !== 'disc') {
    // A leg flown from one with no place of its own (an altitude reached, a heading's intercept)
    // starts where that one ended.
    const ll = latLonIn(ctx.f, ctx.ac);
    n = { ...n, act: { ...n.act, legs: [{ t: 'dir', id: legs[0].id, lat: ll.lat, lon: ll.lon }, ...legs.slice(1)] } };
  }
  return n;
}
function enterHold(st, ctx, P) {
  const to = st.act.legs[1];
  const gs = Math.max(ctx.gs || 0, 120);
  const r = Math.min(turnRadius(gs), gs / 3600 / (3 * RAD));
  const kind = entryKind(to.hold.inbound, to.hold.right, ctx.track == null ? ctx.ac.hdg : ctx.track);
  const { entry, lap } = holdPath(P[1], to.hold, kind, Math.max(r, gs / 3600 / (3 * RAD)), holdLen(to.hold, gs));
  // A course reversal (a hold coded to end at its fix) is left by itself the first time the fix
  // is reached inbound; the exit can be cancelled to stay in the hold.
  return { ...st, exitHold: to.hold.once ? true : st.exitHold, hold: { kind, path: [...entry, ...lap], lapAt: entry.length, i: 0, prog: 0, last: null } };
}
export function fmsStep(st, ctx, dt) {
  let n = st;
  const t = ctx.ac.t;
  if (n.mod && t - n.keyT >= EXEC_REMIND) n = post(n, 'EXEC FPLN MOD');
  if (!n.mod) n = unpost(n, 'EXEC FPLN MOD');
  if (n.raim && n.raim.state === 'pending' && t - n.raim.t >= RAIM_WAIT) n = { ...n, raim: { ...n.raim, state: 'ok' } };
  const { legs } = n.act;
  const toDisc = n.posSet && legs.length >= 2 && legs[1].t === 'disc';
  n = toDisc ? post(n, 'FPLN DISCONTINUITY') : unpost(n, 'FPLN DISCONTINUITY');
  if (!n.posSet || ctx.onGround || legs.length < 2 || dt <= 0) return n;

  const P = placesOf(ctx.f, legs);
  const to = legs[1];
  const inhibited = n.seq === 'INHIBIT' || toDisc;
  if (flown(to)) {
    if (!n.hold) n = to.t === 'pt' ? { ...n, hold: { kind: 'pt', path: turnOf(ctx.f, to, ctx.gs), lapAt: 0, i: 0, prog: 0, last: null } } : enterHold(n, ctx, P);
    const h = n.hold;
    const e = h.path[h.i];
    let done = false;
    let prog = h.prog;
    if (e.k === 'arc') {
      const now = bearing(e.c, ctx.ac);
      if (h.last != null) prog += angleDiff(now, h.last) * e.dir;
      done = prog >= e.sweep - 1;
      n = { ...n, hold: { ...h, prog, last: now } };
    } else done = alongTo(ctx.ac, e.b, bearing(e.a, e.b)) <= (e.lead || 0.03);
    if (done) {
      // The procedure turn done, the course inbound is the next leg.
      if (to.t === 'pt' && h.i + 1 >= h.path.length) return sequence(n, ctx);
      // Over the fix inbound with the exit armed, the hold is left for the next leg.
      if (e.inbound && n.exitHold) return sequenceOutOfHold(n);
      const next = h.i + 1 >= h.path.length ? h.lapAt : h.i + 1;
      n = { ...n, hold: { ...n.hold, i: next, prog: 0, last: null } };
    }
  } else if (!inhibited && P[1]) {
    const act = activeOf(n, ctx);
    if (to.t === 'alt') {
      if (ctx.ac.alt >= to.alt.a) n = sequence(n, ctx);
    } else if (act) {
      const left = alongTo(ctx.ac, act.b, act.crs);
      const next = legs[2];
      const lead = leadOf(n, ctx, act);
      // The runway is not left for the missed approach until the go-around.
      const held = to.t === 'rwy' && next && next.seg === 'missed' && !n.ga;
      if (left <= lead && legs.length > 2 && !held) n = sequence(n, ctx);
    }
  }
  // VNAV's own messages.
  const v = fmsVnav(n, ctx);
  if (v && v.tod != null && ctx.pre != null) {
    const secs = (v.tod / Math.max(ctx.gs || 0, 60)) * 3600;
    const key = `${v.id}:${v.alt}`;
    if (secs < PRESELECT_WARN && secs > -30 && ctx.pre > ctx.ac.alt - 100 && n.warned !== key) n = { ...post(n, 'CHECK ALT SEL'), warned: key };
    if (ctx.pre < ctx.ac.alt - 100) n = unpost(n, 'CHECK ALT SEL');
  }
  const onPath = ctx.vert === 'VPATH';
  if (n.wasPath && !onPath && ctx.vert && ctx.vert.startsWith('V') && !['VALTS', 'VALTV', 'VGP', 'VALTS CAP', 'VALTV CAP'].includes(ctx.vert)) n = post(n, 'NO VPATH-PILOT CMD');
  if (onPath) n = unpost(n, 'NO VPATH-PILOT CMD');
  if (n.wasPath !== onPath) n = { ...n, wasPath: onPath };
  return n;
}
function sequenceOutOfHold(st) {
  const [from, , ...rest] = st.act.legs;
  return { ...st, act: { ...st.act, legs: [from, ...rest] }, hold: null, exitHold: false };
}
// The go-around: the missed approach's legs are flown.
export const fmsGoAround = (st) => ({ ...st, ga: true });

// ---- Keys.
const LSK = /^[LR][1-6]$/;
const FN_PAGES = { FPLN: 'FPLN', LEGS: 'LEGS', IDX: 'INDEX', PERF: 'PERF', TUN: 'TUNE', MFDMENU: 'DISPLAY', DIR: 'DIR' };
const CHAR = { SP: ' ', '+/-': '-' };
const PAGE_COUNT = {
  INDEX: () => 2, POSINIT: () => 2, PROG: () => 2, DISPLAY: () => 2, TUNE: () => 2, DEFAULTS: () => 1,
  FPLN: (st, ctx) => fplnPages(st, ctx),
  LEGS: (st) => Math.max(1, Math.ceil((planOf(st, st.page.which).legs.length + 1) / 5)),
  DIR: (st) => Math.max(1, Math.ceil((cur(st).legs.length) / 5)),
  HOLD: (st) => Math.max(1, holdsOf(planOf(st, st.page.which)).length),
  DEP: (st) => Math.max(1, Math.ceil(Math.max(depLists(st).left.length, depLists(st).right.length) / 5)),
  ARR: (st) => Math.max(1, Math.ceil(Math.max(arrLists(st).left.length, arrLists(st).right.length) / 5)),
  MSG: () => 1, SELECTWPT: () => 1,
  VNAVSETUP: () => 3, FUELMGMT: () => 3,
  FIX: (st) => fixPages(st),
  PILOTROUTES: (st) => Math.max(1, Math.ceil(routesOf(st).length / 8)),
};
const pagesOf = (st, ctx) => (PAGE_COUNT[st.page.id] ? PAGE_COUNT[st.page.id](st, ctx) : 1);

export function fmsKey(st0, key, ctx) {
  let st = { ...st0, keyT: ctx.ac.t };
  if (key.length === 1 || CHAR[key]) {
    if (st.err) st = { ...st, err: null };
    const ch = CHAR[key] || key;
    // +/- changes a sign already there, else types one.
    if (key === '+/-' && /[-+]$/.test(st.scratch)) return { ...st, scratch: st.scratch.slice(0, -1) + (st.scratch.endsWith('-') ? '+' : '-') };
    return st.scratch.length >= COLS - 2 || st.scratch === 'DELETE' ? st : { ...st, scratch: st.scratch + ch };
  }
  if (key === 'CLR') {
    if (st.err) return { ...st, err: null };
    if (st.scratch === 'DELETE') return { ...st, scratch: '' };
    // Empty, CLR DEL writes DELETE (NATOPS, Fix Info); else it takes a character off.
    return st.scratch ? { ...st, scratch: st.scratch.slice(0, -1) } : { ...st, scratch: 'DELETE' };
  }
  if (st.err) st = { ...st, err: null };
  if (key === 'EXEC') {
    if (!st.mod) return st;
    const act = finalize(st.mod, ctx);
    const was = st.act.legs[1]; const now = act.legs[1];
    const sameTo = was && now && (was === now || (was.t === 'hold' && now.t === 'hold' && was.hold === now.hold));
    return unpost({ ...st, act, mod: null, hold: sameTo ? st.hold : null, exitHold: sameTo && !st.exitCancel ? st.exitHold : false, exitCancel: false, ga: false, holdPrompt: false }, 'EXEC FPLN MOD');
  }
  if (key === 'MSG') {
    if (st.page.id === 'MSG') return { ...st, page: st.back || { id: 'LEGS', n: 1, which: 'act' }, back: null };
    return { ...st, back: st.page, page: { id: 'MSG', n: 1 }, msgs: st.msgs.map((m) => ({ ...m, fresh: false })) };
  }
  if (key === 'NEXT' || key === 'PREV') {
    const of = pagesOf(st, ctx);
    const n = ((st.page.n - 1 + (key === 'NEXT' ? 1 : of - 1)) % of) + 1;
    return { ...st, page: { ...st.page, n } };
  }
  // DEP ARR pressed on a departure or arrival page opens the DEP/ARR INDEX (the trainer).
  if (key === 'DEPARR') return st.page.id === 'DEP' || st.page.id === 'ARR' ? go(st, 'DEPARR') : openDepArr(st, ctx);
  // MFD ADV and MFD DATA as the avionics trainer answers them: a page saying the function is
  // not available, left by the same key, and KEY NOT ACTIVE in the scratchpad.
  if (key === 'MFDDATA') return bad(st, 'KEY NOT ACTIVE');
  if (key === 'MFDADV') {
    if (st.page.id === 'DISPLAYADV') return { ...st, page: st.back || { id: 'LEGS', n: 1, which: 'act' }, back: null };
    return { ...st, back: st.page, page: { id: 'DISPLAYADV', n: 1 } };
  }
  if (FN_PAGES[key]) return { ...go(st, FN_PAGES[key], { which: 'act' }), holdPrompt: false };
  if (LSK.test(key)) {
    const page = PAGES[st.page.id];
    return page && page.lsk ? page.lsk(st, key[0], Number(key[1]), ctx) : st;
  }
  return st;
}

// ---- Pages. A view is { title, mod, rows }: six rows of labels (L, C, R) over data (l, c, r),
// each text or runs of [text, colour]: c cyan, w white, g green, m magenta, y yellow.
const cy = (t) => [[t, 'c']];
const gr = (t) => [[t, 'g']];
const mg = (t) => [[t, 'm']];
const DASH = '-'.repeat(COLS);
const pad3 = (v) => String(Math.round(norm360(v)) || 360).padStart(3, '0');
const nm = (d) => `${d < 100 ? d.toFixed(1) : Math.round(d)}NM`.replace('0.', '0.');
const clockOf = (sec) => { const m = Math.floor(sec / 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const latText = (lat) => `${lat >= 0 ? 'N' : 'S'}${String(Math.floor(Math.abs(lat))).padStart(2, '0')}${DEG}${((Math.abs(lat) % 1) * 60).toFixed(2).padStart(5, '0')}`;
const lonText = (lon) => `${lon >= 0 ? 'E' : 'W'}${String(Math.floor(Math.abs(lon))).padStart(3, '0')}${DEG}${((Math.abs(lon) % 1) * 60).toFixed(2).padStart(5, '0')}`;
const posText = (p) => `${latText(p.lat)} ${lonText(p.lon)}`;
const acLatLon = (ctx) => latLonIn(ctx.f, ctx.ac);
const restriction = (g) => {
  if (g.t === 'rwy' && g.seg === 'appr') return '---/   RWY';
  const spd = g.t === 'hold' ? String(HOLD_KIAS) : g.spd ? String(g.spd) : '---';
  const a = g.alt ? `${g.alt.a}${g.alt.d}` : '-----';
  return `${spd}/${a.padStart(6)}`;
};
const holdsOf = (plan) => plan.legs.map((g, i) => ({ g, i })).filter((x) => x.g.t === 'hold');
const titleOf = (st, name, which = 'act') => (which === 'sec' ? [[`SEC ${name}${name === 'FPLN' && st.sec.name ? ` ${st.sec.name}` : ''}`, 'c']] : st.mod ? [['MOD ', 'w'], [name, 'c']] : [['ACT ', 'c'], [name, 'c']]);
const cancelMod = (st) => unpost({ ...st, mod: null, holdPrompt: false, exitCancel: false }, 'EXEC FPLN MOD');

// The FPLN page's rows under VIA and TO: a run of legs flown by one procedure or airway is a row.
function routeRows(plan) {
  const rows = [];
  let afterDisc = false;
  plan.legs.forEach((g, i) => {
    if (i === 0) return;
    if (g.t === 'disc') { afterDisc = true; if (i === 1) rows.push({ via: '-----', to: BOXES, active: true }); return; }
    if (g.t === 'hold' || g.t === 'alt' || g.t === 'pt' || g.t === 'intc') return;
    const last = rows[rows.length - 1];
    if (!afterDisc && last && g.via && g.via !== 'DIRECT' && last.via === g.via) last.to = g.id;
    else rows.push({ via: afterDisc ? '' : g.via || 'DIRECT', to: g.id, disc: afterDisc, active: i === 1, i });
    afterDisc = false;
  });
  return rows;
}

const PAGES = {};

PAGES.STATUS = {
  view: (st, ctx) => {
    const { current: cur2, old } = st.dates;
    const active = st.db === 'old' ? [[old, 'y']] : cur2;
    return {
      title: cy('STATUS'),
      rows: [
        { L: ' NAV DATA', l: 'J6-AMER' },
        { L: ' ACTIVE DATA BASE', l: active },
        { L: ' SEC DATA BASE', l: [[st.db === 'old' ? cur2 : old, 'w']] },
        { L: ' UTC', R: 'DATE ', l: clockOf(st.utc0 + ctx.ac.t), r: st.dates.today },
        { L: ' PROGRAM', l: 'SCID 832-4120-066' },
        { L: DASH, l: '<INDEX', r: 'POS INIT>' },
      ],
    };
  },
  lsk: (st, side, n) => {
    if (side === 'L' && n === 6) return go(st, 'INDEX');
    if (side === 'R' && n === 6) return go(st, 'POSINIT');
    // The data bases swap: the secondary's dates copied down, then entered over the active's.
    if (side === 'L' && n === 3 && !st.scratch) return { ...st, scratch: st.db === 'old' ? st.dates.current : st.dates.old };
    if (side === 'L' && n === 2) {
      if (!st.scratch) return bad(st);
      const want = st.db === 'old' ? st.dates.current : st.dates.old;
      return st.scratch === want ? used({ ...st, db: st.db === 'old' ? 'ok' : 'old' }) : bad(st);
    }
    return st;
  },
};

const INDEX = [
  [['<STATUS', 'STATUS'], ['<POS INIT', 'POSINIT'], ['<VORDME CTL', 'VORDME'], ['<GPS CTL', 'GPSCTL'], ['<FMS CTL', 'FMSCTL'], null],
  [['GPS POS>', 'GPSPOS'], ['FREQUENCY>', 'FREQ'], ['FIX>', 'FIX'], ['HOLD>', 'HOLD'], ['PROG>', 'PROG'], ['SEC FPLN>', 'SECFPLN']],
];
const INDEX2 = [['ROUTE MENU>', 'ROUTEMENU'], ['DATA BASE>', 'DATABASE'], ['DB DISK OPS>', 'DBDISK'], ['DEFAULTS>', 'DEFAULTS'], ['ARR DATA>', 'ARRDATA'], null];
function openHold(st, which = 'act') {
  const holds = holdsOf(planOf(st, which));
  if (!holds.length) return { ...go(st, 'LEGS', { which }), holdPrompt: true };
  return holds.length > 1 ? go(st, 'HOLDLIST', { which }) : go(st, 'HOLD', { which });
}
PAGES.INDEX = {
  view: (st) => ({
    title: cy('INDEX'),
    rows: st.page.n === 1
      ? INDEX[0].map((l, i) => ({ l: l ? l[0] : '', r: INDEX[1][i][0] }))
      : INDEX2.map((r) => ({ r: r ? r[0] : '' })),
  }),
  lsk: (st, side, n) => {
    const hit = st.page.n === 1 ? INDEX[side === 'L' ? 0 : 1][n - 1] : side === 'R' ? INDEX2[n - 1] : null;
    if (!hit) return st;
    if (hit[1] === 'HOLD') return openHold(st);
    if (hit[1] === 'SECFPLN') return go(st, 'FPLN', { which: 'sec' });
    return go(st, hit[1], { which: 'act' });
  },
};

PAGES.POSINIT = {
  view: (st, ctx) => {
    const here = posText(acLatLon(ctx));
    const fmsPos = st.posSet ? here : `---${DEG}--.-- ----${DEG}--.--`;
    if (st.page.n === 2) {
      return { title: cy('POS INIT'), rows: [
        { L: ' FMS POS', R: 'GS', l: fmsPos, r: st.posSet ? String(Math.round(ctx.onGround ? 0 : ctx.gs)) : '' },
        { L: ' GPS POS', l: here, r: String(Math.round(ctx.onGround ? 0 : ctx.gs)) },
        {}, {}, {}, { L: DASH, l: '<INDEX', r: 'FPLN>' },
      ] };
    }
    const apt = st.refApt && airport(st.refApt);
    return { title: cy('POS INIT'), rows: [
      { L: ' FMS POS', l: fmsPos },
      { L: ' AIRPORT', l: apt ? `${st.refApt}  ${posText(apt).slice(0, 19)}` : '----' },
      { L: ' PILOT/REF WPT', l: '-----' },
      { R: 'SET POS TO GPS ', r: `${here}>` },
      { R: 'SET POS     ', r: st.posSet ? here : `---${DEG}--.-- ----${DEG}--.--` },
      { L: DASH, l: '<INDEX', r: 'FPLN>' },
    ] };
  },
  lsk: (st, side, n, ctx) => {
    if (n === 6) return side === 'L' ? go(st, 'INDEX') : go(st, 'FPLN', { which: 'act' });
    const here = posText(acLatLon(ctx)).replace(new RegExp(DEG, 'g'), ' ');
    // A position shown is copied to the scratchpad by its key: the GPS's on either page, and the
    // FMS's own once it is set.
    if (st.page.n !== 1) return side === 'L' && (n === 2 || (n === 1 && st.posSet)) ? { ...st, scratch: here } : st;
    if ((side === 'R' && n === 4) || (side === 'L' && n === 1 && st.posSet)) return { ...st, scratch: here };
    if (side === 'R' && n === 5) return /^[NS]\d\d \d\d\.\d\d [EW]\d{3} \d\d\.\d\d$/.test(st.scratch) ? used({ ...st, posSet: true }) : bad(st);
    if (side === 'L' && n === 2) {
      if (!st.scratch) return st;
      return airport(st.scratch) ? used({ ...st, refApt: st.scratch }) : bad(st, 'NOT IN DATA BASE');
    }
    return st;
  },
};

// FPLN, as the trainer draws it: origin, distance and destination; route and alternate; on deck
// the origin runway; then the route's rows under VIA and TO (one on deck, two in the air, four on
// each later page); COPY ACTIVE; the second plan and, in the air, the offset.
const fplnFirst = (ctx) => (ctx.onGround ? 1 : 2);
const fplnPages = (st, ctx) => 1 + Math.ceil(Math.max(0, routeRows(planOf(st, st.page.which)).length + 1 - fplnFirst(ctx)) / 4);
// Which route row each of the page's first four lines holds (null: not a route line).
function fplnSlots(st, ctx) {
  if (st.page.n > 1) { const from = fplnFirst(ctx) + (st.page.n - 2) * 4; return [from, from + 1, from + 2, from + 3]; }
  return ctx.onGround ? [null, null, null, 0] : [null, null, 0, 1];
}
PAGES.FPLN = {
  view: (st, ctx) => {
    const { which } = st.page;
    const plan = planOf(st, which);
    const rows = routeRows(plan);
    const total = totalDist(plan, ctx);
    const slots = fplnSlots(st, ctx);
    const routeRow = (k, head) => {
      const r = rows[k];
      const labels = head ? { L: ' VIA', R: 'TO ' } : {};
      if (!r) return k === rows.length ? { ...labels, l: plan.via || '-----', r: '-----' } : labels;
      return { ...labels, ...(r.disc ? { L: '---- DISCONTINUITY ----', R: undefined } : {}), l: r.active ? gr(r.via) : r.via, r: r.active ? gr(r.to) : r.to };
    };
    const body = slots.map((k, line) => {
      if (k != null) return routeRow(k, k === 0);
      if (line === 0) return { L: ' ORIGIN', C: 'DIST', R: 'DEST ', l: plan.origin || BOX.repeat(4), c: total == null ? '----' : String(Math.round(total)), r: plan.dest || BOX.repeat(4) };
      if (line === 1) return { L: ' ROUTE', R: 'ALTN ', l: plan.name || '----------', r: plan.altn || '----' };
      return { R: 'ORIG RWY ', r: plan.origRwy ? `RW${plan.origRwy}` : '' };
    });
    // A route named on the ROUTE line is asked for before it is loaded (the FMS trainer): the
    // page is a MOD, the name is on the ROUTE line, and the question is over line 6.
    if (st.routeAsk) {
      body[1] = { ...body[1], l: st.routeAsk };
      body.push({});
      body.push({ L: [['---- LOAD NEW ROUTE? ---', 'c']], l: '<YES', r: 'NO>' });
      return { title: which === 'sec' ? titleOf(st, 'FPLN', which) : [['MOD ', 'w'], ['FPLN', 'c']], rows: body };
    }
    if (which === 'sec') {
      body.push({ L: DASH, l: '<ROUTE MENU', r: plan.origin ? 'ACTIVATE>' : '' });
      body.push({ l: '<SEC LEGS' });
    } else {
      body.push({ L: DASH, l: st.mod ? '' : '<COPY ACTIVE' });
      body.push({ R: ctx.onGround ? '' : 'OFFSET ', l: st.mod ? '<CANCEL MOD' : '<SEC FPLN', r: ctx.onGround ? 'PERF INIT>' : '---' });
    }
    return { title: titleOf(st, 'FPLN', which), rows: body };
  },
  lsk: (st, side, n, ctx) => {
    const { which } = st.page;
    const plan = planOf(st, which);
    if (st.routeAsk) {
      if (n !== 6) return st;
      const r = routesOf(st).find((x) => x.name === st.routeAsk);
      const made = side === 'L' && r ? r.plan || planFromRoute(r, ctx.f) : null;
      if (!made) return { ...st, routeAsk: null };
      return which === 'sec' ? { ...st, routeAsk: null, sec: made } : { ...st, routeAsk: null, mod: made, keyT: ctx.ac.t || 0 };
    }
    if (n === 6) {
      if (side === 'R') return which === 'sec' || !ctx.onGround ? st : go(st, 'PERFINIT');
      if (which === 'sec') return go(st, 'LEGS', { which: 'sec' });
      return st.mod ? cancelMod(st) : go(st, 'FPLN', { which: 'sec' });
    }
    if (n === 5) {
      // ACTIVATE: the second plan becomes a modification of the active one, shown on LEGS.
      if (which === 'sec' && side === 'L') return go(st, 'ROUTEMENU');
      if (which === 'sec' && side === 'R' && plan.origin) return go({ ...st, mod: { ...st.sec } }, 'LEGS', { which: 'act' });
      if (which === 'act' && side === 'L' && !st.mod) return { ...st, sec: { ...st.act } };
      return st;
    }
    const text = st.scratch;
    const k = fplnSlots(st, ctx)[n - 1];
    if (k == null) {
      const field = n === 1 ? (side === 'L' ? 'origin' : 'dest') : n === 2 && side === 'R' ? 'altn' : null;
      // ROUTE: a route of the pilot route list by its name.
      if (n === 2 && side === 'L') {
        if (!text) return plan.name ? { ...st, scratch: plan.name } : st;
        return routesOf(st).some((x) => x.name === text) ? used({ ...st, routeAsk: text }) : bad(st, 'NOT IN DATA BASE');
      }
      if (!field) return st;
      if (!text) return plan[field] ? { ...st, scratch: plan[field] } : st;
      if (text === 'DELETE') return used(edit(st, which, (p) => (field === 'origin' ? emptyPlan() : { ...p, [field]: null })));
      if (!airport(text)) return bad(st, 'NOT IN DATA BASE');
      return used(edit(st, which, (p) => {
        if (field !== 'origin') return { ...p, [field]: text };
        return withOrigin({ ...emptyPlan(), dest: p.dest, altn: p.altn, origin: text });
      }));
    }
    // A route row: TO takes a waypoint (a direct leg, or the end of the airway just entered under
    // VIA); VIA an airway from the last waypoint.
    const rows = routeRows(plan);
    if (!plan.origin) return st;
    if (!text) return rows[k] && side === 'R' ? { ...st, scratch: rows[k].to } : st;
    const endAt = plan.legs.findIndex((g, i) => i > 0 && (g.seg === 'star' || g.seg === 'appr' || g.seg === 'missed'));
    const at = endAt < 0 ? plan.legs.length : endAt;
    if (side === 'L') return isAirway(text) ? used(edit(st, which, (p) => ({ ...p, via: text }))) : bad(st, 'NOT IN DATA BASE');
    if (choosing(st, text)) return choose(st, text, `${side}${n}`);
    const r = named(text, ctx.f, st);
    if (!r) return bad(st, 'NOT IN DATA BASE');
    const rest = (p) => (p.legs.slice(at).length ? [disc(), ...p.legs.slice(at)] : []);
    if (plan.via) {
      const prev = plan.legs[at - 1];
      const ids = prev ? airwayBetween(plan.via, prev.id, r.id) : null;
      if (!ids) return bad(st);
      const block = ids.map((id) => wpLeg(lookup(id), { via: plan.via }));
      return used(edit(st, which, (p) => ({ ...p, via: null, legs: tidy([...p.legs.slice(0, at), ...block, ...rest(p)]) })));
    }
    return used(edit(st, which, (p) => ({ ...p, legs: tidy([...p.legs.slice(0, at), wpLeg(r), ...rest(p)]) })));
  },
};
function totalDist(plan, ctx) {
  const o = airport(plan.origin);
  const d = airport(plan.dest);
  if (!o || !d) return null;
  // The distance along the legs to the destination, or straight there with none.
  const P = placesOf(ctx.f, plan.legs).filter(Boolean);
  if (P.length < 2) return distance(placeIn(ctx.f, o), placeIn(ctx.f, d));
  let sum = 0;
  for (let i = 1; i < P.length; i += 1) sum += distance(P[i - 1], P[i]);
  return sum + distance(P[P.length - 1], placeIn(ctx.f, d));
}

// LEGS: the FROM waypoint and four legs on the first page, five on each after.
function legLines(st, ctx, which) {
  const plan = planOf(st, which);
  const P = placesOf(ctx.f, plan.legs);
  const live = which === 'act' && !st.mod && st.posSet;
  return plan.legs.map((g, i) => {
    const to = i === 1;
    const col = to ? 'g' : 'w';
    if (i === 0) return { i, l: cy(g.id) };
    if (g.t === 'disc') return { i, L: [[' THEN', to ? 'g' : 'c']], l: [[BOXES, to ? 'g' : 'w'], [' - DISCONTINUITY -', 'w']] };
    if (g.t === 'hold') return { i, L: [['  HOLD AT', to ? 'g' : 'c']], l: [[g.id, col]], r: mg(restriction(g)) };
    if (g.t === 'pt') return { i, L: [['  P-TURN', col]], C: mg(g.alt ? `${st.vnav.angle.toFixed(1)}${DEG}` : ''), l: [[g.id, col]], r: mg(restriction(g)) };
    const a = prevPlace(plan.legs, P, i);
    let crs = a && P[i] ? bearing(a, P[i]) : null;
    let d = a && P[i] ? distance(a, P[i]) : null;
    if (g.t === 'alt' || g.t === 'intc') crs = g.crs;
    // The active leg is read from the aircraft (NATOPS, Legs page).
    if (to && live && P[1] && g.t !== 'alt' && !ctx.onGround) { d = distance(ctx.ac, P[1]); if (g.t !== 'intc') crs = bearing(ctx.ac, P[1]); }
    if (to && plan.legs[0].t === 'dir' && plan.legs[0].pending && P[1]) { d = distance(ctx.ac, P[1]); crs = bearing(ctx.ac, P[1]); }
    const lead = g.df && !to ? ' (DIR)' : crs == null ? '' : ` ${pad3(crs)}${DEG}${g.t === 'intc' ? 'H' : ''}`;
    const label = [[`${lead} ${d == null ? '' : nm(d).padStart(7)}`, to ? 'g' : 'w']];
    const ang = g.alt && g.seg !== 'missed' && g.t !== 'alt' ? `${(g.ang || st.vnav.angle).toFixed(1)}${DEG}` : '';
    return { i, L: label, C: g.missedStart ? undefined : mg(ang), R: g.missedStart ? 'MISSED APPR' : undefined, l: [[g.id, col]], r: mg(restriction(g)) };
  });
}
PAGES.LEGS = {
  view: (st, ctx) => {
    const { which } = st.page;
    const plan = planOf(st, which);
    const lines = legLines(st, ctx, which);
    lines.push({ i: lines.length, l: '-----', end: true });
    const from = (st.page.n - 1) * 5;
    const body = [0, 1, 2, 3, 4].map((k) => lines[from + k] || {});
    if (st.page.n === 1 && which === 'act' && !st.mod) {
      const inhibit = st.seq === 'INHIBIT' || (plan.legs[1] && plan.legs[1].t === 'disc');
      body[0] = { ...body[0], R: 'SEQUENCE ', r: [['AUTO', inhibit ? 'w' : 'g'], ['/', 'w'], ['INHIBIT', inhibit ? 'g' : 'w']] };
    }
    let left = which === 'sec' ? '<SEC FPLN' : ctx.onGround ? '<RWY UPDATE' : '';
    if (which === 'act' && !st.mod && plan.legs.some((g, i) => i >= 1 && i <= 2 && g.t === 'hold')) left = st.exitHold ? '<CANCEL EXIT' : '<EXIT HOLD';
    if (which === 'act' && st.mod) left = '<CANCEL MOD';
    const exitNote = which !== 'act' ? null : st.mod && st.exitCancel ? 'EXIT CANCLD' : !st.mod && st.exitHold ? 'EXIT SEL' : null;
    let tail = { L: exitNote ? `${'-'.repeat(Math.floor((COLS - exitNote.length - 2) / 2))} ${exitNote} `.padEnd(COLS, '-') : DASH, l: left, r: 'LEG WIND>' };
    if (st.holdPrompt) tail = { L: [['-------- HOLD AT -------', 'c']], l: BOXES, r: 'LEG WIND>' };
    else if (which === 'act' && st.mod && st.mod.direct) {
      const v = st.mod.intc != null ? st.mod.intc : st.mod.intcDefault;
      tail = { L: DASH, R: 'INTC CRS ', l: left, r: v == null ? `---${DEG}>` : `${pad3(v)}${DEG}>` };
    }
    body.push(tail);
    return { title: titleOf(st, 'LEGS', which), rows: body };
  },
  lsk: (st, side, n, ctx) => {
    const { which } = st.page;
    const plan = planOf(st, which);
    const text = st.scratch;
    if (n === 6) {
      if (side === 'R') {
        if (which === 'act' && st.mod && st.mod.direct) {
          if (!/^\d{1,3}$/.test(text) || Number(text) > 360) return text ? bad(st) : st;
          return used({ ...st, mod: { ...st.mod, intc: Number(text) % 360 || 360 } });
        }
        return st;
      }
      if (st.holdPrompt) {
        // HOLD AT: a waypoint of the plan, which gets the hold after it.
        const i = plan.legs.findIndex((g, k) => k >= 1 && g.t !== 'hold' && g.t !== 'disc' && g.id === text);
        if (i < 1 || !positioned(plan.legs[i])) return bad(st);
        const h = holdDefaults(ctx.f, plan.legs, i, ctx.gs);
        const leg = { t: 'hold', id: plan.legs[i].id, lat: plan.legs[i].lat, lon: plan.legs[i].lon, alt: plan.legs[i].alt, hold: h };
        const next = edit(used({ ...st, holdPrompt: false }), which, (p) => ({ ...p, legs: [...p.legs.slice(0, i + 1), leg, ...p.legs.slice(i + 1)] }));
        const order = holdsOf(planOf(next, which)).findIndex((x) => x.i === i + 1);
        return go(next, 'HOLD', { which, n: order + 1 });
      }
      if (which === 'sec') return go(st, 'FPLN', { which: 'sec' });
      if (st.mod) return cancelMod(st);
      // The exit is chosen at once; taking it back is a modification to execute (the trainer).
      if (plan.legs.some((g, i) => i >= 1 && i <= 2 && g.t === 'hold')) return st.exitHold ? { ...st, mod: st.act, exitCancel: true, keyT: ctx.ac.t } : { ...st, exitHold: true };
      return st;
    }
    const i = (st.page.n - 1) * 5 + (n - 1);
    const g = plan.legs[i];
    if (side === 'R') {
      if (i === 0 && st.page.n === 1 && which === 'act' && !st.mod) return { ...st, seq: st.seq === 'AUTO' ? 'INHIBIT' : 'AUTO' };
      if (!g || i === 0 || g.t === 'disc' || !text) return st;
      if (text === 'DELETE') return used(edit(st, which, (p) => ({ ...p, legs: p.legs.map((x, k) => (k === i ? { ...x, alt: x.t === 'alt' ? x.alt : null, spd: undefined } : x)) })));
      const res = parseRestriction(text);
      if (!res) return bad(st);
      return used(edit(st, which, (p) => ({ ...p, legs: p.legs.map((x, k) => (k === i ? { ...x, ...(res.spd != null ? { spd: res.spd } : {}), ...(res.alt ? { alt: res.alt } : {}) } : x)) })));
    }
    if (!text) return g && g.t !== 'disc' && g.id !== '(DIR)' ? { ...st, scratch: g.id } : st;
    if (text === 'DELETE') {
      if (!g || i === 0) return bad(st);
      return used(edit(st, which, (p) => ({ ...p, legs: tidy(p.legs.filter((x, k) => k !== i)) })));
    }
    if (i > plan.legs.length) return bad(st);
    if (choosing(st, text)) return choose(st, text, `${side}${n}`);
    // A leg of the plan the data base has no name for ((INTC), (500)) is still brought up the
    // plan: it is already further down, so the legs between go.
    const below = i >= 1 && plan.legs.some((x, k) => k >= i && x.t !== 'hold' && x.t !== 'disc' && x.id === text);
    const r = named(text, ctx.f, st) || (below ? { id: text } : null);
    if (!r) return bad(st, 'NOT IN DATA BASE');
    if (!plan.legs.length) return bad(st);
    return used(edit(st, which, (p) => enterLeg(p, Math.min(i, p.legs.length), r, ctx)));
  },
};

// DIRECT-TO (Fig. 20.3-37): the plan's waypoints, each a direct-to at its left key; an entry at
// the top a direct-to off the plan.
PAGES.DIR = {
  view: (st, ctx) => {
    const plan = cur(st);
    const P = placesOf(ctx.f, plan.legs);
    const list = plan.legs.map((g, i) => ({ g, i })).filter((x) => x.i >= 1 && x.g.t !== 'disc' && x.g.t !== 'hold' && x.g.t !== 'alt' && x.g.t !== 'pt' && x.g.t !== 'intc');
    const from = (st.page.n - 1) * 4;
    const body = [{ l: '<-----', r: '' }];
    [0, 1, 2, 3].forEach((k) => {
      const x = list[from + k];
      if (!x) { body.push({}); return; }
      const brg = P[x.i] ? ` ${pad3(bearing(ctx.ac, P[x.i]))}${DEG}` : '';
      body.push({ L: brg, l: `<${x.g.id}`, r: x.g.alt ? `${x.g.alt.a}${x.g.alt.d}>` : '' });
    });
    body.push({ L: '-'.repeat(16), R: 'ALT SEL ', l: st.mod ? '<CANCEL MOD' : '', r: ctx.pre == null ? '' : String(ctx.pre) });
    return { title: titleOf(st, 'DIRECT-TO'), rows: body };
  },
  lsk: (st, side, n, ctx) => {
    if (n === 6) return side === 'L' && st.mod ? cancelMod(st) : st;
    if (side !== 'L') return st; // ESTIMATE: the vertical direct-to is not modelled
    const plan = cur(st);
    if (n === 1) {
      if (!st.scratch) return st;
      if (choosing(st, st.scratch)) return choose(st, st.scratch, 'L1');
      const r = named(st.scratch, ctx.f, st);
      if (!r) return bad(st, 'NOT IN DATA BASE');
      return go(used({ ...st, mod: directTo(plan, r, ctx) }), 'LEGS', { which: 'act' });
    }
    const list = plan.legs.filter((g, i) => i >= 1 && g.t !== 'disc' && g.t !== 'hold' && g.t !== 'alt' && g.t !== 'pt' && g.t !== 'intc');
    const g = list[(st.page.n - 1) * 4 + (n - 2)];
    return g ? go({ ...st, mod: directTo(plan, g, ctx) }, 'LEGS', { which: 'act' }) : st;
  },
};

// DEP/ARR.
function openDepArr(st, ctx) {
  const plan = cur(st);
  if (!plan.origin) return go(st, 'DEPARR');
  // On deck the origin's departures; airborne near the origin and under half way, its arrivals;
  // else the destination's (NATOPS, Arrival Page).
  if (ctx.onGround) return go(st, 'DEP', { which: 'act', icao: plan.origin });
  const o = airport(plan.origin);
  const d = airport(plan.dest);
  const fromO = distance(placeIn(ctx.f, o), ctx.ac);
  const half = d ? distance(placeIn(ctx.f, o), placeIn(ctx.f, d)) / 2 : Infinity;
  if (!d || (fromO < 50 && fromO < half)) return go(st, 'ARR', { which: 'act', icao: plan.origin });
  return go(st, 'ARR', { which: 'act', icao: plan.dest });
}
PAGES.DEPARR = {
  view: (st) => {
    const rows = [];
    const a = cur(st);
    const pair = (id) => ({ l: '<DEP', c: id, r: 'ARR>' });
    rows.push({ C: [[st.mod ? 'MOD FPLN' : 'ACT FPLN', 'c']], ...(a.origin ? pair(a.origin) : {}) });
    rows.push(a.dest ? pair(a.dest) : {});
    rows.push({ C: cy('SEC FPLN'), ...(st.sec.origin ? pair(st.sec.origin) : {}) });
    rows.push(st.sec.dest ? pair(st.sec.dest) : {});
    rows.push({});
    rows.push({ L: ' DEP', C: 'OTHER', R: 'ARR ', l: '<----', r: '---->' });
    return { title: cy('DEP/ARR INDEX'), rows };
  },
  lsk: (st, side, n) => {
    const a = cur(st);
    const ids = [a.origin, a.dest, st.sec.origin, st.sec.dest];
    let icao = n <= 4 ? ids[n - 1] : null;
    let which = n <= 2 ? 'act' : 'sec';
    if (n === 6) {
      if (!airport(st.scratch)) return st.scratch ? bad(st, 'NOT IN DATA BASE') : st;
      icao = st.scratch;
      which = 'act';
    }
    if (!icao) return st;
    return go(n === 6 ? used(st) : st, side === 'L' ? 'DEP' : 'ARR', { which, icao });
  },
};
const rnavOk = { fn: () => true };
// The RNAV approaches offered: those whose plate has been read (set by the page from plates.js).
export const setRnavPlates = (fn) => { rnavOk.fn = fn; };
function depLists(st) {
  const { which, icao } = st.page;
  const plan = planOf(st, which);
  const mine = plan.origin === icao;
  const sid = mine ? plan.sid : null;
  const rw = mine ? plan.origRwy : null;
  const left = [];
  if (sid) {
    left.push({ text: sid, sel: true, pick: { sid: null, sidTrans: null } });
    const p = sidOf(icao, sid);
    const trans = p ? Object.keys(p.transitions).sort() : [];
    if (trans.length) left.push({ label: ' TRANS' });
    (plan.sidTrans ? [plan.sidTrans] : trans).forEach((t) => left.push({ text: t, sel: plan.sidTrans === t, pick: { sidTrans: plan.sidTrans === t ? null : t } }));
  } else {
    const all = sidsOf(icao);
    if (!all.length) left.push({ text: ' NONE' });
    all.forEach((s) => left.push({ text: s, pick: { sid: s, sidTrans: null } }));
  }
  const right = rw
    ? [{ text: `RW${rw}`, sel: true, pick: { origRwy: null } }]
    : runwaysOf(icao).map((r) => ({ text: `RW${r}`, pick: { origRwy: r } }));
  return { left, right, mine };
}
function arrLists(st) {
  const { which, icao } = st.page;
  const plan = planOf(st, which);
  const mine = plan.dest === icao || (plan.origin === icao && !plan.dest) || plan.origin === icao;
  const left = [];
  if (plan.star && mine) {
    left.push({ text: plan.star, sel: true, pick: { star: null, starTrans: null } });
    const p = starOf(icao, plan.star);
    const trans = p ? Object.keys(p.transitions).sort() : [];
    if (trans.length) left.push({ label: ' TRANS' });
    (plan.starTrans ? [plan.starTrans] : trans).forEach((t) => left.push({ text: t, sel: plan.starTrans === t, pick: { starTrans: plan.starTrans === t ? null : t } }));
  } else {
    const all = starsOf(icao);
    if (!all.length) left.push({ text: ' NONE' });
    all.forEach((s) => left.push({ text: s, pick: { star: s, starTrans: null } }));
  }
  const apprs = arrivalsOf(icao, rnavOk.fn);
  const right = [];
  const sel = mine && plan.appr ? apprs.find((a) => a.key === plan.appr) : null;
  if (sel) {
    right.push({ text: sel.name, sel: true, pick: { appr: null, apprTrans: null } });
    right.push({ label: 'TRANS ' });
    if (!plan.apprTrans) right.push({ text: 'VECTORS', sel: true });
    (plan.apprTrans ? [plan.apprTrans] : sel.trans).forEach((t) => right.push({ text: t, sel: plan.apprTrans === t, pick: { apprTrans: plan.apprTrans === t ? null : t } }));
  } else apprs.forEach((a) => right.push({ text: a.name, pick: { appr: a.key, apprTrans: null } }));
  return { left, right, mine };
}
// A list's items on six-row pages: a label takes the label line of the row its next item is on.
function listRows(items, page) {
  const rows = [];
  let label = null;
  items.forEach((it) => {
    if (it.label) { label = it.label; return; }
    rows.push({ ...it, label });
    label = null;
  });
  return rows.slice((page - 1) * 5, page * 5);
}
function depArrView(st, lists, name, heads) {
  const { which } = st.page;
  const L = listRows(lists.left, st.page.n);
  const R = listRows(lists.right, st.page.n);
  const tag = (it) => (which === 'sec' || st.mod ? '<SEL>' : '<ACT>');
  const body = [0, 1, 2, 3, 4].map((k) => {
    const l = L[k];
    const r = R[k];
    return {
      L: k === 0 ? heads[0] : l && l.label,
      C: k === 0 ? cy(which === 'sec' ? 'SEC FPLN' : st.mod ? 'MOD FPLN' : 'ACT FPLN') : undefined,
      R: k === 0 ? heads[1] : r && r.label,
      l: l ? (l.sel ? [[`${l.text} `, 'w'], [tag(l), 'w']] : l.text) : '',
      r: r ? (r.sel ? [[`${tag(r)} `, 'w'], [r.text, 'w']] : r.text) : '',
    };
  });
  body.push({ L: DASH, l: '<DEP/ARR IDX', r: which === 'sec' ? 'SEC FPLN>' : 'FPLN>' });
  return { title: cy(`${st.page.icao} ${name}`), rows: body };
}
function depArrLsk(st, side, n, lists, apply) {
  const { which } = st.page;
  if (n === 6) {
    if (side === 'R') return go(st, 'FPLN', { which });
    return go(st, 'DEPARR');
  }
  const it = listRows(side === 'L' ? lists.left : lists.right, st.page.n)[n - 1];
  if (!it || !it.pick) return st;
  return { ...edit(st, which, (p) => apply({ ...p, ...it.pick }, Object.keys(it.pick))), page: { ...st.page, n: 1 } };
}
PAGES.DEP = {
  view: (st) => depArrView(st, depLists(st), 'DEPART', [' SIDS', 'RWYS ']),
  lsk: (st, side, n) => {
    const lists = depLists(st);
    if (!lists.mine && n < 6) return st;
    return depArrLsk(st, side, n, lists, (p) => withSid(withOrigin(p)));
  },
};
PAGES.ARR = {
  view: (st) => depArrView(st, arrLists(st), 'ARRIVAL', [' STARS', 'APPR ']),
  lsk: (st, side, n) => {
    const { icao } = st.page;
    return depArrLsk(st, side, n, arrLists(st), (p) => withStar(withAppr(p, icao), icao));
  },
};

// FPLN HOLD (Fig. 20.3-23) and the hold list.
PAGES.HOLDLIST = {
  view: (st) => {
    const { which } = st.page;
    const holds = holdsOf(planOf(st, which));
    const body = [0, 1, 2, 3].map((k) => (holds[k] ? { L: holds[k].g.seg === 'missed' ? ' MISSED APPROACH' : undefined, l: `<${holds[k].g.id}` } : {}));
    body.push({ r: 'NEW HOLD>' });
    body.push({ r: st.mod ? 'CANCEL MOD>' : '' });
    return { title: [[st.mod ? 'MOD' : 'ACT', st.mod ? 'w' : 'c'], ['   HOLD LIST', 'c']], rows: body };
  },
  lsk: (st, side, n) => {
    const { which } = st.page;
    if (side === 'R' && n === 5) return { ...go(st, 'LEGS', { which }), holdPrompt: true };
    if (side === 'R' && n === 6) return st.mod ? cancelMod(st) : st;
    const holds = holdsOf(planOf(st, which));
    return side === 'L' && holds[n - 1] ? go(st, 'HOLD', { which, n }) : st;
  },
};
PAGES.HOLD = {
  view: (st, ctx) => {
    const { which } = st.page;
    const plan = planOf(st, which);
    const holds = holdsOf(plan);
    const x = holds[st.page.n - 1];
    if (!x) return { title: titleOf(st, 'FPLN HOLD', which), rows: [{}, {}, {}, {}, { r: 'NEW HOLD>' }, { L: DASH, l: st.mod ? '<CANCEL MOD' : '' }] };
    const h = x.g.hold;
    // The entry for the track the fix will be reached on: the aircraft's when it is the next
    // waypoint, else the leg into it.
    const into = x.i <= 2 && !ctx.onGround ? (ctx.track == null ? ctx.ac.hdg : ctx.track) : courseInto(ctx.f, plan.legs, x.i - 1);
    const kind = entryKind(h.inbound, h.right, into == null ? h.inbound : into);
    const gs = Math.max(ctx.onGround ? 0 : ctx.gs || 0, 120);
    // The leg's length is shown for the holding speed (the trainer: 2.8 to 3.2 NM a minute at 175).
    const len = holdLen(h, HOLD_KIAS);
    const P = placesOf(ctx.f, plan.legs);
    const eta = !ctx.onGround && x.i <= 2 && P[x.i] ? clockOf(st.utc0 + ctx.ac.t + (distance(ctx.ac, P[x.i]) / gs) * 3600) : '--:--';
    return { title: titleOf(st, 'FPLN HOLD', which), rows: [
      { L: ' FIX    ENTRY', R: 'HOLD SPD ', l: [[x.g.id.padEnd(8), 'w'], [ENTRY_TEXT[kind], 'w']], r: [['FAA', 'g'], ['/ICAO', 'w']] },
      { L: ' QUAD/RADIAL', R: 'MAX KIAS ', l: `--/---${DEG}`, r: String(HOLD_KIAS) },
      { L: ' INBD CRS/DIR', R: 'FIX ETA ', l: `${pad3(h.inbound)}${DEG}/${h.right ? 'R' : 'L'} TURN`, r: eta },
      { L: ' LEG TIME', R: 'EFC TIME ', l: `${(h.dist != null ? (h.dist / gs) * 60 : h.time || HOLD_TIME).toFixed(1)} MIN`, r: h.efc || '--:--' },
      { L: ' LEG DIST', l: `${len.toFixed(1)} NM`, r: 'NEW HOLD>' },
      { L: DASH, l: which === 'act' && st.mod ? '<CANCEL MOD' : '' },
    ] };
  },
  lsk: (st, side, n) => {
    const { which } = st.page;
    const holds = holdsOf(planOf(st, which));
    const x = holds[st.page.n - 1];
    if (side === 'L' && n === 6) return which === 'act' && st.mod ? cancelMod(st) : st;
    if (side === 'R' && n === 5) return { ...go(st, 'LEGS', { which }), holdPrompt: true };
    if (!x) return st;
    const text = st.scratch;
    const set = (patch) => used(edit(st, which, (p) => ({ ...p, legs: p.legs.map((g, k) => (k === x.i ? { ...g, hold: { ...g.hold, coded: false, ...patch } } : g)) })));
    if (!text) return st;
    if (side === 'L' && n === 3) {
      const m = text.match(/^(\d{1,3})?(?:\/([LR]))?$/);
      if (!m || (!m[1] && !m[2]) || Number(m[1] || 1) > 360) return bad(st);
      return set({ ...(m[1] ? { inbound: Number(m[1]) % 360 || 360 } : {}), ...(m[2] ? { right: m[2] === 'R' } : {}) });
    }
    if (side === 'L' && n === 2) {
      const m = text.match(/^(?:[NSEW]{1,2})?\/?(\d{1,3})$/);
      return m && Number(m[1]) <= 360 ? set({ inbound: norm360(Number(m[1]) + 180) || 360 }) : bad(st);
    }
    if (side === 'L' && n === 4) return /^\d(\.\d)?$/.test(text) && Number(text) > 0 ? set({ time: Number(text), dist: null }) : bad(st);
    if (side === 'L' && n === 5) return /^\d{1,2}(\.\d)?$/.test(text) && Number(text) > 0 ? set({ dist: Number(text), time: null }) : bad(st);
    if (side === 'R' && n === 4) return /^\d{4}$/.test(text) ? set({ efc: `${text.slice(0, 2)}:${text.slice(2)}` }) : bad(st);
    return st;
  },
};

PAGES.PROG = {
  view: (st, ctx) => {
    const plan = st.act;
    const P = placesOf(ctx.f, plan.legs);
    const gs = ctx.onGround ? 0 : ctx.gs || 0;
    if (st.page.n === 2) {
      const act = activeOf(st, ctx);
      const xtk = act && !act.hold ? offCourse(ctx.ac, act.b, act.crs) : null;
      const w = ctx.wind;
      const rel = w && act && !act.hold ? (w.from - act.crs) * RAD : null;
      return { title: cy('PROGRESS'), rows: [
        { L: ' TAILWIND', R: 'CROSSWIND ', l: rel == null ? '--- KT' : `${Math.round(-w.kt * Math.cos(rel))} KT`, r: rel == null ? '- --- KT' : `${Math.sin(rel) >= 0 ? 'R' : 'L'} ${Math.abs(Math.round(w.kt * Math.sin(rel)))} KT` },
        { L: ' WIND', R: 'SAT/ISA DEV ', l: w ? `${pad3(w.from)}T/${String(w.kt).padStart(3)} KT` : '---T/--- KT', r: `+14${DEG}C/  0${DEG}C` },
        { L: ' XTK', R: 'TAS ', l: xtk == null ? '' : `${xtk >= 0 ? 'L' : 'R'} ${Math.abs(xtk).toFixed(2)} NM`, r: `${Math.round(ctx.onGround ? 0 : ctx.tas || gs)} KT` },
        {}, {},
        { C: 'POS ACCURACY   RNP', c: '0.00        ----' },
      ] };
    }
    const fuel = st.perf.fuel;
    const flow = ctx.fuelFlow || 0;
    const dText = (d) => (d == null ? '---' : d < 100 ? d.toFixed(1) : String(Math.round(d))).padStart(5);
    const row = (label, g, d, col = 'w') => {
      const ete = gs > 30 && d != null ? (d / gs) * 60 : null;
      const left = fuel != null && ete != null && flow ? Math.max(0, Math.round(fuel - (flow * ete) / 60)) : null;
      const eteText = ete == null ? '-:--' : `${Math.floor(ete / 60)}:${String(Math.floor(ete % 60)).padStart(2, '0')}`;
      return { L: [[label, 'c']], l: [[(g || '----').padEnd(7), col], [dText(d), col], [eteText.padStart(6), col], [(left == null ? '-----' : String(left)).padStart(6), col]] };
    };
    const ids = plan.legs.map((g, i) => ({ g, i })).filter((x) => x.g.t !== 'disc' && x.g.t !== 'hold');
    const to = ids.find((x) => x.i >= 1);
    const next = ids.find((x) => to && x.i > to.i);
    const dTo = to && P[to.i] ? distance(ctx.ac, P[to.i]) : null;
    const dNext = next && dTo != null && P[next.i] && P[to.i] ? dTo + distance(P[to.i], P[next.i]) : null;
    const dDest = plan.dest ? totalFrom(plan, P, ctx) : null;
    return { title: cy('PROGRESS'), rows: [
      { L: cy(' LAST  DIST  ETE FUEL-LB'), l: [[(plan.legs[0] ? plan.legs[0].id : '----').padEnd(7), 'c'], [dText(P[0] ? distance(ctx.ac, P[0]) : null), 'w']] },
      row(' TO', to && to.g.id, dTo, 'g'),
      row(' NEXT', next && next.g.id, dNext),
      row(' DEST', plan.dest, dDest),
      row(' ALTN', plan.altn, null),
      { L: ' NAVIGATION', c: gr('GPS') },
    ] };
  },
};
function totalFrom(plan, P, ctx) {
  const d = airport(plan.dest);
  if (!d) return null;
  const pts = P.slice(1).filter(Boolean);
  if (!pts.length) return distance(ctx.ac, placeIn(ctx.f, d));
  let sum = distance(ctx.ac, pts[0]);
  for (let i = 1; i < pts.length; i += 1) sum += distance(pts[i - 1], pts[i]);
  return sum + distance(pts[pts.length - 1], placeIn(ctx.f, d));
}

PAGES.GPSCTL = {
  view: (st, ctx) => {
    const dest = st.act.dest;
    const state = !st.raim ? '' : st.raim.state === 'pending' ? 'REQ PENDING' : 'AVAILABLE';
    return { title: cy('GPS CONTROL'), rows: [
      { R: 'POS DIFF ', l: [['GPS   <ENABLED>', 'g']], r: `357${DEG}/ 0.0` },
      {}, {},
      { L: ' SAT DESELECT', l: '--' },
      { L: ' DEST   APPR RAIM', R: 'ETA ', l: [[(dest || '----').padEnd(6), 'w'], [state, 'w']], r: st.raim ? st.raim.eta : '--:--' },
      { L: DASH, l: '<INDEX' },
    ] };
  },
  // An arrival time at the destination, entered on the ETA line, asks for the approach RAIM
  // prediction there: REQ PENDING, then AVAILABLE (the FMS trainer). ESTIMATE: with nothing
  // entered, a time worked from the plan's distance.
  lsk: (st, side, n, ctx) => {
    if (side === 'L' && n === 6) return go(st, 'INDEX');
    if (n !== 5) return st;
    if (!st.act.dest) return st;
    let eta = null;
    if (/^\d{4}$/.test(st.scratch)) eta = `${st.scratch.slice(0, 2)}:${st.scratch.slice(2)}`;
    else if (!st.scratch) {
      const d = totalDist(st.act, ctx);
      eta = clockOf(st.utc0 + ctx.ac.t + ((d || 0) / 180) * 3600 + 600);
    } else return bad(st);
    return used({ ...st, raim: { state: 'pending', t: ctx.ac.t, eta } });
  },
};
PAGES.GPSPOS = {
  view: (st, ctx) => {
    const p = acLatLon(ctx);
    const trueTrack = norm360((ctx.track == null ? ctx.ac.hdg : ctx.track) + ctx.f.magvar);
    const g = (t) => [[t, 'g']];
    return { title: [[`${clockOf(st.utc0 + ctx.ac.t)}     `, 'g'], ['GPS', 'c'], [`    ${st.dates.slashed}`, 'g']], rows: [
      { L: g('  LATITUDE'), R: g('LONGITUDE  '), l: g(latText(p.lat)), r: g(lonText(p.lon)) },
      { C: g(`TRACK ANGLE  ${pad3(trueTrack)}${DEG}TRUE`), c: g(`GROUND SPEED  ${Math.round(ctx.onGround ? 0 : ctx.gs || 0)}`) },
      { C: g('RAIM LIMIT  0.00 NM'), c: g('PROBABLE ERROR  0.00 NM') },
      {},
      { L: g(' GPS MODE:  NAV'), l: g('SATELLITES:  5') },
      {},
    ] };
  },
};

// FIX INFO (Fig. 20.3-22 and its text): a reference waypoint, the course and distance direct to
// it, and one fix on the flight plan worked from it: where a radial from it crosses the plan
// (RAD CROSS), where a distance from it does (DIS CROSS, the nearest crossing ahead), or the point
// abeam it (ABEAM REF). For the fix: its radial and distance from the reference, its position,
// and the distance and time to it along the plan. DELETE on RAD CROSS clears the fix, on REF the
// page. A distance's circle is drawn on the map whether or not the plan crosses it. There are
// two FIX pages ("A second Fix Page is available") and another after each one made, each with
// its own reference and fix. With no groundspeed the times are dashes.
// ESTIMATE: where DIST and ETE are drawn, and that a page holds one fix at a time; FUEL is not
// worked out.
const NO_FIX = { ref: null, by: null };
// A fix keeps the place it was made on: a runway's is still the old airport's after the
// destination changes (the FMS trainer).
const fixSlot = (st, n) => (st.fixes || [])[n - 1] || NO_FIX;
const setFix = (st, n, v) => {
  const fixes = Array.from({ length: Math.max(n, (st.fixes || []).length) }, (_, i) => fixSlot(st, i + 1));
  fixes[n - 1] = v;
  return { ...st, fixes };
};
// Two pages to begin with, and a blank one after the last made (the FMS trainer: no limit found).
const fixPages = (st) => Math.max(2, (st.fixes || []).reduce((m, x, i) => (x.ref ? i + 1 : m), 0) + 1);
const fixRef = (st, n) => { const x = fixSlot(st, n); return x.ref ? x.pt || known(st, x.ref) : null; };
// The plan ahead as segments in the frame, the first from the aircraft, each with the miles
// flown before it.
function planAhead(st, ctx) {
  const { legs } = st.act;
  const P = placesOf(ctx.f, legs);
  const out = [];
  let run = 0;
  for (let i = 1; i < legs.length; i += 1) {
    if (legs[i].t === 'hold') continue;
    const a = i === 1 && !ctx.onGround ? ctx.ac : prevPlace(legs, P, i);
    if (!a || !P[i]) continue;
    const len = distance(a, P[i]);
    out.push({ a, b: P[i], len, run });
    run += len;
  }
  return out;
}
export function fmsFix(st, ctx, n = 1) {
  const r = fixRef(st, n);
  if (!r) return null;
  const ref = placeIn(ctx.f, r);
  const { by } = fixSlot(st, n);
  let hit = null;
  if (by) {
    const u = by.kind === 'rad' ? unitOf(by.v) : null;
    planAhead(st, ctx).some((sg) => {
      const d = { x: sg.b.x - sg.a.x, y: sg.b.y - sg.a.y };
      const w = { x: sg.a.x - ref.x, y: sg.a.y - ref.y };
      let t = null;
      if (by.kind === 'rad') {
        // a + t d = ref + s u
        const den = d.x * u.y - d.y * u.x;
        if (Math.abs(den) > 1e-9) {
          const tt = (u.x * w.y - u.y * w.x) / den;
          const at = { x: sg.a.x + tt * d.x, y: sg.a.y + tt * d.y };
          if (tt >= 0 && tt <= 1 && (at.x - ref.x) * u.x + (at.y - ref.y) * u.y >= 0) t = tt;
        }
      } else if (by.kind === 'dis') {
        const A = d.x * d.x + d.y * d.y; const B = 2 * (w.x * d.x + w.y * d.y); const C = w.x * w.x + w.y * w.y - by.v * by.v;
        const q = B * B - 4 * A * C;
        if (A > 0 && q >= 0) t = [(-B - Math.sqrt(q)) / (2 * A), (-B + Math.sqrt(q)) / (2 * A)].find((v) => v >= 0 && v <= 1);
        if (t === undefined) t = null;
      } else {
        const A = d.x * d.x + d.y * d.y;
        const tt = A > 0 ? -(w.x * d.x + w.y * d.y) / A : -1;
        if (tt >= 0 && tt <= 1) t = tt;
      }
      if (t == null) return false;
      const at = { x: sg.a.x + t * d.x, y: sg.a.y + t * d.y };
      hit = { at, dist: sg.run + t * sg.len, rad: bearing(ref, at), dis: distance(ref, at) };
      return true;
    });
  }
  return { id: r.id, ref, by, hit, crs: bearing(ctx.ac, ref), dist: distance(ctx.ac, ref) };
}
const eteText = (nm, gs) => {
  if (!(gs > 30) || nm == null) return '-:--';
  const min = (nm / gs) * 60;
  return `${Math.floor(min / 60)}:${String(Math.floor(min % 60)).padStart(2, '0')}`;
};
PAGES.FIX = {
  view: (st, ctx) => {
    const pg = st.page.n;
    const x = fmsFix(st, ctx, pg);
    const h = x && x.hit;
    const ll = h ? latLonIn(ctx.f, h.at) : null;
    const none = x && x.by && x.by.kind !== 'dis' && !h;
    const dis = x && x.by && x.by.kind === 'dis' ? x.by.v : null;
    return { title: cy('FIX INFO'), rows: [
      { L: ' REF', l: fixSlot(st, pg).ref || '-----' },
      { L: ' RAD CROSS', R: 'LAT CROSS ', l: h ? `${pad3(h.rad)}${DEG}` : `---${DEG}`, r: ll ? latText(ll.lat) : `---${DEG}--.--` },
      { L: ' DIS CROSS', R: 'LON CROSS ', l: h ? h.dis.toFixed(1) : dis != null ? dis.toFixed(1) : '---.-', r: ll ? lonText(ll.lon) : `----${DEG}--.--` },
      { L: none ? [[' NO CROSSING', 'y']] : '', R: h ? 'DIST   ETE ' : '', l: '<ABEAM REF', r: h ? `${h.dist.toFixed(1)}  ${eteText(h.dist, ctx.gs)}` : '' },
      { C: 'DIRECT TO' },
      { L: ' CRS  DIST', R: 'ETE  FUEL ', l: x ? `${pad3(x.crs)}${DEG} ${x.dist.toFixed(1)}` : '', r: x ? `${eteText(x.dist, ctx.gs)} -----` : '' },
    ] };
  },
  lsk: (st, side, n) => {
    if (side !== 'L') return st;
    const text = st.scratch;
    const pg = st.page.n;
    const slot = fixSlot(st, pg);
    if (n === 1) {
      if (text === 'DELETE') return used(setFix(st, pg, NO_FIX));
      if (!text) return st;
      if (choosing(st, text)) return choose(st, text, 'L1');
      const pt = known(st, text);
      return pt ? used(setFix({ ...st, chosen: null }, pg, { ref: text, by: null, pt })) : bad(st, 'NOT IN DATA BASE');
    }
    if (!slot.ref) return st;
    if (n === 2 || n === 3) {
      if (text === 'DELETE') return used(setFix(st, pg, { ...slot, by: null }));
      if (!text) return st;
      const v = Number(text);
      if (n === 2) return /^\d{1,3}(\.\d)?$/.test(text) && v <= 360 ? used(setFix(st, pg, { ...slot, by: { kind: 'rad', v } })) : bad(st);
      return /^\d{1,3}(\.\d)?$/.test(text) && v > 0 ? used(setFix(st, pg, { ...slot, by: { kind: 'dis', v } })) : bad(st);
    }
    if (n === 4) return setFix(st, pg, { ...slot, by: { kind: 'abeam' } });
    return st;
  },
};

// SELECT WPT (the FMS trainer): the places of one name, each with its airport, region and
// position; the key beside one takes it and the entry goes on.
PAGES.SELECTWPT = {
  view: (st) => {
    const all = st.select ? atAirports(st, st.select.text).reverse() : []; // the origin's first
    const rows = [{}, {}, {}, {}, {}, {}];
    all.slice(0, 2).forEach((r, k) => {
      rows[1 + k * 2] = { l: `${r.id}   ${r.icao}`, r: 'K4' };
      rows[2 + k * 2] = { L: [[`  ${latText(r.lat)}   ${lonText(r.lon)}`, 'w']] };
    });
    return { title: [['       SELECT WPT', 'c']], rows };
  },
  lsk: (st, side, n, ctx) => {
    const all = st.select ? atAirports(st, st.select.text).reverse() : []; // the origin's first
    const pick = all[n / 2 - 1];
    if (!pick || !st.select) return st;
    const back = { ...st, page: st.select.from, select: null, chosen: pick, scratch: st.select.text };
    // eslint-disable-next-line no-use-before-define
    return { ...fmsKey(back, st.select.key, ctx), chosen: null };
  },
};

// PERF: the menu (Fig. 20.3-41) and the pages under it, laid out as the FMS trainer's: PERF INIT,
// VNAV SETUP's three pages (CLIMB, CRUISE, DESCENT), FUEL MGMT's three (the third is PERF TRIP)
// and the FLIGHT LOG. The target speeds and limits are the trainer's own figures. ESTIMATE: what
// the pages work out (fuel flow, range, the trip).
PAGES.PERF = {
  view: (st) => ({ title: [['       PERF MENU', 'c']], rows: [
    { l: '<PERF INIT', r: 'FUEL MGMT>' },
    { l: '<VNAV SETUP', r: 'FLT LOG>' },
    {}, {},
    { L: '  ADVISORY VNAV', l: [['ENABLE', st.vnav.enabled ? 'g' : 'w'], ['/', 'w'], ['DISABLE', st.vnav.enabled ? 'w' : 'g']] },
    { L: '  VNAV PLAN SPD', l: '          --- KT' },
  ] }),
  lsk: (st, side, n) => {
    if (n === 1) return go(st, side === 'L' ? 'PERFINIT' : 'FUELMGMT');
    if (n === 2) return go(st, side === 'L' ? 'VNAVSETUP' : 'FLTLOG');
    if (side === 'L' && n === 5) return { ...st, vnav: { ...st.vnav, enabled: !st.vnav.enabled } };
    return st;
  },
};
const PAX_LB = 170; // Fig. 20.3-33, AVG PASS WT
const zfwOf = (p) => p.bow + p.pax * PAX_LB + p.cargo;
const grossOf = (p) => (p.fuel == null ? null : zfwOf(p) + p.fuel);
PAGES.PERFINIT = {
  view: (st) => {
    const p = st.perf;
    const gw = grossOf(p);
    return { title: [['ACT ', 'c'], ['PERF INIT', 'c']], rows: [
      { L: ' BOW', R: 'CRZ ALT ', l: `(${p.bow})LB`, r: p.crzAlt == null ? BOXES : String(p.crzAlt) },
      { L: ' PASS/WT', l: `${p.pax}/${PAX_LB}LB` },
      { L: ' CARGO', R: '= ZFW ', l: `    ${p.cargo} LB`, r: `${zfwOf(p)} LB` },
      { L: ' MANUAL FUEL', R: '= GWT ', l: p.fuel == null ? `${BOXES} LB` : `${p.fuel} LB`, r: gw == null ? '----- LB' : `${gw} LB` },
      { L: DASH },
      { r: 'VNAV SETUP>' },
    ] };
  },
  lsk: (st, side, n) => {
    if (n === 6) return side === 'R' ? go(st, 'VNAVSETUP') : st;
    const v = Number(st.scratch);
    if (!st.scratch) return st;
    if (!/^\d{1,5}$/.test(st.scratch)) return bad(st);
    const set = (patch) => used({ ...st, perf: { ...st.perf, ...patch } });
    if (side === 'R' && n === 1) return v <= 31000 ? set({ crzAlt: v }) : bad(st);
    if (side !== 'L') return st;
    if (n === 1) return set({ bow: v });
    if (n === 2) return v <= 12 ? set({ pax: v }) : bad(st);
    if (n === 3) return set({ cargo: v });
    if (n === 4) return v <= 2500 ? set({ fuel: v }) : bad(st);
    return st;
  },
};
PAGES.VNAVSETUP = {
  view: (st) => {
    const crz = st.perf.crzAlt == null ? BOXES : String(st.perf.crzAlt);
    const foot = (l) => [{ L: DASH }, { l, r: 'PERF INIT>' }];
    if (st.page.n === 1) {
      return { title: [['ACT ', 'c'], ['VNAV CLIMB', 'c']], rows: [
        { L: ' TGT SPEED', R: 'TRANS ALT ', l: '290/.70', r: '18000' },
        { L: ' SPD/ALT LIMIT', l: '250/10000' },
        { l: '---/-----' }, {}, ...foot('')] };
    }
    if (st.page.n === 2) {
      return { title: [['ACT ', 'c'], ['VNAV CRUISE', 'c']], rows: [
        { L: ' TGT SPEED', R: 'CRZ ALT ', l: '300/.74', r: crz },
        {}, {}, {}, ...foot('')] };
    }
    return { title: [['ACT ', 'c'], ['VNAV DESCENT', 'c']], rows: [
      { L: ' TGT SPEED', R: 'TRANS FL ', l: '.74/290', r: 'FL180' },
      { L: ' SPD/ALT LIMIT', l: '250/10000' },
      { R: 'VPA ', l: '---/-----', r: `${st.vnav.angle.toFixed(1)}${DEG}` },
      {}, ...foot('<DESC INFO')] };
  },
  lsk: (st, side, n) => {
    if (side === 'R' && n === 6) return go(st, 'PERFINIT');
    if (side === 'R' && n === 3 && st.page.n === 3 && st.scratch) {
      const v = Number(st.scratch);
      return /^\d(\.\d)?$/.test(st.scratch) && v >= 1 && v <= 6 ? used({ ...st, vnav: { ...st.vnav, angle: v } }) : bad(st);
    }
    return st;
  },
};
const hm = (mins) => { const m = Math.round(mins); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
PAGES.FUELMGMT = {
  view: (st, ctx) => {
    const { fuel } = st.perf;
    const flow = ctx.onGround ? 0 : ctx.fuelFlow || 0;
    const res = st.perf.reserve || 0;
    const gs = ctx.onGround ? 0 : Math.round(ctx.gs || 0);
    const foot = (l) => [{ L: DASH }, { l, r: 'PERF MENU>' }];
    if (st.page.n === 2) {
      const half = flow ? String(Math.round(flow / 2)).padStart(5) : '-----';
      return { title: [['       FUEL MGMT', 'c']], rows: [
        { L: ' ENGINE  FLOW-FUEL-USED', l: [['         LB/HR      LB', 'c']] },
        { L: [[`    1    ${half}     -----`, 'w']], l: `    2    ${half}     -----` },
        { L: [[` TOTAL   ${flow ? String(Math.round(flow)).padStart(5) : '-----'}     -----`, 'w']] },
        {}, ...foot('')] };
    }
    if (st.page.n === 3) {
      const t = st.trip || {};
      const a = t.from && t.from !== 'PPOS' && named(t.from, ctx.f, st);
      const b = t.to && named(t.to, ctx.f, st);
      const d = a && b ? distance(placeIn(ctx.f, a), placeIn(ctx.f, b)) : t.from === 'PPOS' && b ? distance(ctx.ac, placeIn(ctx.f, b)) : null;
      const ete = d != null && t.gs ? (d / t.gs) * 60 : null;
      return { title: [['       PERF TRIP', 'c']], rows: [
        { L: ' FROM', l: t.from || '-----', r: 'PPOS>' },
        { L: ' TO', l: t.to || '-----' },
        { L: ' DIST', l: d == null ? '---- NM' : `${Math.round(d)} NM` },
        { L: ' GND SPD', R: 'FUEL FLOW ', l: t.gs ? `${t.gs} KTS` : '--- KTS', r: t.flow ? `${t.flow} LB/HR` : '----- LB/HR' },
        { L: ' ETE', R: 'FUEL REQ ', l: ete == null ? '' : hm(ete), r: ete != null && t.flow ? `${Math.round((ete / 60) * t.flow)} LB` : 'LB' },
        { L: DASH, l: '<CLEAR', r: 'PERF MENU>' },
      ] };
    }
    const mins = fuel != null && flow ? Math.max(0, ((fuel - res) / flow) * 60) : null;
    return { title: [['       FUEL MGMT', 'c']], rows: [
      { L: ' FUEL', R: 'TIME TO RESV ', l: fuel == null ? '----- LB' : `${fuel} LB`, r: mins == null ? '-:--' : hm(mins) },
      { L: ' FUEL FLOW', R: 'RNG TO RESV ', l: flow ? `${Math.round(flow)} LB/HR` : '----- LB/HR', r: mins == null || !gs ? '----NM' : `${Math.round((mins / 60) * gs)}NM` },
      { L: ' RESERVES', R: 'SP RNG TAS ', l: `    ${res} LB`, r: flow && ctx.tas ? `${(ctx.tas / flow).toFixed(4).slice(1)}NM/LB` : '.----NM/LB' },
      { L: ' GND SPD', R: 'SP RNG GS ', l: String(gs), r: flow && gs ? `${(gs / flow).toFixed(4).slice(1)}NM/LB` : '.----NM/LB' },
      ...foot('')] };
  },
  lsk: (st, side, n, ctx) => {
    if (side === 'R' && n === 6) return go(st, 'PERF');
    const text = st.scratch;
    if (st.page.n === 1) {
      if (side === 'L' && n === 3 && /^\d{1,4}$/.test(text)) return used({ ...st, perf: { ...st.perf, reserve: Number(text) } });
      return text ? bad(st) : st;
    }
    if (st.page.n !== 3) return st;
    const trip = (patch) => used({ ...st, trip: { ...st.trip, ...patch } });
    if (side === 'L' && n === 6) return { ...st, trip: {} };
    if (side === 'R' && n === 1) return { ...st, trip: { ...st.trip, from: 'PPOS' } };
    if (!text) return st;
    if (side === 'L' && (n === 1 || n === 2)) return named(text, ctx.f, st) ? trip({ [n === 1 ? 'from' : 'to']: text }) : bad(st, 'NOT IN DATA BASE');
    if (side === 'L' && n === 4) return /^\d{2,3}$/.test(text) ? trip({ gs: Number(text) }) : bad(st);
    if (side === 'R' && n === 4) return /^\d{2,4}$/.test(text) ? trip({ flow: Number(text) }) : bad(st);
    return st;
  },
};
PAGES.FLTLOG = {
  view: (st, ctx) => ({ title: [['       FLIGHT LOG', 'c']], rows: [
    { L: ' T/O', C: 'EN ROUTE', R: 'LDG ', c: ctx.onGround ? '' : hm(ctx.ac.t / 60) },
    { L: ' FUEL USED', R: 'AVG TAS/GS ', l: '       LB' },
    { L: ' AIR DIST', R: 'GND DIST ', l: '      NM', r: 'NM' },
    {}, { L: DASH },
    { r: 'PERF MENU>' },
  ] }),
  lsk: (st, side, n) => (side === 'R' && n === 6 ? go(st, 'PERF') : st),
};

PAGES.MSG = {
  view: (st) => {
    const lines = st.msgs.slice(0, 5).map((m) => ({ l: [[m.text, m.fresh ? 'y' : 'w']] }));
    while (lines.length < 6) lines.push({});
    return { title: cy('MESSAGES'), rows: lines };
  },
};

// TUNE (Fig. 20.3-44): the radios, as the RTU has them.
PAGES.TUNE = {
  view: (st, ctx) => {
    const r = ctx.radios || {};
    // TUNE 2/2 has the FLIGHT ID, the transponder's ADS-B identification (NATOPS §20.3.7.1.5.1
    // item 2). ESTIMATE: its line; NATOPS has no figure of the page.
    if (st.page.n === 2) return { title: cy('TUNE'), rows: [{ L: ' FLIGHT ID', l: st.flightId || '--------' }, {}, {}, {}, {}, {}] };
    return { title: cy('TUNE'), rows: [
      { L: ' COM1', l: [[st.com1.active, 'g']] },
      { L: `  ${st.com1.label}`, l: st.com1.other },
      { L: ' NAV1', R: 'NAV2 ', l: [[r.nav1 || '---.--', 'g']], r: [[r.nav2 || '---.--', 'g']] },
      { L: ' DME1', R: 'DME2 ', l: 'HOLD', r: 'HOLD' },
      { L: ' ATC', l: [[st.atc, 'w'], ['   STBY', 'c']] },
      { L: ' ADF', l: [['190.0', 'g']] },
    ] };
  },
  lsk: (st, side, n) => {
    const text = st.scratch;
    // Up to eight letters and digits, no leading spaces (NATOPS, Radio Tune Page item 8).
    if (st.page.n === 2) {
      if (n !== 1 || side !== 'L') return st;
      if (!text) return st.flightId ? { ...st, scratch: st.flightId } : st;
      return /^[A-Z0-9]{1,8}$/.test(text) ? used({ ...st, flightId: text }) : bad(st);
    }
    if (!text) return st;
    const freq = /^\d{3}(\.\d{1,2})?$/.test(text) ? Number(text).toFixed(2) : null;
    if (n === 1 && side === 'L') return freq && Number(freq) >= 118 && Number(freq) < 400 ? used({ ...st, com1: { active: freq, other: st.com1.active, label: 'RECALL' } }) : bad(st);
    if (n === 3) return freq && Number(freq) >= 108 && Number(freq) < 118 ? used({ ...st, out: [...st.out, { type: side === 'L' ? 'nav1' : 'nav2', freq }] }) : bad(st);
    if (n === 5 && side === 'L') return /^[0-7]{4}$/.test(text) ? used({ ...st, atc: text }) : bad(st);
    return st;
  },
};

// LEFT DISPLAY MENU (the trainer, MFD MENU): what the map shows.
const DISPLAY_ITEMS = [
  [['NEAREST APTS', 'nearest'], ['HI NAVAIDS', 'hi'], ['LO NAVAIDS', 'lo'], ['INTERS', 'inters'], ['TERM WPTS', 'term']],
  [['ETA', 'eta'], ['SPEED', 'speed'], ['ALTITUDE', 'altitude'], ['APTS', 'apts'], ['MISS APPR', 'missed']],
];
const DISPLAY_MORE = [['NDBS', 'ndbs'], ['RNG: ALT SEL', 'rngAlt'], ['LRN POS', 'lrn'], ['ALTN FPLN', 'altn']];
PAGES.DISPLAY = {
  view: (st) => {
    const d = st.display;
    const side = { R: 'SIDE ', r: [['L', d.side === 'L' ? 'g' : 'w'], ['/R>', d.side === 'R' ? 'g' : 'w']] };
    const title = cy(`${d.side === 'L' ? 'LEFT' : 'RIGHT'} DISPLAY MENU`);
    if (st.page.n === 2) {
      const rows = DISPLAY_MORE.map(([name, k], i) => ({ C: i === 0 ? cy('MAP DISPLAY') : undefined, l: [[name, d[k] ? 'g' : 'w']] }));
      return { title, rows: [...rows, {}, side] };
    }
    const rows = [0, 1, 2, 3, 4].map((k) => ({
      C: k === 0 ? cy('MAP DISPLAY') : undefined,
      l: [[DISPLAY_ITEMS[0][k][0], d[DISPLAY_ITEMS[0][k][1]] ? 'g' : 'w']],
      r: [[DISPLAY_ITEMS[1][k][0], d[DISPLAY_ITEMS[1][k][1]] ? 'g' : 'w']],
    }));
    rows.push({ L: ' WINDOW', ...side, l: ['OFF', 'ON', 'VNAV'].flatMap((w, i) => [[(i ? '/' : '') + w, d.window === w ? 'g' : 'w']]) });
    return { title, rows };
  },
  lsk: (st, side, n) => {
    const d = st.display;
    if (n === 6) {
      if (side === 'R') return { ...st, display: { ...d, side: d.side === 'L' ? 'R' : 'L' } };
      if (st.page.n === 2) return st;
      const order = ['OFF', 'ON', 'VNAV'];
      return { ...st, display: { ...d, window: order[(order.indexOf(d.window) + 1) % 3] } };
    }
    if (st.page.n === 2) {
      const more = side === 'L' && DISPLAY_MORE[n - 1];
      return more ? { ...st, display: { ...d, [more[1]]: !d[more[1]] } } : st;
    }
    const k = DISPLAY_ITEMS[side === 'L' ? 0 : 1][n - 1][1];
    return { ...st, display: { ...d, [k]: !d[k] } };
  },
};
// LEFT DISPLAY ADVANCE (the trainer, MFD ADV).
PAGES.DISPLAYADV = {
  view: (st) => ({
    title: cy(`${st.display.side === 'L' ? 'LEFT' : 'RIGHT'} DISPLAY ADVANCE`),
    rows: [{}, {}, { c: cy('FUNCTION NOT AVAILABLE') }, { c: cy('PRESS MFD ADV KEY') }, { C: cy('TO RETURN TO PREV PAGE') }, {}],
  }),
  lsk: (st) => st,
};

// DATA BASE (Fig. 20.3-30): an ident's place.
PAGES.DATABASE = {
  view: (st) => {
    const r = st.dbIdent && lookup(st.dbIdent);
    const nav = r && navaidOf(r.id);
    const own = r && pilotWpt(r.id);
    // A pilot waypoint, as NATOPS Fig. 20.3-30: PILOT WPT, and the place, bearing and distance
    // that made it.
    if (own) {
      return { title: cy('DATA BASE'), rows: [
        { L: ' IDENT', l: st.dbIdent, c: 'PILOT WPT' },
        { L: ' LOCATION', l: posText(r) },
        { L: own.place ? ' PLACE BRG / DIST' : '', l: own.place ? `${own.place} ${own.radial.toFixed(1).padStart(5, '0')}${DEG}/${own.dme.toFixed(1)}` : '' },
        {}, {},
        { L: DASH, l: '<INDEX' },
      ] };
    }
    return { title: cy('DATA BASE'), rows: [
      { L: ' IDENT', l: st.dbIdent || '-----', c: nav ? nav.kind : r ? (r.kind === 'apt' ? 'AIRPORT' : 'WAYPOINT') : '' },
      { L: ' LOCATION', R: nav && nav.decl != null ? 'MAG VAR ' : '', l: r ? posText(r) : '', r: nav && nav.decl != null ? `${nav.decl >= 0 ? 'E' : 'W'}${Math.abs(Math.round(nav.decl))}` : '' },
      { L: nav && nav.freq ? ' FREQ' : '', l: nav && nav.freq ? nav.freq : '' },
      {}, {},
      { L: DASH, l: '<INDEX' },
    ] };
  },
  lsk: (st, side, n) => {
    if (side === 'L' && n === 6) return go(st, 'INDEX', { n: 2 });
    if (side === 'L' && n === 1 && st.scratch) return lookup(st.scratch) ? used({ ...st, dbIdent: st.scratch }) : bad(st, 'NOT IN DATA BASE');
    return st;
  },
};
PAGES.DEFAULTS = {
  view: () => ({ title: cy('DEFAULTS'), rows: [
    { L: ' BOW', l: '7960' }, { L: ' AVG PASS WT', l: '170 LB' }, { L: ' TAXI FUEL', l: '50 LB' }, { L: ' RESERVE FUEL', l: '200 LB' }, {},
    { L: ' MAX MAP SYMB', l: '40' },
  ] }),
};
// Pages NATOPS names with no figure the trainer's recordings reach: their titles and the way back.
// ROUTE MENU and the PILOT ROUTE LIST (NATOPS Figs. 20.3-27 and 20.3-28): the routes in
// alphabetical order, four down the left then four down the right. A route's key recalls SEC FPLN
// with the route in it and its name in the title. ACT STORE and SEC STORE (§20.3.2.3.4): a name
// from the scratchpad goes on the line, and the key then stores that plan under it, for this
// flight. The list's names are the routes' own (the figure's are origin and destination).
// ESTIMATE: the DISK ROUTE LIST, which no figure shows, is drawn empty.
const storedOf = (st) => st.stored || [];
const routesOf = (st) => [...PILOT_ROUTES.filter((r) => !storedOf(st).some((x) => x.name === r.name)), ...storedOf(st)].sort((a, b) => (a.name < b.name ? -1 : 1));
const storeName = (st, which) => (st.storeAs || {})[which] || `${planOf(st, which).origin || ''}${planOf(st, which).dest || ''}`;
PAGES.ROUTEMENU = {
  view: () => ({ title: [['       ROUTE MENU', 'c']], rows: [{ l: '<PILOT ROUTE LIST' }, { l: '<DISK ROUTE LIST' }, {}, {}, {}, {}] }),
  lsk: (st, side, n) => (side !== 'L' || n > 2 ? st : go(st, n === 1 ? 'PILOTROUTES' : 'DISKROUTES')),
};
PAGES.DISKROUTES = {
  view: () => ({ title: cy('DISK ROUTE LIST'), rows: [{}, {}, {}, {}, { L: DASH, l: 'SEC FPLN', r: 'ROUTE MENU>' }, {}] }),
  lsk: (st, side, n) => (n !== 5 ? st : side === 'L' ? go(st, 'FPLN', { which: 'sec' }) : go(st, 'ROUTEMENU')),
};
PAGES.PILOTROUTES = {
  view: (st) => {
    const page = routesOf(st).slice((st.page.n - 1) * 8, st.page.n * 8);
    const rows = [0, 1, 2, 3].map((k) => ({
      ...(k === 0 ? { L: '  LOAD PLAN', R: 'LOAD PLAN  ' } : {}),
      l: page[k] ? `<${page[k].name}` : '', r: page[k + 4] ? `${page[k + 4].name}>` : '',
    }));
    return { title: cy('PILOT ROUTE LIST'), rows: [...rows,
      { L: DASH, l: '<SEC FPLN', r: 'ROUTE MENU>' },
      { L: '  ACT STORE', R: 'SEC STORE  ', l: storeName(st, 'act') && `<${storeName(st, 'act')}`, r: storeName(st, 'sec') && `${storeName(st, 'sec')}>` }] };
  },
  lsk: (st, side, n, ctx) => {
    if (n === 5) return side === 'L' ? go(st, 'FPLN', { which: 'sec' }) : go(st, 'ROUTEMENU');
    if (n === 6) {
      const which = side === 'L' ? 'act' : 'sec';
      if (st.scratch) return /^[A-Z0-9-]{1,9}$/.test(st.scratch) ? used({ ...st, storeAs: { ...st.storeAs, [which]: st.scratch } }) : bad(st);
      const plan = planOf(st, which);
      const name = storeName(st, which);
      if (!plan.origin || !name) return bad(st);
      return { ...st, storeAs: { ...st.storeAs, [which]: '' }, stored: [...storedOf(st).filter((x) => x.name !== name), { name, plan: { ...plan, name } }] };
    }
    const r = routesOf(st)[(st.page.n - 1) * 8 + (side === 'L' ? 0 : 4) + n - 1];
    if (!r) return st;
    const plan = r.plan || planFromRoute(r, ctx.f);
    return plan ? go({ ...st, sec: plan }, 'FPLN', { which: 'sec' }) : bad(st, 'NOT IN DATA BASE');
  },
};

const STUBS = { VORDME: 'VOR/DME CONTROL', FMSCTL: 'FMS CONTROL', FREQ: 'FREQUENCY', DBDISK: 'DB DISK OPS', ARRDATA: 'ARRIVAL DATA' };
Object.entries(STUBS).forEach(([id, name]) => {
  PAGES[id] = {
    view: (st) => ({ title: cy(name), rows: [id === 'ARRDATA' ? { L: ' AIRPORT', l: st.act.dest || '----' } : {}, {}, {}, {}, {}, { L: DASH, l: '<INDEX' }] }),
    lsk: (st, side, n) => (side === 'L' && n === 6 ? go(st, 'INDEX') : st),
  };
});

// ---- What the CDU draws.
const runs = (cell, color = 'w') => {
  if (cell == null || cell === '') return [];
  return typeof cell === 'string' ? [{ t: cell, c: color }] : cell.map(([t, c]) => ({ t, c }));
};
export function fmsRead(st, ctx) {
  const page = PAGES[st.page.id] || PAGES.INDEX;
  const v = page.view(st, ctx);
  const of = pagesOf(st, ctx);
  const fresh = st.msgs.find((m) => m.fresh);
  return {
    id: st.page.id,
    title: runs(v.title, 'c'),
    pageNo: PAGE_COUNT[st.page.id] ? `${st.page.n}/${of}` : '',
    rows: v.rows.map((r) => ({
      L: runs(r.L, 'c'), C: runs(r.C, 'c'), R: runs(r.R, 'c'),
      l: runs(r.l), c: runs(r.c), r: runs(r.r),
    })),
    scratch: st.err || st.scratch,
    msg: fresh ? fresh.text : st.msgs[0] && st.page.id !== 'MSG' && ['FPLN DISCONTINUITY', 'NO VPATH-PILOT CMD', 'CHECK ALT SEL', 'EXEC FPLN MOD'].includes(st.msgs[0].text) ? st.msgs[0].text : '',
    msgHint: !!(fresh && fresh.hint),
    exec: !!st.mod,
    msgKey: st.msgs.length > 0,
  };
}

// The route for a map, in the frame: the active plan's legs, its active leg, holds and missed
// approach; over them the legs a modification changes (`mod`, drawn dashed until executed: the
// FMS trainer); and the second plan.
export function fmsRoute(st, ctx) {
  const lines = [];
  const points = [];
  const same = (p, q) => Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - q.y) < 1e-6;
  const draw = (plan, mod) => {
    const P = placesOf(ctx.f, plan.legs);
    plan.legs.forEach((g, i) => {
      if (!P[i]) return;
      if (g.t !== 'dir' && g.t !== 'hold' && !(mod && points.some((p) => p.id === g.id && same(p.at, P[i])))) points.push({ id: g.id, at: P[i], to: i === 1 && !mod, kind: g.t, alt: g.alt, missed: g.seg === 'missed' && i > 1 });
      const a = prevPlace(plan.legs, P, i);
      if (a && g.t !== 'hold' && !(mod && lines.some((l) => l.pts.length === 2 && same(l.pts[0], a) && same(l.pts[1], P[i])))) lines.push({ pts: [a, P[i]], kind: i === 1 ? 'active' : g.seg === 'missed' && !st.ga ? 'missed' : 'leg', mod });
      // A procedure turn: its barb and loop beside the line out to the intercept.
      if (g.t === 'pt') {
        const path = (st.hold && st.hold.kind === 'pt' && i === 1 && !mod ? st.hold.path : turnOf(ctx.f, g, ctx.gs)).slice(1);
        lines.push({ pts: path.flatMap((e) => (e.k === 'arc' ? arcPts(e) : [e.a, e.b])), kind: i === 1 ? 'active' : 'leg', mod });
      }
      if (g.t === 'hold' && !(mod && st.act.legs.some((x) => x.t === 'hold' && x.id === g.id))) {
        const gs = Math.max(ctx.gs || 0, 120);
        const r = gs / 3600 / (3 * RAD);
        // The entry is drawn with the racetrack: what is left of it in the hold being flown,
        // else the one the course into the fix would take.
        let path;
        if (st.hold && st.hold.kind !== 'pt' && i === 1 && !mod) path = st.hold.path.slice(Math.min(st.hold.i, st.hold.lapAt));
        else {
          const into = i === 1 && !ctx.onGround ? (ctx.track == null ? ctx.ac.hdg : ctx.track) : courseInto(ctx.f, plan.legs, i - 1);
          const made = holdPath(P[i], g.hold, into == null ? 'direct' : entryKind(g.hold.inbound, g.hold.right, into), r, holdLen(g.hold, gs));
          path = [...made.entry, ...made.lap];
        }
        lines.push({ pts: path.flatMap((e) => (e.k === 'arc' ? arcPts(e) : [e.a, e.b])), kind: i === 1 && !mod ? 'active' : g.seg === 'missed' && !st.ga ? 'missed' : 'hold', mod });
      }
    });
  };
  draw(st.act, false);
  if (st.mod) draw(st.mod, true);
  // The second plan, drawn apart from the active one.
  const sec = { lines: [], points: [] };
  const Q = placesOf(ctx.f, st.sec.legs);
  st.sec.legs.forEach((g, i) => {
    if (!Q[i] || g.t === 'hold' || g.t === 'dir') return;
    sec.points.push({ id: g.id, at: Q[i] });
    const a = prevPlace(st.sec.legs, Q, i);
    if (a) sec.lines.push({ pts: [a, Q[i]] });
  });
  // The FIX INFO page's fix (NATOPS, Fix Info): the reference, the fix on the plan, and for a
  // distance its circle.
  const fixes = (st.fixes || []).map((_, i) => fmsFix(st, ctx, i + 1)).filter((x) => x && x.by && (x.hit || x.by.kind === 'dis'))
    .map((x) => ({ ref: x.ref, at: x.hit ? x.hit.at : null, radius: x.by.kind === 'dis' ? x.by.v : null }));
  // The top of descent, on the path ahead (the trainer: a magenta circle named TOD).
  let tod = null;
  const v = fmsVnav(st, ctx);
  if (v && v.tod != null && v.tod > 0 && !ctx.onGround) {
    const P = placesOf(ctx.f, st.act.legs);
    let from = ctx.ac; let left = v.tod;
    for (let i = 1; i < P.length && P[i] && !tod; i += 1) {
      const d = distance(from, P[i]);
      if (left <= d) tod = along(from, bearing(from, P[i]), left);
      left -= d; from = P[i];
    }
  }
  // LEFT DISPLAY MENU's choices: the missed approach, the altitudes, the airports and navaids.
  const d = st.display;
  const missedOn = d.missed || st.ga;
  return {
    lines: missedOn ? lines : lines.filter((l) => l.kind !== 'missed'),
    points: missedOn ? points : points.filter((p) => !p.missed),
    sec, fixes, tod, alts: !!d.altitude, apts: !!(d.nearest || d.apts), navs: !!(d.hi || d.lo),
  };
}

// ---- Loading a plan whole (the page's ready-made starts).
export function fmsLoad(st, spec) {
  let plan = withOrigin({ ...emptyPlan(), origin: spec.origin, dest: spec.dest || null, origRwy: spec.rwy || null });
  (spec.route || []).forEach((id) => { const r = lookup(id); if (r) plan = { ...plan, legs: [...plan.legs, wpLeg(r)] }; });
  if (spec.star) plan = withStar({ ...plan, star: spec.star, starTrans: spec.starTrans || null }, spec.dest);
  if (spec.appr) plan = withAppr({ ...plan, appr: spec.appr, apprTrans: spec.apprTrans || null }, spec.dest);
  // A ready-made plan has no gaps: its parts are flown one into the next.
  plan = { ...plan, legs: plan.legs.filter((g) => g.t !== 'disc') };
  return { ...st, act: plan, mod: null, posSet: true, page: { id: 'LEGS', n: 1, which: 'act' } };
}

// The FMS's reading for the PFD and the flight guidance: the NAV source's and the vertical path's.
// The path's deviation rides on the reading for the PFD's pointer: a dot is about 50 ft (the
// avionics trainer), on an approach's final the glidepath's own. `vfpm` is the path's rate, the
// magenta circle on the vertical speed scale.
export function fmsGuide(st, ctx) {
  const nav = fmsNav(st, ctx);
  const vnav = fmsVnav(st, ctx);
  if (nav.gs == null && vnav && vnav.tod != null && vnav.tod < 3) nav.vdev = Math.max(-2, Math.min(2, -vnav.dev / 50));
  if (nav.gsDeg != null) nav.vfpm = -Math.max(ctx.gs || 0, 60) * 101.27 * Math.tan(nav.gsDeg * Math.PI / 180);
  else if (vnav && vnav.tod != null && vnav.tod < 3) nav.vfpm = vnav.fpm;
  return { nav, vnav };
}
