// The routes kept in the FMS's pilot route list (NATOPS §20.3.2, Pilot Route List Page): the
// course rules departures to the working areas, and the IFR coded flight plans.
//
// The working areas: from Navy Corpus to the first point of the area's boundary the course rules
// lead to (North Seagull by the CRP 100/26 toward the CRP 100/33; Central and South by the CRP
// 130R, 33.8 DME; Cheetah and Foxtrot down and up the beach line), then round the points that
// bound it. The points are the data base's pilot waypoints (pilotWpts.js). Cheetah goes round
// both its halves. The first point is given again at the end, so every side of the area is drawn.
//
// The coded flight plans are the In Flight Guide's (Coded Flight Plans 1/3 to 3/3), in
// codedPlans.json as printed: a route is fixes and airways, `LEMIG.LEMIG1` a fix and its arrival,
// `NGP110040` a radial and distance, `CRP248 LRD067` where two radials cross, `NQI/203/041` a
// radial and distance, `/D1+00` a delay. A delay, `[IFR]` and the K4 MOA are not waypoints, so the
// FMS's route leaves them out. FOX-1 and FOX-2 begin or end in the Foxtrot area, not at an
// airport, and are not routes the list can hold.
import CODED from './codedPlans.json';

const AREAS = [
  { name: 'NORTH', origin: 'KNGP', dest: 'KNGP', route: 'CRP01 CRP02 CRP03 CRP04 CRP01' },
  { name: 'CENT', origin: 'KNGP', dest: 'KNGP', route: 'CRP05 CRP01 CRP04 CRP06 CRP05' },
  { name: 'SOUTH', origin: 'KNGP', dest: 'KNGP', route: 'CRP05 CRP06 CRP07 CRP08 CRP05' },
  { name: 'CHEETAH', origin: 'KNGP', dest: 'KNGP', route: 'CHE01 CHE02 CHE04 CHE06 CHE05 CHE03 CHE01' },
  { name: 'FOXTROT', origin: 'KNGP', dest: 'KNGP', route: 'FOX01 FOX02 FOX03 FOX04 FOX01' },
];

export const PILOT_ROUTES = [
  ...AREAS,
  ...CODED.map((p) => ({ name: p.code, origin: `K${p.from}`, dest: `K${p.to}`, route: p.route, alt: p.alt })),
];

// What a printed route is made of, in order: { skip }, { airway }, { fix, star }, { place, brg,
// dist }, { radials: [[navaid, radial], [navaid, radial]] } or { fix }.
export function routeTokens(route) {
  const words = route.split(/\s+/).map((w) => w.replace(/\/D\d\+\d\d$/, '')).filter((w) => w && w !== '/' && w !== 'DIRECT' && !/^\[.*\]$/.test(w) && !/^D\d\+\d\d$/.test(w));
  const out = [];
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    const radial = w.match(/^([A-Z]{3})(\d{3})$/);
    const next = radial && words[i + 1] && words[i + 1].match(/^([A-Z]{3})(\d{3})$/);
    const pbd = w.match(/^([A-Z]{3,5})(\d{3})(\d{3})$/) || w.match(/^([A-Z]{3})\/(\d{3})\/(\d{3})$/);
    if (/^[VJTQ]\d+$/.test(w)) out.push({ airway: w });
    else if (/^[A-Z]+\.[A-Z]+\d*$/.test(w)) out.push({ fix: w.split('.')[0], star: w.split('.')[1] });
    else if (pbd) out.push({ place: pbd[1], brg: Number(pbd[2]), dist: Number(pbd[3]) });
    else if (radial && next) { out.push({ radials: [[radial[1], Number(radial[2])], [next[1], Number(next[2])]] }); i += 1; } else out.push({ fix: w });
  }
  return out;
}
