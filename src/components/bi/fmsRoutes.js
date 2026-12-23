// The routes kept in the FMS's pilot route list (NATOPS §20.3.2, Pilot Route List Page): the
// course rules departures to the working areas, and the IFR coded flight plans.
//
// The working areas, named as the FMS trainer's list names them (NORTH, CENT, SOUTH, CHEETA,
// NFOX, SFOX): from Navy Corpus round the points that bound the area (pilotWpts.js), North by
// the CRP 100/26 first. The first point of the area is given again at the end, so every side
// of it is drawn. ESTIMATE: South's order. The trainer's list holds other routes too (BIGMAC,
// DELTA, GOHOME and more); what they are made of is not known, so they are not listed.
//
// The coded flight plans are the In Flight Guide's (Coded Flight Plans 1/3 to 3/3), in
// codedPlans.json as printed: a route is fixes and airways, `LEMIG.LEMIG1` a fix and its arrival,
// `NGP110040` a radial and distance, `CRP248 LRD067` where two radials cross, `NQI/203/041` a
// radial and distance, `/D1+00` a delay. A delay, `[IFR]` and the K4 MOA are not waypoints, so the
// FMS's route leaves them out. FOX-1 and FOX-2 begin or end in the Foxtrot area, not at an
// airport, and are not routes the list can hold.
import CODED from './codedPlans.json';

const AREAS = [
  { name: 'NORTH', origin: 'KNGP', dest: 'KNGP', route: 'CRP05 CRP10 CRP07 CRP06 CRP08 CRP10' },
  { name: 'CENT', origin: 'KNGP', dest: 'KNGP', route: 'CRP01 CRP02 CRP03 CRP04 CRP01' },
  { name: 'SOUTH', origin: 'KNGP', dest: 'KNGP', route: 'CRP01 CRP11 CRP12 CRP02 CRP01' },
  { name: 'CHEETA', origin: 'KNGP', dest: 'KNGP', route: 'CHET1 CHET2 CHET3 CHET4 CHET1' },
  { name: 'NFOX', origin: 'KNGP', dest: 'KNGP', route: 'NFOX1 NFOX2 NFOX3 NFOX4 NFOX1' },
  { name: 'SFOX', origin: 'KNGP', dest: 'KNGP', route: 'SFOX1 SFOX2 SFOX3 SFOX4 SFOX1' },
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
