import { bearing, heading360 } from '../inav/inavModel';
import { tasOf } from './biModel';
import { fmsInit, fmsKey, fmsLoad, placesOf } from './fms';
import { airport, runway } from './fmsDb';
import { navStart } from './navTask';
import { along, frameOf, placeIn } from './navdb';

// The FMS tab's starts (/t44c/bi/fms): parked at Navy Corpus with the FMS as it is found before
// the first flight of the day, or airborne with a flight plan already in. `plan` is fms.js
// fmsLoad's; `rnav` names the RNAV (GPS) approach the start needs, offered only once its plate has
// been read (plates.js).
export const FMS_STARTS = [
  { id: 'fms:deck', label: 'On deck at Navy Corpus', deck: true },
  {
    id: 'fms:ksat', label: 'Airborne: Navy Corpus to San Antonio',
    plan: { origin: 'KNGP', rwy: '13R', dest: 'KSAT', star: 'LEMIG2', starTrans: 'CRP' },
  },
  {
    id: 'fms:rnav13', label: 'Airborne: RNAV (GPS) Y RWY 13 at Corpus Christi', rnav: 'KCRP R13-Y',
    plan: { origin: 'KNGP', dest: 'KCRP', appr: 'KCRP R13-Y', apprTrans: 'SKIDS' }, direct: 'SKIDS', short: 6, alt: 3000,
  },
];
export const isFms = (id) => typeof id === 'string' && id.startsWith('fms:');
export const fmsStartOf = (id) => FMS_STARTS.find((x) => x.id === id);

// The frame every start is flown in: Navy Corpus's.
export const FMS_HOME = 'KNGP';
const HOME = FMS_HOME;
const HOME_RWY = '13R';
export const FMS_FRAME = frameOf(HOME);
const F = FMS_FRAME;

// A runway's threshold, magnetic course and length in the frame; Navy Corpus's 13R by default.
export function runwayOf(plan) {
  const icao = plan && airport(plan.origin) ? plan.origin : HOME;
  const r = (plan && plan.origRwy && runway(icao, plan.origRwy)) || runway(HOME, HOME_RWY);
  return { at: placeIn(F, r), crs: r.crs + ((airport(icao) || {}).magvar || F.magvar) - F.magvar, length: r.length / 6076, elev: r.elev || 0 };
}
export const parked = () => {
  const r = runwayOf(null);
  return { ...navStart({ start: { x: r.at.x, y: r.at.y, hdg: r.crs } }, r.elev), torque: 0, nose: 0 };
};
// Where a start begins and the FMS it begins with.
export function beginOf(start) {
  if (start.deck) return { s0: parked(), fms: fmsInit({ cold: true }), deck: true, alt: 3000 };
  let fms = fmsLoad(fmsInit(), start.plan);
  const P = placesOf(F, fms.act.legs);
  let s0;
  if (start.direct) {
    // Short of the waypoint on the course into the one after it, cleared direct.
    const i = fms.act.legs.findIndex((g) => g.id === start.direct);
    const crs = bearing(P[i], P[i + 1]);
    const at = along(along(P[i], crs + 180, start.short), crs + 90, 1.5);
    s0 = navStart({ start: { x: at.x, y: at.y, hdg: heading360(crs - 20) } }, start.alt);
    const ctx = { f: F, ac: s0, gs: tasOf(s0.ias, s0.alt), track: s0.hdg, onGround: false, pre: start.alt };
    fms = [...start.direct, 'L1', 'EXEC'].reduce((st, k) => fmsKey(st, k, ctx), fms);
  } else {
    const r = runwayOf(fms.act);
    const at = along(r.at, r.crs, r.length + 2);
    s0 = navStart({ start: { x: at.x, y: at.y, hdg: heading360(r.crs) } }, 1500);
  }
  return { s0, fms, deck: false, alt: start.alt || 3000 };
}
