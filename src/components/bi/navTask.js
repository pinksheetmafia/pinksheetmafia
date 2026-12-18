// The T-44C's navigation tasks round CRP: what the PFD reads off the VOR, and where a task starts.
// Pure, so navTask.test.js pins it. The tasks themselves (the clearance, when one is done, what
// follows) are the Primary trainer's (inav/inavModel.js), flown here on the T-44C's own model.
// Sources: Multi-Engine FTI (P-561) §406 and §407; NAVAIR 01-T44AAC-1 §20.3.

import { VOR, bearing, cdi, dmeOf, radialOf } from '../inav/inavModel';
import { BASE_ALT, levelNose, levelTorque } from './biModel';
import { PLATES } from './plates';

export const NAV_TASKS = [
  { id: 'nav-intercepts', kind: 'intercepts', label: 'Radial intercepts' },
  { id: 'nav-point', kind: 'point', label: 'Point to point' },
  { id: 'nav-arcing', kind: 'arcing', label: 'Arcing' },
  { id: 'nav-holding', kind: 'holding', label: 'Holding' },
  { id: 'nav-mixed', kind: null, label: 'Mixed' },
];
export const isNav = (id) => NAV_TASKS.some((n) => n.id === id);

// The approaches: each plate (bi/plates.js) flown as each of its kinds (ILS, LOC, VOR, TACAN…), ids
// `apch:<plate>:<kind>`, named as the plate names them; `title`, with the airport, once picked.
export const APPROACHES = PLATES.flatMap((p) => Object.keys(p.kinds).map((kind) => ({
  id: `apch:${p.id}:${kind}`, plate: p.id, kind, icao: p.icao, label: p.kinds[kind].short, title: `${p.icao} ${p.kinds[kind].short}`,
})));
// The menu's folders under Approaches: an airport each.
export const APPROACH_FOLDERS = [...new Set(APPROACHES.map((a) => a.icao))].sort().map((icao) => {
  const items = APPROACHES.filter((a) => a.icao === icao);
  return { label: icao, items };
});
export const approachOf = (id) => APPROACHES.find((a) => a.id === id);
export const isApproach = (id) => !!approachOf(id);
const ALL_KINDS = NAV_TASKS.filter((n) => n.kind).map((n) => n.kind);
export const kindsOf = (id) => {
  const n = NAV_TASKS.find((x) => x.id === id);
  return n && n.kind ? [n.kind] : ALL_KINDS;
};

// Normal holding airspeed, and the speed the tasks are flown at (FTI §407).
export const NAV_IAS = 150;
export const NAV_ALT = BASE_ALT;

// Where a task starts: level at 150 KIAS on its heading, trimmed (at `alt`, an approach's IAF).
export function navStart(task, alt = NAV_ALT) {
  const s = { ias: NAV_IAS, alt, bank: 0, config: 0, flaps: 0, gear: 0 };
  const nose = levelNose(s, false);
  return {
    ...s,
    x: task.start.x,
    y: task.start.y,
    hdg: task.start.hdg,
    t: 0, vs: 0, vsi: 0, accel: 0,
    torque: Math.round(levelTorque(s, false) / 50) * 50,
    nose: Math.round(nose * 2) / 2,
  };
}

// The DME reads the slant range: the miles across and the aircraft's height above the station.
const FT_PER_NM = 6076;
export const slantDme = (s) => Math.hypot(dmeOf(s), (s.alt || 0) / FT_PER_NM);

// The PFD's VOR 1 with CRP tuned, the course set: the active course display's lines, the CDI's
// dots (two a side, 5 degrees a dot, as the Primary trainer reads the FTI's localizer note) and
// the TO/FROM.
export function vorNav(s, crs, source = 'VOR1') {
  const { dots, to } = cdi(crs, radialOf(s));
  return { source, freq: VOR.freq.padEnd(6, '0'), crs, ident: VOR.ident, dist: slantDme(s), dots, to };
}

// A bearing pointer on CRP. A pointer on the active NAV source's own station shows no distance
// or station on its legend (NATOPS §20.3, Fig. 20.3-12 item 5).
export function vorBearing(s, ownSource) {
  const b = bearing(s, { x: 0, y: 0 });
  return ownSource
    ? { letter: 'V', bearing: b }
    : { letter: 'V', bearing: b, dist: slantDme(s), ident: VOR.ident };
}
