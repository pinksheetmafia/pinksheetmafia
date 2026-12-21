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
