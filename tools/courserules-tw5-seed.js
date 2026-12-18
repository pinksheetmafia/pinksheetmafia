#!/usr/bin/env node
//
// The TW-5 course rules words, once: the document lambda/discussApi/courseRules.mjs stores as
// `tw5`, keyed by the feature ids tools/courserules-tw5-map.js gives the map's placemarks.
//
// Every sentence is the FWOP's (COMTRAWINGFIVEINST 3710.2Z, Change 6), verbatim or trimmed;
// `page` is the FWOP page. [[words]] mark a quiz blank (the quiz is made from the marks).
// Fractions and figures were read off the rendered pages, since the PDF's text layer drops ¼ and ½.
//
// It seeds once. The server refuses a second import, and after the first every change is a
// revision made on the site.
//
//   node tools/courserules-tw5-seed.js                     writes _courserules-seed/tw5.json
//   DISCUSS_ADMIN_TOKEN=... node tools/courserules-tw5-seed.js --publish --api=<url> [--author=Name]

const fs = require('fs');
const path = require('path');
const { build } = require('./courserules-tw5-map.js');

const ROOT = path.resolve(__dirname, '..');
const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const flag = (name) => process.argv.includes(`--${name}`);

const h = (text) => ({ text, heading: true });
const p = (text) => ({ text });
const call = (text, radio, when) => ({ ...(when ? { when } : {}), who: 'AIRCRAFT', ...(radio ? { radio } : {}), text });
const atc = (who, text) => ({ who, text });

const APP = '291.625 UHF / BN 6';
const TOWER = '306.925 UHF / BN 4';

// ---------------------------------------------------------------------------------------
// Departures (§6.8.1, pp. 6-7 to 6-9)

function departure(area, rw) {
  const climb = ['05', '14'].includes(rw)
    ? 'Over upwind numbers turn in the shortest direction to the climb-out heading: RWY 05/14 - [[010]].'
    : 'Over upwind numbers turn in the shortest direction to the climb-out heading: RWY 23/32 - [[340]].';
  const rule = [h('VFR departure'), p(climb)];
  if (rw === '14' || rw === '23') {
    rule.push(p('Do not penetrate South Whiting airspace without approval from tower when departing RWY 14 or RWY 23. [[Langley Road]] is the airspace dividing line.'));
  }
  rule.push(
    p('Level off at [[700\'-800\']] MSL and accelerate on departure heading.'),
    p('When clear of the traffic pattern at approximately [[1.5]] DME, visually clear for traffic then transition to a climb, switch to [[291.625]] UHF / BN [[6]], and contact Pensacola Departure. Advise Pensacola Departure if deviations are necessary to avoid traffic or clouds. Climb airspeed is [[180]] KIAS.'),
  );
  if (rw === '23' || rw === '32') {
    rule.push(p('All departures, VFR and IFR, from RWY 23 and 32 must be [[2,700\']] MSL or higher by NSE [[6.5]] DME.'));
  }
  const areas = {
    area1: [
      h('Area 1/VFR West Departure'),
      p('Climb VFR to [[4,500\']] MSL on the active runway departure heading.'),
      p('If instructed by ATC to "climb to requested altitude", climb to [[6,500\']] MSL.'),
      p('When instructed by ATC to "proceed on course" or leaving [[4,200\']] MSL, whichever occurs first, turn to a heading of [[270]]°.'),
      p('Expect to switch to Pensacola Departure West [[351.825]] UHF / [[118.6]] VHF / BN [[11]]. Pilots should use VHF BN 11 and use UHF to monitor Wahoo Common BN [[8]].'),
      p('Maintain radar advisories until abeam the north/south railroad tracks in the vicinity of Bay Springs (Point [[CDUBB]] - NSE [[24]] DME).'),
      p('**WARNING:** Multiple antennas are located along I-10 up to [[2,049\']] MSL.'),
    ],
    fox: [
      h('Fox Area/VFR Northwest Departure'),
      p('Climb VFR to [[4,500\']] MSL on the active runway departure heading.'),
      p('When instructed by ATC to "proceed on course" or leaving [[4,200\']] MSL, whichever occurs first, turn to a [[270°-320°]] heading.'),
      p('Maintain radar advisories until crossing the southern boundary of the Pelican (North of the lateral confines of V198/V241), but no later than [[HWY 29]] (NSE [[17]] DME).'),
    ],
    north: [
      h('Area 2/VFR North Departure'),
      p('Climb VFR to [[4,500\']] MSL on the active runway departure heading.'),
      p('If instructed by ATC to "climb to requested altitude," climb to [[5,500\']] MSL.'),
      p('When instructed by ATC to "proceed on course" or leaving [[4,200\']] MSL, whichever occurs first, turn to heading [[360]]°.'),
      p('Maintain radar advisories until crossing [[Highway 4]] (NSE [[12]] DME).'),
    ],
    area3: [
      h('Area 3/South Departure'),
      p('Climb VFR to [[4,500\']] MSL on the active runway departure heading.'),
      p('Pensacola Departure will vector the aircraft as required. Pilots will request a working altitude and Area 3 section line from ATC.'),
      p('Expect a switch to Pensacola Departure Southeast [[269.375]] UHF / [[119.0]] VHF / BN [[7]]. Pilots should use VHF BN 7 and monitor Area 3 Common on UHF BN [[19]]. Both frequencies must be simultaneously monitored to operate in Area 3.'),
      p('Maintain radar advisories while operating in Area 3 if conducting aerobatics or OCF. If intending to cancel flight following, do not do so until crossing [[I-10]].'),
    ],
  };
  rule.push(...areas[area]);
  rule.push(p('At the VFR termination point or when directed by ATC, cancel radar advisories, squawk [[1200]], switch to the area common frequency, and proceed to the working area.'));
  const clear = { area1: 'West', fox: 'Northwest', north: 'North', area3: 'South' }[area];
  return {
    page: '6-7',
    rule,
    comms: [
      call('Pensacola Departure, (call sign), passing (altitude).', APP),
      call(`Pensacola Departure, (call sign), clear to the ${clear}.`, null, 'At the VFR termination point:'),
    ],
  };
}

// ---------------------------------------------------------------------------------------
// Recoveries (§6.11, pp. 6-12 to 6-18)

const JOIN = [
  h('Requirements to join course rules'),
  p('Altitude: at appropriate altitude for course rules segment being flown. Aircraft shall not join course rules from above or below due to inability to sufficiently clear traffic.'),
  p('Airspeed: [[240]] KIAS.'),
  p('ATIS: all aircraft shall have current North Whiting, utilizing [[140.0]] VHF / BN [[1]].'),
  p('Angle: all aircraft shall intercept course rules at an angle of [[45]] degrees or less to facilitate clearing for traffic already established on course rules.'),
];

const inSight = (point) => call(`Pensacola Approach, (call sign), ${point} in sight.`, APP);
const joined = (over) => [
  atc('APPROACH', `(call sign), radar contact over ${over}, join the course rules for (RWY in use).`),
  call('Roger, (RWY in use), (call sign)', APP),
];

const AREA1 = [
  ...JOIN,
  h('Arrival to Chicken Ranch'),
  p('Intercept the Chicken Ranch on a [[105°]] heading at [[3,500\']] MSL. Maintain at least a [[3]] NM lateral separation from NOLF Summerdale. Monitor [[303.15]] UHF / BN [[8]] until on the 105° heading to Chicken Ranch then switch to 291.625 UHF / BN 6 and contact Pensacola Approach.'),
  p('The Chicken Ranch is the initial point of Area 1 course rules and is identified as a large white structure located approximately 065°/6.5 NM from NOLF Summerdale.'),
  p('**WARNING:** Multiple antennas ("antenna farm") are located in the vicinity along I-10 ranging up to 2,047\' MSL. Maximum Elevation Figure (MEF) at Chicken Ranch is [[2,200\']] MSL.'),
  h('Chicken Ranch to Chumuckla'),
  p('Over the Chicken Ranch, turn to a heading of [[060°]] towards HWY 29, remain northwest of the Cantonment Paper Mill.'),
  p('Approaching Hwy 29 ("retention ponds"), turn north to fly directly over HWY 29 north towards [[Molino]] ("triangle of trees").'),
  p('Approaching Molino, turn towards Chumuckla (follow "red clay road") on a heading of approximately [[065°]]. Once on heading, descend to [[1,700\']] MSL.'),
  p('**WARNING:** An antenna reaching 1,549\' MSL is located approximately 3 NM west of Molino.'),
];
const AREA1_CALLS = [call('Pensacola Approach, (call sign), approaching Chicken Ranch, with (ATIS).', APP), ...joined('the Chicken Ranch')];

const JAY = [
  ...JOIN,
  p('**NOTE:** Aircrew inbound from the North shall monitor [[254.9]] UHF / BN [[12]] while establishing course rules entry into the "T" intersection at Century/Flomaton or at Five Lakes.'),
  h('North recovery to Point Jay'),
  p('Intercept HWY [[113]] north of the "T" intersection with HWY 31 at [[4,500\']] MSL. Over the intersection, turn to a heading of approximately [[130°]] to Point Jay (intersection of HWY [[89]] and HWY [[4]]). Once on heading to Jay, start a descent to [[2,200\']] MSL and contact Pensacola Approach North 291.625 UHF / BN 6.'),
];
const JAY_CALLS = [call('Pensacola Approach, (call sign), approaching Jay, with (ATIS)', APP), ...joined('Jay')];

const CRB = [
  ...JOIN,
  p('**NOTE:** Aircrew inbound from the North shall monitor [[254.9]] UHF / BN [[12]] while establishing course rules entry into the "T" intersection at Century/Flomaton or at Five Lakes.'),
  h('North recovery to Conecuh River Bridge'),
  p('Intercept course rules no later than [[5 Lakes Field]] (the Southeastern most field in the 5 Lakes region) on a heading of [[180]] at [[4,500\']] MSL. The intercept will be made with an angle not to exceed 45 degrees. Once over the East/West "southern" power-line slash, start a descent to [[2700\']] MSL and contact Pensacola Approach North 291.625 UHF / BN 6.'),
  p('**NOTE:** Be aware of military traffic flying along VR 1082/1084/1085 east to west between Brewton and Evergreen at altitudes between 100\' AGL and 1,500\' AGL.'),
];
const CRB_CALLS = [call('Pensacola Approach, (call sign), approaching Conecuh River Bridge, with (ATIS)', APP), ...joined('the bridge')];

const AREA3 = [
  ...JOIN,
  h('Area 3 to Point Sweet'),
  p('As early as feasible, but no later than abeam the southern tip of [[Garcon Point]], contact Pensacola Approach Southeast [[269.375]] UHF / BN [[7]].'),
  p('Intercept [[½]] WTD east of the eastern shoreline of the Bagdad Peninsula at [[4,500\']] MSL heading north.'),
  p('Fly north over Blackwater Bay to Point Sweet.'),
  p('When directed, descend to [[3,500\']] MSL. Expect a frequency change to Pensacola Approach North 291.625 UHF / BN 6 near Point Sweet.'),
];
const AREA3_CALLS = [
  call('Pensacola Approach, (call sign), 2 miles southeast of Garcon Point, with (ATIS)', '269.375 UHF / BN 7'),
  atc('APPROACH', '(call sign), radar contact over Garcon Point, join the course rules for (RWY in use).'),
  call('Roger, (RWY in use), (call sign)', '269.375 UHF / BN 7'),
];

const RECOVERIES = {
  'rec-a1-waldo': { page: '6-12', rule: [...AREA1, h('Chumuckla to Point Waldo'),
    p('From Chumuckla fly east, [[¼]] WTD north of HWY [[182]]. Report Point Waldo in sight.')],
  comms: [...AREA1_CALLS, inSight('Waldo')] },
  'rec-a1-easy': { page: '6-12', rule: [...AREA1, h('Chumuckla to Point Easy'),
    p('From Chumuckla, turn to a heading of approximately [[055°]] towards Point [[Nugget]].'),
    p('**WARNING:** Rotary wing NOLF SITE X is located approximately 3 miles NE of Chumuckla. When transiting from Chumuckla to Point Nugget be aware of extensive rotary wing traffic operating 1200\' MSL and below. DO NOT descend below [[1,700\']] MSL.'),
    p('From Point Nugget, turn to a heading of approximately [[145°]] towards Point Easy and report it in sight.')],
  comms: [...AREA1_CALLS, inSight('Easy')] },
  'rec-jay-waldo': { page: '6-14', rule: [...JAY, h('Point Jay to Waldo'),
    p('Over Point Jay, turn to a heading of approximately [[160°]], proceed to Point Waldo, and report Waldo in sight.')],
  comms: [...JAY_CALLS, inSight('Waldo')] },
  'rec-jay-easy': { page: '6-14', rule: [...JAY, h('Point Jay to Point Easy'),
    p('Over Point Jay, turn to a heading of approximately [[115°]] and proceed to Point Nugget.'),
    p('From Point Nugget, turn to a heading of approximately [[145°]], proceed to Point Easy, and report Easy in sight.')],
  comms: [...JAY_CALLS, inSight('Easy')] },
  'rec-crb-waldo': { page: '6-15', rule: [...CRB, h('Conecuh River Bridge to Point Waldo'),
    p('Over the Bridge, turn to a heading of approximately [[205°]] towards Point Nugget.'),
    p('At Point Nugget, proceed to Point Waldo on a heading of approximately [[205°]], and report Waldo in sight.')],
  comms: [...CRB_CALLS, inSight('Waldo')] },
  'rec-crb-easy': { page: '6-15', rule: [...CRB, h('Conecuh River Bridge to Point Easy'),
    p('Over the Bridge, turn to a heading of approximately [[165°]] to intercept HWY 191 north of the town of [[Munson]]. Establish the aircraft [[¼]] WTD west of HWY 191 on a heading to parallel the highway Southbound.'),
    p('Where HWY 191 bends 90 degrees to the east, continue heading approximately [[180°]] until re-intercepting HWY 191 as it proceeds southwest.'),
    p('Cross HWY 191 and parallel it on a southwesterly heading at ¼ WTD to the east (approx. [[230°]]), and report Easy in sight.')],
  comms: [...CRB_CALLS, inSight('Easy')] },
  'rec-a3-waldo': { page: '6-17', rule: [...AREA3, h('Point Sweet to Point Waldo'),
    p('At Point Sweet, fly heading [[300°]] to NOLF [[Spencer]].'),
    p('At NOLF Spencer, turn to heading [[330°]] towards Pace NOLF and the intersection of HWY 191 and HWY 197. At the intersection, unless otherwise directed by Pensacola Approach, descend to [[2,700\']] MSL and turn north towards HWY 182.'),
    p('Approaching HWY 182, turn to fly [[¼]] WTD south of HWY 182 to Point Waldo, and report Waldo in sight.')],
  comms: [...AREA3_CALLS, inSight('Waldo')] },
  'rec-a3-easy': { page: '6-17', rule: [...AREA3, h('Point Sweet to Point Easy'),
    p('At Point Sweet fly heading [[020°]] to [[Peter Prince]] Airport.'),
    p('Fly heading [[065°]] to NOLF [[Harold]], maintaining [[½]] WTD north of HWY 90.'),
    p('On top of NOLF Harold, turn north to [[Deaton Bridge]]. Unless otherwise directed by Pensacola Approach, descend to [[2,700\']] MSL by Deaton Bridge.'),
    p('Proceed to [[Mile Square Field]] and turn to a heading of approximately [[270°]] to fly along the northern edge of Mile Square Field towards Point Easy, report Easy in sight.')],
  comms: [...AREA3_CALLS, inSight('Easy')] },
};

// ---------------------------------------------------------------------------------------
// Points Waldo and Easy to North Field, and the break (§6.11.2, §6.13 to §6.15, pp. 6-12, 6-19 to 6-22)

const BREAK = [
  h('Break'),
  p('KNSE break altitude and airspeed is [[1,300\']] MSL and [[200]] KIAS. Position the aircraft between the hangars and the runway (approximately [[1/4]] WTD) to keep the runway in sight.'),
  p('Unless otherwise directed, break abeam the upwind numbers. Always break in the direction away from the [[tower]].'),
  p('Do not descend from break altitude until abeam the upwind numbers on the downwind leg. Pattern altitude is [[1,000\']] MSL.'),
];
const SOUTH_FIELD = p('If required for RWYs 23 and 14, obtain permission from North Whiting Tower for South Field airspace penetration. Do not continue past Langley Road unless cleared for "South Field Penetration" or "South Approved."');
const BREAK_CALLS = [
  call('North Tower, (call sign), numbers (runway).', TOWER, 'Once abeam the approach end of the runway:'),
  atc('TWR', '(call sign) break approved.'),
  call('Roger, break.', TOWER),
];
const entry = (page, steps, south) => ({ page, rule: [h('Entry'), ...steps, ...BREAK, ...(south ? [SOUTH_FIELD] : [])], comms: BREAK_CALLS });

const FIELD = {
  waldo: { page: '6-19', rule: [
    p('Waldo: two large metal barns located west of KNSE that are located at the intersection of HWY [[89]] and HWY [[182]]. Waldo is used when landing RWY [[05]] or [[14]].'),
    p('When directed by Pensacola Approach, but no later than Point Waldo, switch to North Tower [[306.925]] UHF / BN [[4]].'),
    p('Crossing Point Waldo, maintain altitude and decelerate to [[200]] KIAS. Upon reaching 200 KIAS begin descent to [[1,300\']] MSL.'),
  ], comms: [
    call('North Tower, (call sign), Waldo with (ATIS)', TOWER, 'At Point Waldo:'),
    atc('TWR', '(call sign), report the numbers, runway (runway)'),
    call('(call sign), WILCO', TOWER),
  ] },
  easy: { page: '6-20', rule: [
    p('Easy: a water tower located east of KNSE where HWY [[191]] bends to the south. Easy is used when landing RWY [[23]] or [[32]].'),
    p('When directed by Pensacola Approach, but no later than Point Easy, switch to North Tower [[306.925]] UHF / BN [[4]].'),
    p('Crossing Point Easy, maintain altitude and decelerate to [[200]] KIAS. Upon reaching 200 KIAS begin descent to [[1,300\']] MSL.'),
  ], comms: [
    call('North Tower, (call sign), Easy with (ATIS)', TOWER, 'At Point Easy:'),
    atc('TWR', '(call sign), report the numbers, runway (runway)'),
    call('(call sign), WILCO', TOWER),
  ] },
  nugget: { page: '6-12', rule: [p('Nugget: an intersection north of KNSE formed by HWY [[4]] and HWY [[87]].')] },
  sweet: { page: '6-12', rule: [p('Sweet: the [[I-10]] bridge located south of KNSE that crosses the Blackwater Bay.')] },
  'entry-05': entry('6-20', [
    p('Passing over Point Waldo remaining west of HWY [[89]], turn to a heading of approximately [[180]] to remain west of HWY 89.'),
    p('Initiate a turn between the first and second bend along HWY 89 so as to pass just north of the third bend, in the vicinity of a north-south pond and the rectangle of trees with a prominent red roofed barn. Continue the turn until headed between RWY 5 and [[Langley Road]]. The NSE water towers will be off the nose. Approaching RWY 5 be aware of potential ELP traffic conflicts. If a conflict is expected or encountered, report immediately to tower.'),
    p('Maintain this heading until able to turn and line up between the hangars and RWY 5. Remain north of Langley Road at all times.'),
  ]),
  'entry-14': entry('6-20', [p('Passing over Point Waldo, turn to line up between the [[hangars]] and RWY 14.')], true),
  'entry-23': entry('6-20', [p('Passing over Point Easy, turn to line up between the [[hangars]] and RWY 23.')], true),
  'entry-32': entry('6-20', [
    p('Passing over Point Easy, flying south along the east side of HWY 191, at the first red-dirt road "Y" intersection with HWY 191 south of Point Easy, commence a turn to remain north of [[Langley Road]]. Continue the turn until headed towards NSE water towers remaining between RWY 32 and Langley Road. Approaching RWY 32 be aware of potential ELP traffic conflicts. If a conflict is expected or encountered, report immediately to tower.'),
    p('Maintain this heading until able to turn and line up between the hangars and RWY 32. Remain north of Langley Road at all times.'),
  ]),
};

// ---------------------------------------------------------------------------------------
// The NOLFs (§8.3, §8.6, §8.9, §8.10, pp. 8-3 to 8-21)

const NOLF_ENTRY = [
  h('NOLF entry'),
  p('Two-way radio communication with the RDO/crash crew is required for entry into manned NOLF traffic patterns.'),
  p('Aircraft shall enter via a [[four]]-mile initial point. Intercept the extended runway centerline prior to the four-mile initial point at no greater than a [[45]] degree angle of intercept, at break altitude and airspeed. Aircraft will offset [[1/4]] WTD from the extended runway centerline, opposite the side of the pattern.'),
  p('**CAUTION:** Avoid all NOLFs by [[5,000\']] and [[3]] NM unless entering the pattern.'),
];
const NOLF_CALLS = [
  call('(NOLF), Status.', null, 'Well clear of the NOLF, on its frequency:'),
  atc('RDO', '(NOLF) landing runway (runway), (#) in the pattern, (#) solos.'),
  call('(NOLF) landing (runway).'),
  call('(NOLF) RDO, (call sign), initial runway (runway), (event).', null, 'Once established at the 4 NM initial:'),
  atc('RDO', '(call sign), roger. You are (#) for that, and (#) in the pattern. Call your break.'),
  call('(call sign), # for #, WILCO.'),
  call('(NOLF) RDO, (call sign), crosswind break.', null, 'Abeam or beyond the upwind numbers, abeam interval:'),
  call('(side number), 180, gear down.', null, 'At the 180:'),
];
const DEPART_CALLS = [
  call('(NOLF) RDO, (call sign), departing.'),
  atc('RDO', 'Roger, (call sign), departing.'),
];

const BARIN_ENTRY = p('Aircraft shall be [[2,000\']] MSL or less at the entry point, and [[1,200\']] MSL at initial.');
const VIA_SUMMERDALE = p('RWY 15, 27, & 33: enter at the bend in HWY [[59]] at the town of Summerdale.');
const barinIn = (steps) => ({ page: '8-13', rule: [h('Barin entry'), BARIN_ENTRY, ...steps, ...NOLF_ENTRY], comms: NOLF_CALLS });

const AREA1_EXIT = [
  p('Once west of HWY 59, turn right to an approximate heading of [[360]] to the town of [[Silverhill]], and descend to [[3,500\']] MSL once northbound.'),
  p('At Silverhill, turn right to a heading of [[090]] and fly approximately [[1/4]] WTD north of HWY [[90]] until intercepting a course of [[105]] to Chicken Ranch.'),
];
const CLIMB = p('Fly rwy heading, clear the traffic pattern, and begin [[140]] KIAS climb to [[4,500\']] MSL, thence:');
const barinOut = (step) => ({ page: '8-13', rule: [h('Barin departure'), CLIMB, step, ...AREA1_EXIT], comms: DEPART_CALLS });
const BARIN_WEST = p('RWY 27 & 33: continue west / northwest. Remain clear of [[Foley]] (5R4) airspace.');
const BARIN_RIGHT = p('RWY 9 & 15: turn right to a westerly heading. Remain north of [[Keller Road]] below [[2,000\']] MSL.');
const knfdOut = (step) => ({ page: '8-16', rule: [h('Summerdale departure'), CLIMB, step, ...AREA1_EXIT,
  p('**WARNING:** Aircraft departing the NOLF, be alert for course rules traffic transiting both north and east of the field towards Chicken Ranch at or below 3500\' MSL.')], comms: DEPART_CALLS });
const KNFD_RIGHT = p('RWY 5, 11, & 23: turn right to approximately [[300]].');
const KNFD_STRAIGHT = p('RWY 29: continue runway heading.');

const BREWTON_WARN = p('**WARNING:** Aircraft maneuvering for 4 NM initial to RWYs 24 or 30, or departing RWY 06 or 12, use caution to avoid course rules traffic transiting between Conecuh River Bridge and Point Nugget between [[2,200-3,500\']] MSL approximately 5 NM to the east of Brewton field.');
const brewtonIn = (rw) => ({ page: '8-18', rule: [...NOLF_ENTRY, ...(rw === '24' || rw === '30' ? [BREWTON_WARN] : [])], comms: NOLF_CALLS });
const EVERGREEN_RWY = p('To eliminate runway confusion, Evergreen RDO will state direction for runways 01 and 10, e.g. "Evergreen landing 01 to the north."');
const evergreenIn = (rw) => ({ page: '8-20', rule: [...NOLF_ENTRY, EVERGREEN_RWY,
  ...(rw === '10' ? [p('**WARNING:** Aircraft setting up for an initial entry to RWY 10 will be flying close to, if not in, Area [[Fox]] and should be particularly vigilant for formation traffic.')] : [])],
comms: NOLF_CALLS });

const NOLFS = {
  'barin-in-09': barinIn([p('RWY 9: entry point is east/west river off [[Weeks]]. Fly course [[094]] and report initial.')]),
  'barin-in-15': barinIn([VIA_SUMMERDALE, p('RWY 15: fly course [[155]]. Report initial.')]),
  'barin-in-27': barinIn([VIA_SUMMERDALE, p('RWY 27: fly heading [[120]] to the intersection of HWY 87 and 98 near [[Elberta]]. Over Elberta turn west to course [[270]] and report initial.')]),
  'barin-in-33': barinIn([VIA_SUMMERDALE, p('RWY 33: fly heading [[120]] to Elberta. Over Elberta fly south to NOLF [[Wolf]], then turn right to course [[330]] and report initial. Do not overfly the west of the bay.')]),
  'barin-out-09': barinOut(BARIN_RIGHT),
  'barin-out-15': barinOut(BARIN_RIGHT),
  'barin-out-27': barinOut(BARIN_WEST),
  'barin-out-33': barinOut(BARIN_WEST),
  keller: { page: '8-14', rule: [p('All NOLF Barin traffic will remain north of Keller Road if below [[2,000\']].')] },
  'knfd-out-05': knfdOut(KNFD_RIGHT),
  'knfd-out-11': knfdOut(KNFD_RIGHT),
  'knfd-out-23': knfdOut(KNFD_RIGHT),
  'knfd-out-29': knfdOut(KNFD_STRAIGHT),
  ...Object.fromEntries(['06', '12', '24', '30'].map((rw) => [`k12j-in-${rw}`, brewtonIn(rw)])),
  ...Object.fromEntries(['01', '10', '19', '28'].map((rw) => [`kgzh-in-${rw}`, evergreenIn(rw)])),
};

// ---------------------------------------------------------------------------------------
// Working areas (Ch. 7). Each block of an area carries the area's words; a section line or a
// Fox block adds its own.

const PELICAN_COMMON = '254.9 UHF / BN 12';
const JAX = '134.15 VHF / 338.3 UHF / BN 16';
const PELICAN = {
  page: '7-9',
  rule: [
    h('Pelican working area'),
    p('The Pelican consists of [[12]] adjoining blocks. The working blocks are directly below the NMOA and extend from [[6,000\']] MSL to [[11,000\']] MSL within the same lateral confines as the NMOA. Blocks [[1B]] and [[4C]] are not used for training and are primarily used for ingress and egress of the airspace.'),
    p('All aircraft in the working area will monitor Pelican and Fox Common ([[254.9]] UHF / BN [[12]]).'),
    p('**WARNING:** All dynamic maneuvers shall be planned for completion between [[6,500\']] MSL and [[10,500\']] MSL while operating in the Pelican airspace due to operations within the surrounding airspace.'),
    p('**WARNING:** Although the Pelican working area is within the confines of Alert Area 292, it is not protected airspace. Non-TRAWING FIVE aircraft do not recognize the boundaries of the Pelican working area.'),
    p('Aircraft should enter the Pelican working area utilizing the low or high transition layers. Make advisory calls and determine available blocks on Pelican Common.'),
    p('Only [[two]] calls (the availability call and the established call) should be made when attempting to claim a working block. The common frequency is not a CTAF and use of the term "Pelican Traffic" shall be avoided.'),
    p('Aircraft will ensure separation by remaining within their block(s) and self-announcing accidental block excursions affecting other participating aircraft. No ATC traffic separation is provided between aircraft.'),
    p('Aircraft should exit the Pelican working area either laterally or by descending within their blocks to the transition layer.'),
    h('Transition layers'),
    p('The "low transition layer" is between [[5,000\']] MSL and [[6,000\']] MSL. In the low transition layer, transit altitudes are [[5,200\']] MSL westbound and [[5,700\']] MSL eastbound.'),
    p('The "high transition layer" is between [[11,000\']] MSL and [[12,000\']] MSL. In the high transition layer, transit altitudes are [[11,200\']] MSL westbound and [[11,700\']] MSL eastbound.'),
    p('If weather precludes use of the transition altitudes, aircraft may transit along block lines by making a traffic call on Pelican Common.'),
    h('North MOA'),
    p('By letter of agreement with JAX Center, the North MOA is operationally restricted to working blocks between [[12,000\']] and [[17,500\']] MSL.'),
    p('**WARNING:** All dynamic maneuvers shall be planned for completion between [[12,500\']] MSL and [[17,500\']] MSL while operating in the NMOA airspace due to operations within the surrounding airspace.'),
    p('At or below [[10,000\']] MSL, PNS TRACON will direct aircraft to contact JAX center (monitor) on [[134.15]] VHF/338.3 UHF / BN [[16]]. Once cleared into the NMOA by JAX center, climb to the appropriate transition altitude.'),
    p('Aircraft will proceed to the lateral confines of assigned block, climb to block working altitudes and switch to NMOA common [[371.9]] UHF / BN [[15]].'),
    p('Radar services are terminated upon squawking 1200. Aircraft will now transit in the high transition layer and monitor Pelican Common Frequency 254.9 UHF / BN 12. Aircraft may depart the transition layer laterally, coordinate a descent through an unused Pelican block or descend along Pelican border lines.'),
  ],
  comms: [
    call('Anyone working Pelican 3A?', PELICAN_COMMON, 'Claiming a block:'),
    call('(call sign) established 3A.', PELICAN_COMMON),
    call('Anyone working basic forms, Pelican?', PELICAN_COMMON, 'Formation flight:'),
    call('(call sign) transiting 1B/2B at 7,500\' MSL.', PELICAN_COMMON, 'Along block lines:'),
    call('JAX center, (call sign), passing/level (altitude), request (block).', JAX, 'North MOA:'),
    call('JAX Center, (call sign), request random descent VFR.', JAX, 'Leaving the North MOA:'),
    atc('JAX', '(call sign), roger, report leaving 12,000\' MSL.'),
    call('JAX center, (call sign), leaving 12,000\' MSL.', JAX),
    atc('JAX', '(call sign), squawk 1200, frequency change approved.'),
    call('(call sign) descending 2A/3A border.', PELICAN_COMMON, 'In the transition layer, before descending along a border:'),
  ],
};
const FOX = [
  h('Area Fox'),
  p('Area Fox consists of airspace beneath Pelican blocks 2A and 3A, from [[1,000\']] MSL to [[5,000\']] MSL and 1A and 4A from [[3,000\']] MSL to 5,000\' MSL. The airspace beneath Pelican blocks 1A and 2A are referred to as "[[North]]" and the blocks under 3A and 4A as "South".'),
  p('Fixed Wing aircraft shall not fly below [[3,000\']] MSL in block [[4A]] due to 2H traffic. Block 1A is not used for formation training below 3,000\' MSL to facilitate entries into NOLF [[Evergreen]].'),
  p('Basic formation flights are conducted at 1,500\' MSL, 2,500\' MSL, 3,500\' MSL or 4,500\' MSL referred to as Fox 1, 2, 3 and 4. Solo formation training flights are prohibited below [[2,500\']] MSL, except for course rules.'),
  p('The southern portion of Fox 1 is located over the [[Atmore]] airport (0R1) landing pattern.'),
  p('Aircraft shall enter the Fox working area laterally at their chosen working altitude or from the Area 2 low transition layer. Make traffic calls and determine available blocks on Pelican Common Frequency 254.9 UHF / BN 12; responses should be made in the following order: [[4N, 4S, 3N, 3S, 2, 1]].'),
  p('Formations may intercept Jay course rules at [[2,200\']] MSL when departing Fox 1, 2, or 3.'),
];
const FOX_CALLS = [
  call('Fox, state working altitudes.', PELICAN_COMMON, 'Formation desiring to enter the Fox:'),
  call('Vegas flight, Fox 4 South.', PELICAN_COMMON, 'Formation occupying a Fox block:'),
  call('Angry flight enroute Fox 3 South.', PELICAN_COMMON, 'Formation enroute to an open block:'),
  call('Vegas flight, departing Fox 4 South (altitude).', PELICAN_COMMON, 'Departing via the Point Jay course rules:'),
];
const pelicanFox = { page: PELICAN.page, rule: [...PELICAN.rule, ...FOX], comms: [...PELICAN.comms, ...FOX_CALLS] };

const MOA_MONITOR = '120.05 VHF / 372.0 UHF / BN 28';
const GATOR = {
  page: '7-10',
  rule: [
    h('Gator Area'),
    p('The operational area of the Pensacola South MOA called the "Gator Area" is sub-divided into [[11]] working blocks. Working altitudes for the Gator Area are [[11,000\']] MSL to [[23,000\']] MSL.'),
    p('When the local altimeter setting is below [[29.92]], [[22,000\']] MSL shall be the highest useable working altitude within the Gator Area.'),
    p('IFR clearances are automatically canceled upon entering the South MOA, and operations within the South MOA shall be conducted [[VFR]].'),
    p('All aircraft will monitor [[360.725]] UHF / BN [[29]] while in the Gator Area.'),
    h('Entry'),
    p('NASWF aircraft will file a canned route with a South MOA delay. Pensacola Approach will transition aircraft to/from assigned block(s).'),
    p('TW5 aircraft entering the South MOA from the north must climb to [[10,000]] feet and fly assigned heading until within the lateral confines of the Gator Area then climb to [[10,500]] feet and proceed to their working area.'),
    p('TW5 aircraft entering the South MOA/Gator from the east shall fly last assigned altitude (expect [[9,500\']] MSL) and heading until beneath assigned working area, then climb.'),
    p('**NOTE:** Aircraft transitioning via radar vectors and/or assigned altitude will maintain assigned heading and not climb above [[10,000]] MSL until reaching the confines of the SMOA/Gator. Any early climb will result in automatic notification of violation at TW-5.'),
    h('Exit'),
    p('Aircraft requesting clearance out of the Gator Area shall contact Pensacola Approach MOA monitor on [[120.05]] VHF/372.0 UHF / BN [[28]] and advise their intentions prior to leaving their working area. Aircraft shall remain within their assigned block(s) until given exit instructions by MOA monitor.'),
    p('Radar services are terminated upon squawking 1200. Aircraft will now transit the high transition layer and monitor an appropriate frequency. Aircraft may depart the transition layer laterally, coordinate a descent through an unused Wahoo block or descend along Wahoo border lines.'),
    p('In the high transition layer, aircraft should transit westbound at [[10,500\']] MSL and eastbound at [[9,500\']] MSL after clearing the applicable Wahoo blocks or along block lines.'),
    p('**NOTE:** Aircraft operating below blocks 3A/3B should be aware of potential traffic conflicts with NAS Pensacola based aircraft setting up for VFR course rules over Jack Edwards Airport (KJKA) at [[3500\']] MSL.'),
  ],
  comms: [
    call('Pensacola Approach, (call sign) complete in block (block), cancel radar advisories.', MOA_MONITOR, 'VFR exit:'),
    call('Pensacola Approach, (call sign) complete in block 1A, with (ATIS code) request vectors GPS 14 North Whiting full stop.', MOA_MONITOR, 'IFR exit:'),
    call('(call sign) descending 2A/3A border.', null, 'In the transition layer, before descending along a Wahoo border:'),
  ],
};

const WAHOO_COMMON = '303.150 UHF / BN 8';
const WAHOO = {
  page: '7-14',
  rule: [
    h('Wahoo working area'),
    p('Wahoo consists of [[6]] adjoining blocks directly underneath the SMOA rows 1-3, A and B columns. Wahoo extends from [[6,000\']] MSL to [[9,500\']] MSL. Blocks [[1A]] and [[2A]] are priority usage for TRAWING SIX. Block 3A has been modified to remain clear of the TRADR-TEEZY corridor.'),
    p('All aircraft operating in the Wahoo working area will monitor Wahoo/ Area 1 Common on [[303.150]] UHF / BN [[8]].'),
    p('**WARNING:** All dynamic maneuvers shall be planned for completion between [[6,500\']] MSL and [[9,500\']] MSL while operating in the Wahoo airspace due to operations within the surrounding airspace. Aircraft may be transiting at 9,500\' along block lines or through unused Wahoo blocks.'),
    p('**WARNING:** Wahoo block [[2B]] overlaps Perdido Winds Airpark. Be aware of potential jumpers in this area 10,000 ft and below.'),
    p('Aircrew shall not conduct aerobatics over congested populated areas while operating in the Wahoo working area.'),
    p('Aircraft should enter the Wahoo working area from above, below, or clearing blocks enroute. Make traffic calls and determine available blocks on Wahoo Common. The common frequency is not a CTAF and use of the term "Wahoo Traffic" shall be avoided.'),
    p('Aircraft will ensure separation by remaining within their block(s) and self-announcing if they inadvertently vacate their block. No ATC traffic separation is provided in the Wahoo working area.'),
    p('Aircraft should exit the Wahoo working area either laterally or by descending within their blocks to the appropriate VFR transition altitude.'),
    p('Below the Wahoo area, aircraft should transit at the appropriate VFR semi-circular altitude above [[3,000\']] MSL and may transit through unused Wahoo blocks or along Wahoo border lines. Aircraft transiting through unused Wahoo blocks or along block lines shall make a traffic call on Wahoo Common.'),
  ],
  comms: [
    call('Anyone working Wahoo 1B?', WAHOO_COMMON, 'Claiming a block:'),
    call('(call sign) established 3A.', WAHOO_COMMON),
    call('Anyone working basic forms, Wahoo?', WAHOO_COMMON, 'Formation flight:'),
    call('(call sign) transiting 1A/1B at 7,500\' MSL.', WAHOO_COMMON, 'Along block lines:'),
  ],
};

const A292 = [
  h('Alert Area 292'),
  p('The training area used by PTC aircraft is designated Alert Area 292 (A-292). There are [[three]] major training areas.'),
  p('Due to the high volume of VFR traffic in A292 pilots should monitor area common frequencies whether IFR or VFR while operating within A292.'),
];
const AREA_1 = [
  p('Area 1 located southwest of NSE consists of the Pensacola South MOA, Wahoo working blocks, Area1 visual section lines, and associated transition layers.'),
  p('Area 1 is divided into two sections, 1W and 1E. 1W extends from the surface to [[6,000\']] MSL and is primarily used for transit. 1E extends from the surface to [[11,000\']] MSL and is used for both transit and Instrument Stage operations. Aerobatics are [[prohibited]] in Area 1.'),
  p('**WARNING:** The MEF (Maximum Elevation Figure) for Northern area 1E/W is [[2,200\']] MSL due to several towers along I-10 (antenna farm).'),
  p('Aircraft transiting in the vicinity of Saufley VOR should contact other fixed wing instrument training aircraft on RI Common [[274.7]] UHF / BN [[18]] and monitor Pensacola Approach (118.6 VHF / BN 11).'),
];
const AREA_2 = [
  p('Area 2 is located north of NSE and is comprised of the Pensacola North MOA, Pelican working blocks, Fox formation area, and associated transition layers.'),
];
const AREA_3 = [
  p('Area 3 is due south of NSE and has [[four]] basic working areas based on ground reference: Choctaw, HWY 98, beach line, and Eastern Spin Area. There are no transition layers in Area 3.'),
  p('All training maneuvers should be conducted south of [[I-10]]. Area 3 is primarily used for Contact and Maintenance flights from the surface to [[9,500\']] MSL. The Out-of-Control-Flight Training Area incorporates the airspace above the ceiling of Area 3 up to [[14,500\']] MSL.'),
  p('IP\'s shall maintain a discrete squawk and [[VHF]] radio contact with Pensacola Approach while operating in Area 3.'),
];
const rotary = (area, day, night) => p(`Rotary-wing operating altitudes in ${area} (Fig. 7-3): day, ${day}; night, ${night}.`);
const a292 = (...rest) => ({ page: '7-1', rule: [...A292, ...rest] });

const A1_LINES = {
  'a1-north-of-point-clear': ['North of Point Clear. Eastern bank of [[Mobile Bay]] from Point Clear to [[I-10]].', 'Conflicts: [[V-198]] immediately north of the section line. I-10 is within 4 NM of airway centerline.'],
  'a1-south-of-point-clear': ['South of Point Clear. Eastern bank of Mobile Bay from Point Clear to [[Weeks Bay]].'],
  'a1-weeks-to-oyster': ['Weeks to Oyster. Eastern bank of Bon Secour Bay from Weeks Bay to [[Oyster Bay]].', 'Conflicts: VFR and IFR traffic from point [[TRADR]] to Sherman Field.'],
  'a1-highway-98': ['Highway 98. Over HWY 98 from east of NOLF [[Barin]] to the [[Lillian Highway Bridge]].', 'Conflicts: ELPs to Barin, Course Rules to Chicken Ranch, Class C airspace approx. [[4]] NM west of Lillian Highway Bridge.'],
  'a1-59-north': ['59 North. Over HWY 59 from [[Robertsdale]] to I-10.', 'Conflicts: ELPs to Summerdale OLF, traffic entering Area 1, Course rules to Chicken Ranch.'],
  'a1-59-central': ['59 Central. Over HWY 59 from [[Foley Outlet Center]] to Robertsdale.', 'Conflicts: ELPs to Summerdale and Barin OLFs.'],
  'a1-59-south': ['59 South. Over HWY 59 from the [[Intracoastal Waterway]] to the Foley outlet center.', 'Conflicts: Sherman Course Rules, ELPs to Barin OLF, civilian traffic into Jack Edwards.'],
  'a1-i-10': ['I-10. Over I-10 from a point directly north of NOLF [[Summerdale]] to [[Coastal Airport]].', 'Conflicts: Traffic entering Area 1 and traffic enroute to the Chicken Ranch.'],
};
const a1Line = (lines) => ({ page: '7-17', rule: [h('Area 1 reference line'), ...lines.map(p), p('Aerobatics are prohibited in Area 1.')] });

const A3_COMMON = '299.5 UHF / BN 19';
const A3_PROCEDURES = [
  p('Pilots are encouraged to use the section lines in this priority order to decrease traffic conflicts: (1) [[Choctaw]], (2) Highway 98, (3) Beach.'),
  h('Aerobatics and OCF'),
  p('Coordinate section lines with other aircraft on Area 3 Common [[299.5]] UHF / BN [[19]] passing I-10 or entering area.'),
  p('Request section line and intentions no more than [[5]] minutes prior to Pensacola Approach on [[119.0]] VHF / BN [[7]].'),
  p('**NOTE:** This communication sequence DOES NOT constitute clearance into the Class C Airspace. TRACON will expect aircraft to remain clear unless entry is specifically requested.'),
  p('All aircraft will report completion of OCF or aerobatics on 119.0 VHF / BN 7 (or as assigned) and state intentions. Expect a squawk change to [[1200]] unless intending to join course rules.'),
  p('OCF and Aerobatics Training shall not be conducted over the [[Garcon Point Bridge]] or Bagdad Peninsula.'),
  p('Avoid airspace below [[2,000\']] AGL west of the Midway Antenna including Pensacola Bay and Santa Rosa Sound.'),
];
const A3_CALLS = [
  call('Pensacola Approach, (call sign), aerobatics, Beach.', '119.0 VHF / BN 7', 'No more than 5 minutes prior:'),
  call('Pensacola Approach, (call sign), OCF, Choctaw.', '119.0 VHF / BN 7'),
];
const A3_LINES = {
  'a3-choctaw': ['Choctaw: Extended runway centerline, Choctaw NOLF.', '**WARNING:** There is a General Aviation Practice Area over NOLF Choctaw surface to [[5,000\']] MSL during non-operating hours and [[2,700\']] MSL to 5,000\' MSL when Choctaw Tower is open.'],
  'a3-highway-98': ['Highway 98: East along HWY 98 on the [[Gulf Breeze]] peninsula from the Garcon Point Bridge to the [[Navarre Bridge]].', '**WARNING:** The [[VARRE]] Intersection, located just south of the Navarre Bridge, is the eastern arrival/departure gate for Pensacola TRACON. Expect a high volume of civilian air traffic using this arrival checkpoint.'],
  'a3-beach': ['Beach: Imaginary points on the Gulf side of the beach due south of the Garcon Point Bridge to due south of the Navarre Bridge.', '**WARNING:** The beach line is also part of the "Beach Training Area" used extensively for civilian general aviation training operating on [[123.3]] VHF. This area is a high-density traffic area.'],
};
const a3Line = (lines) => ({ page: '7-20', rule: [h('Area 3 section line'), ...lines.map(p), ...A3_PROCEDURES], comms: A3_CALLS });

const EASTERN_SPIN = {
  page: '7-22',
  rule: [
    p('The Eastern Spin Area extends from [[5,500\']] AGL to [[17,500\']] MSL and is located within the northwestern corner of [[W-155A]]. For visual reference, pilots can use the [[Midway Antenna]] as the western boundary and the eastern edge of NOLF [[Holley]] as the eastern boundary within [[3-6]] NM from Santa Rosa Island.'),
    p('Monitor Pensacola Approach [[120.65]] VHF and Area 3 Common [[299.5]] UHF / BN 19.'),
    p('Entry to the Eastern Spin Area will be via Course Rules to Area 3 using Area 3 [[OCF]] flight plan. Maintain squawk and request Eastern Spin Area.'),
    p('[[MARSA]] applies in the Eastern Spin Area.'),
    p('Progressive spin/spiral areas. PRIMARY: [[South MOA]]. ALTERNATES: ATC may authorize altitude above 17,500\' MSL on a limited basis in Area 3 or Eastern Spin Area.'),
  ],
};

const EGRET = [
  h('Flounder and Egret'),
  p('AREA FLOUNDER. The airspace west of [[Rose Hill]] MOA extending from [[3,000\']] MSL to [[5,000\']] MSL. Used for basic formation training. Formation training is conducted at [[3500\']] MSL (3N, 3S) and [[4500\']] MSL (4N, 4S).'),
  p('EGRET OPERATING AREA. Egret North extends [[6,000\']] MSL to [[11,000\']] MSL. Egret South extends 6,000\' MSL to [[9,500\']] MSL.'),
  p('**NOTE:** Like the Pelican, TW-5 defined airspace is not recognized by other aircraft or the FAA. IFR traffic may be vectored through.'),
  p('**NOTE:** Dynamic maneuvers should be completed with [[500\']] buffer to block altitudes.'),
  p('The transition layer is between [[5,000\']] MSL and [[6,000\']] MSL. Transition altitudes are [[5,200\']] MSL westbound and [[5,700\']] MSL eastbound.'),
  p('Working frequency for the Flounder and Egret is Area 3 Common, UHF BN [[19]]. Communication flow for entry and departure mirror those procedures for Area Fox and the Pelican.'),
  p('Aircraft should exit the working area either laterally or by descending within their blocks to the transition layer.'),
  p('Recovery to KNSE. Normal recoveries should be via [[5 Lakes]] Course Rules. Intercept course rules no later than 5 Lakes Field on a heading of [[180]] degrees at [[4,500\']] MSL. The intercept shall be made with an angle not to exceed [[45]] degrees.'),
  p('When departing these working blocks for instrument approaches at South Alabama Regional Airport 79J (Andalusia) TW5 aircraft shall contact [[Cairns]] Approach (239.275 UHF / 133.45 VHF).'),
];
const EGRET_ENTRY = p('From KNSE file VFR to the North and follow Area 2/VFR North Departure procedures. Once clear turn to a heading of approximately [[040]] degrees to intercept the power lines running East/West just north of [[ROMEK]]. Cross [[V115]] at a near right angle to minimize conflicts with airway traffic.');
const EGRET_CALLS = [
  call('Anyone working Egret North?', A3_COMMON, 'Egret:'),
  call('Flounder, state working altitudes.', A3_COMMON, 'Flounder:'),
];

// Airspace (§5.2, §5.3, §10.11).
const CLASS_C = { page: '5-2', rule: [
  p('Class C Airspace is centered over NAS Whiting Field. The Class C Surface Area is a [[5]]NM radius, from the surface to [[4,200\']] MSL. The outer ring extends from the 5NM Surface Area to [[10]]NM, from [[1,400\']] MSL to 4,200\' MSL.'),
] };
const LANGLEY = { page: '5-2', rule: [
  p('T-6s shall remain north of [[Langley Road]] at all times unless cleared for "[[South Field Penetration]]" by Tower. The only exception is the approach turn to NSE RWY [[32]] final.'),
  p('Landing RWY 32, aircrew may fly south of Langley Road to ensure adequate final distance. Aircrew SHALL not fly further south than the tree line paralleling the north side of NDZ RWY 05/23.'),
] };
const EJECT = [
  p('The purpose of the Controlled (Planned) Ejection Area is to provide aircrew a known position during controlled ejection to aid in the safe abandonment of the aircraft and the resulting search and rescue (SAR) efforts. The Controlled Ejection Areas are defined as a [[2]] NM radius around two geographic points.'),
  p('Aircrew should attempt to review and complete all appropriate NATOPS checklists and agency coordination prior to applying the procedures below.'),
];
const EJECT_NOTE = p('**NOTE:** The decision to eject over water or land is up to the pilot in command. Items for consideration include but are not limited to: surface wind velocity, water temperature, damage to flotation, day or night.');
const EJECT_WATER = { page: '10-7', rule: [...EJECT,
  p('VMC: Overfly [[Choctaw]] (KNFJ) located approximately 13 NM south of KNSE, and depart Choctaw on a heading of [[230]]. Once feet wet, complete the NATOPS Controlled Ejection procedure no higher than [[2,000\']] MSL.'),
  p('IMC: If VMC conditions cannot be attained, overfly Choctaw enroute to "[[EJECW]]." The heading will be approximately 230 degrees. When within 2 NM of "EJECW," complete the NATOPS Controlled Ejection procedure no higher than 2,000\' MSL.'),
  EJECT_NOTE] };
const EJECT_LAND = { page: '10-7', rule: [...EJECT,
  p('VMC: Overfly [[Atmore]] Airfield (0R1) located approximately 30 NM northwest of KNSE and depart on a heading of [[180]]. Complete the NATOPS Controlled Ejection procedure no higher than [[4,000\']] MSL. Be aware that due to the expanding footprint of Atmore, it might be necessary to fly as far as [[6]] NM south to be clear of residential areas.'),
  p('IMC: If VMC conditions cannot be attained, overfly Atmore enroute to "[[EJECL]]." The heading will be approximately 180 degrees. When within 6 NM of "EJECL," complete the NATOPS Controlled Ejection procedure no higher than 4,000\' MSL.'),
  EJECT_NOTE] };

const AREAS = {
  ...Object.fromEntries(['1a', '1b', '1c', '2a', '2b', '2c', '3a', '3b', '3c', '4a', '4b', '4c']
    .map((b) => [`pelican-${b}`, b.endsWith('a') ? pelicanFox : PELICAN])),
  ...Object.fromEntries(['1a', '1b', '1c', '1d', '2a', '2b', '2c', '2d', '3b', '3c', '3d'].map((b) => [`gator-${b}`, GATOR])),
  ...Object.fromEntries(['1a', '1b', '2a', '2b', '3a', '3b'].map((b) => [`wahoo-${b}`, WAHOO])),
  'a292-1w': a292(...AREA_1),
  'a292-1e': a292(...AREA_1),
  'a292-1h': a292(...AREA_1, rotary('1H', 'surface to 5,000 feet', 'surface to 7,500 feet')),
  'a292-2t': a292(...AREA_2, rotary('2T', 'surface to 4,000 feet', 'southern area of 2T')),
  'a292-2h': a292(...AREA_2, rotary('2H', 'surface to 3,000 feet', 'surface to 5,000 feet')),
  'a292-2f': a292(...AREA_2, ...FOX),
  'a292-3': a292(...AREA_3, rotary('Area 3', 'surface to 1,399 feet', 'surface to 1,399 feet')),
  'a292-3h': a292(...AREA_3, rotary('3H', 'surface to 3,000 feet', 'surface to 3,000 feet')),
  ...Object.fromEntries(Object.entries(A1_LINES).map(([k, l]) => [k, a1Line(l)])),
  ...Object.fromEntries(Object.entries(A3_LINES).map(([k, l]) => [k, a3Line(l)])),
  'eastern-spin': EASTERN_SPIN,
  'egret-north': { page: '7-23', rule: EGRET, comms: EGRET_CALLS },
  'egret-south': { page: '7-23', rule: EGRET, comms: EGRET_CALLS },
  'egret-entry': { page: '7-23', rule: [h('Entry'), EGRET_ENTRY, ...EGRET], comms: EGRET_CALLS },
  'class-c-surface': CLASS_C,
  'class-c-outer': CLASS_C,
  'langley-road': LANGLEY,
  'ejec-water': EJECT_WATER,
  'ejec-water-route': EJECT_WATER,
  'ejec-land': EJECT_LAND,
  'ejec-land-route': EJECT_LAND,
};

// ---------------------------------------------------------------------------------------
// Traffic patterns: North Field (§6.15 to §6.20, §10.5), the manned NOLFs (§8.1 to §8.7,
// altitudes Fig. 8-1) and Sherman (§14.9 to §14.12).

const KNSE_PATTERN = (more) => ({
  page: '6-22',
  rule: [
    ...BREAK,
    p('Short Break: The short break is conducted prior to the hub for traffic de-confliction and shall not be conducted by [[SNAs]].'),
    h('Approach and landing'),
    p('Call North Tower for landing clearance at the [[180]] position and read back the clearance to North Tower.'),
    p('Landing should be accomplished within the first [[1,500\']] or a waveoff should be executed.'),
    p('In an effort to prevent tire failure at NSE, aircrews shall exit the runway after the [[hub]] when landing RWYs 5/23 or after the [[off-duty runway]] when landing RWYs 14/32. Once clear of the active runway, switch to Ground Control ([[251.15]] UHF / BN [[3]]) unless advised otherwise.'),
    p('Reduced runway separation at NASWF will only apply during the day when both aircraft are TRAWING FIVE, VFR, controlled by tower, and when braking action is categorized as "good." Successive full stop: [[1,500]] feet measured from runway threshold. Touch and go behind full stop: [[4,500]] feet measured from runway threshold.'),
    ...more,
    h('Waveoff'),
    p('Mandatory or elected waveoffs shall climb to [[pattern altitude]] over the runway unless otherwise directed by Tower. Request clearance from the Tower to turn downwind for landing and comply with Tower instructions.'),
    h('Practice PEL'),
    p('Student Practice PEL Pattern (PPEL(P)) and Practice PEL (PPEL) training is highly discouraged at NSE when RWY [[32]] or RWY [[5]] is the duty runway.'),
    p('Call North Tower at High Key ([[3,200\']] MSL, 1/4 WTD [[hangar]]-side of the duty runway.)'),
    h('Delta pattern'),
    p('This pattern is used as the emergency orbit pattern for situations requiring visual inspection or special assistance. Pattern altitude is [[2,500\']] MSL, weather permitting. Pattern airspeed is [[120]] KIAS, gear down, flaps up (Situation permitting).'),
    p('Turns in the pattern will conform to the pattern direction for runway in use (away from the [[Tower]] & South Field).'),
  ],
  comms: [
    ...BREAK_CALLS,
    call('North Tower, (call sign), 180, gear down, full stop/touch-and-go, runway (in use)', TOWER, 'At the 180:'),
    call('North Tower, (call sign), High Key, runway (runway), Practice PEL.', TOWER, 'Practice PEL, at High Key:'),
  ],
});
const RWY_32 = [
  p('**NOTE:** During the NSE RWY 32 approach turn to final, it is recommended aircrew use approximately a [[1/4]] WTD south of Langley Road at the [[90]] position or fly around the East Gate guard shack for adequate final distance and separation from NDZ traffic.'),
];

const NOLF_RADIO = { KNBJ: '269.425 UHF / BN 9', KNFD: '345.2 UHF / BN 10', K12J: '257.975 UHF / BN 13', KGZH: '254.35 UHF / BN 14' };
const NOLF_ALT = { KNBJ: 100, KNFD: 100, K12J: 100, KGZH: 300 };
const NOLF_MAX = { KNBJ: 6, KNFD: 4, K12J: 6, KGZH: 6 };
const ft = (n) => `${n.toLocaleString('en-US')}'`;
const NEGATIVE_RDO = p('Negative RDO operations: maximum of [[three]] AC in the pattern, with only one conducting PEL training at a time. VHF will be the primary radio with normal CTAF calls. All [[left]] hand patterns, including the ELP. Solo operations are prohibited.');
const DELTA_CIVIL = p('Aircraft are required to enter a DELTA Pattern when [[civilian]] aircraft depart or arrive at NOLF Brewton or NOLF Evergreen.');
const NOLF_EXTRA = {
  KNBJ: (rw) => [
    ...(rw === '09' ? [p('**WARNING:** Aircraft entering the break for RWY 09 should be aware of aircraft departing [[Foley]] RWY 18.')] : []),
    p('**WARNING:** Trees up to [[100\']] tall stand just outside the 500\' centerline of all runways. Care should be taken to avoid an excessive overshoot of all centerlines while on final approach.'),
  ],
  KNFD: () => [p('[[No]] overhead break. No SNA solo operations.')],
  K12J: () => [
    DELTA_CIVIL,
    p('Aircraft not entering, departing, or established in the pattern shall remain outside of a [[5]] NM radius of the airport if below [[3,000\']] MSL. Flights directly over the [[paper mill]] 2 NM northwest of NOLF Brewton are not authorized.'),
    NEGATIVE_RDO,
  ],
  KGZH: () => [DELTA_CIVIL, NEGATIVE_RDO],
};
const nolfPattern = (field, rw) => {
  const add = NOLF_ALT[field];
  const radio = NOLF_RADIO[field];
  return {
    page: '8-1',
    rule: [
      p('Normal traffic patterns to manned NOLFs are oriented to the [[left]]. Aircraft are considered established in the pattern only after [[high-key]] or after executing the break.'),
      p('ELP traffic patterns are oriented to the [[opposite]] side of the normal traffic pattern. Practice Precautionary Emergency Landing in the Pattern (PEL/P) are conducted on the [[normal]] traffic pattern side.'),
      p(`Pattern altitude is [[${ft(800 + add)}]] MSL and break altitude [[${ft(1100 + add)}]] MSL (Fig. 8-1). Descend to pattern altitude once established on downwind.`),
      p(`Maximum number of aircraft in the pattern is [[${NOLF_MAX[field]}]].`),
      ...NOLF_EXTRA[field](rw),
      h('Crosswind'),
      p('An aircraft has interval in the normal or PPEL(P) pattern when the preceding aircraft is abeam, and through [[90]] degrees of their turn to downwind.'),
      p('Turn crosswind when \'Number 1, upwind,\' proper interval is established, AND when [[300\']] AGL clear of obstacles.'),
      h('Wave-off'),
      p('When an aircraft is between Low-Key and the Base-Key position and another aircraft is at any location between the 180-degree (or Pattern Low-Key) and the 90-degree position, the landing pattern traffic shall immediately execute a wave-off on the [[pattern]] side of the runway. [[ELP]] traffic has priority.'),
      h('Delta pattern'),
      p(`The DELTA pattern is a racetrack pattern oriented around the duty runway and in the same direction as the normal landing pattern, flown at [[${ft(1300 + add)}]] MSL (Fig. 8-1).`),
      p('On the upwind leg, maintain [[1/4]] WTD on the right side of the runway; on the downwind leg, maintain [[3/4]] WTD. Configuration is [[120]] KIAS, Gear Down, Flaps Up.'),
    ],
    comms: [
      call('(side number), crosswind (touch & go or AOA).', radio, 'Crosswind:'),
      call('(side number) crosswind practice PEL in the pattern.', radio, 'Crosswind, before a PEL/P:'),
      atc('RDO', 'Roger, (side number)'),
      call('(side number), 180, gear down.', radio, 'At the 180:'),
      call('(Side number), crosswind, DELTA.', radio, 'In the DELTA:'),
      call('(Side number), 180, DELTA.', radio),
    ],
  };
};

const KNPA_COMMON = [
  p('The NAS Pensacola Airport is within the Class C Tower Area Of Responsibility (AOR). The AOR is that airspace within a [[4]] NM radius of the center of the airport extending from the surface up to and including [[3,000\']] MSL.'),
  p('**NOTE:** Pensacola TRACON controls airspace starting at [[3,001\']] MSL. Do not climb above 3,000\' MSL when in contact with tower without tower approval.'),
  p('Sherman practice PEL pattern request: request approval from [[TRACON]] and make normal position reports.'),
  p('Reduced runway separation (VFR), daylight: similar performance, [[1,500\']]; following higher performance, 1,500\' ([[4,500\']] for touch-and-go following full stop). Night operations require [[clear deck]].'),
  p('Wave-off lights provide visual, mandatory wave off instruction. Wave-off lights are located on all runways at [[900\']], [[1,700\']], and [[2,500\']] from threshold on both sides of the runway.'),
];
const knpaPattern = (traffic) => ({ page: '14-4', rule: [p(traffic), ...KNPA_COMMON] });

const PATTERNS = {
  'tp-knse-05': KNSE_PATTERN([]),
  'tp-knse-14': KNSE_PATTERN(RWY_32),
  ...Object.fromEntries(Object.entries({ KNBJ: ['09', '15', '27', '33'], KNFD: ['05', '11', '23', '29'], K12J: ['06', '12', '24', '30'], KGZH: ['01', '10', '19', '28'] })
    .flatMap(([field, rws]) => rws.map((rw) => [`tp-${field.toLowerCase()}-${rw}`, nolfPattern(field, rw)]))),
  'tp-knpa-07': knpaPattern('RWY 07: make [[right]] traffic. RWY 25: make [[left]] traffic.'),
  'tp-knpa-01': knpaPattern('RWY 01: make [[right]] traffic. RWY 19: make [[left]] traffic.'),
};

// Sherman arrivals (§14.12, §14.8.b).
const NPA_APP = '270.8 UHF / BN 6';
const sherman = (route, radarWarning) => ({
  page: '14-5',
  rule: [
    p('Arrivals from the west contact Pensacola Approach on [[270.8]] UHF/120.65 / BN [[6]] within [[5]] NM of Jack Edwards at [[3,500\']] MSL. If desiring an approach or vectors to the break, inform Pensacola Approach upon initial contact.'),
    p('Depart Jack Edwards at [[250]] KIAS and 3,500\' MSL (or as assigned) then:'),
    p(route),
    ...(radarWarning ? [p('**WARNING:** Radar pattern conflict. Pilots entering at Point X-Ray (NPA 231/6) or Pickens Gate are cautioned to maintain correct altitudes and be alert for radar pattern traffic at [[1,500\']] MSL for RWY 7 or 25.')] : []),
  ],
  comms: [call('Pensacola Approach, (call sign), information (ATIS), request course rules.', NPA_APP, 'Within 5 NM of Jack Edwards:')],
});
const SHERMAN = {
  'npa-in-07': sherman('RWY 07, heading [[065]] direct [[Wolf Field]], direct IAF "Point Golf" (NPA [[254]]/[[7]]). Depart Point Golf heading [[080]], maintain [[2,000\']] MSL until [[3]] DME, and then descend to [[1,300\']] MSL. Make [[right]] traffic.', true),
  'npa-in-25': sherman('RWY 25, heading [[100]] (over water at [[Perdido Pass]]) direct Point Long (NPA [[180]]/[[6]]), direct IAF "[[Pickens Gate]]." Depart IAF heading [[330]], maintain 2,000\' MSL until 3 DME, and then descend to 1,300\' MSL. Make [[left]] traffic.', true),
  'npa-in-19': sherman('RWY 19, heading 065 direct "[[Bronson]]" (NPA [[288]]/[[5]]). Depart IAF direct to [[Ferguson]], remain south of HWY [[98]], maintain 2,000\' MSL until crossing [[Blue Angel Parkway]], and then descend to 1,300\' MSL. Make [[left]] traffic.'),
  'npa-in-01': sherman('RWY 01, heading 100 (over water at Perdido Pass) direct IAF "[[Point Long]]" (NPA 180/6). Depart IAF heading [[360]], maintain 2,000\' MSL until 3 DME, and then descend to 1,300\' MSL. Make [[right]] traffic.'),
};

// ---------------------------------------------------------------------------------------
// Airfield cards. Altitudes are FWOP Fig. 8-1's: the profile's altitude plus the field's.

const card = (title, blocks) => ({ title, blocks });
const b = (heading, lines = [], warning) => ({ heading, lines, ...(warning ? { warning: true } : {}) });
const NOLF_ALTS = (add) => {
  const at = (base) => `${(base + add).toLocaleString('en-US')}' MSL`;
  return b('Altitudes (Fig. 8-1)', [`ELP high key: ${at(3000)}`, `ELP low key: ${at(1500)}`, `Pattern: ${at(800)}`, `Break: ${at(1100)}`, `Delta pattern: ${at(1300)}`]);
};

const AIRFIELDS = {
  knse: card('(KNSE) NAS Whiting Field North', [
    b('Field Elevation: 199\''),
    b('Runways', ['05/23: 6,002\' x 200\'', '14/32: 6,002\' x 200\'']),
    b('Frequencies', ['ATIS: 290.325 UHF / 140.0 VHF / BN 1', 'Clearance Delivery: 257.775 UHF / BN 2', 'Ground: 251.150 UHF / BN 3', 'Tower: 306.925 UHF / 121.4 VHF / BN 4']),
    b('Class C', ['Surface area: 5 NM radius, surface to 4,200\' MSL', 'Outer ring: 5 to 10 NM, 1,400\' to 4,200\' MSL']),
    b('Traffic Rules', ['Break: 1,300\' MSL, 200 KIAS', 'Pattern: 1,000\' MSL', 'Emergency orbit (delta) pattern: 2,500\' MSL']),
    b('North Field/South Field', ['T-6s shall remain north of Langley Road at all times unless cleared for "South Field Penetration" by Tower. The only exception is the approach turn to NSE RWY 32 final.'], true),
  ]),
  knbj: card('(KNBJ) NOLF Barin', [
    b('Field Elevation: 54\''),
    b('Runways', ['09/27: 5,000\' x 150\'', '15/33: 5,000\' x 150\'']),
    b('Frequency', ['269.425 UHF / 126.2 VHF / BN 9']),
    NOLF_ALTS(100),
    b('Restrictions', ['NOLF Barin has no airfield lighting.', 'No night operations.', 'Maximum number of aircraft in the pattern is **6**.', 'Day dual T&G, ELP, PEL/P and solo T&G. ELPs and PEL/Ps are not authorized if Barin is conducting solo operations.']),
    b('WARNING!', ['Aircraft entering the break for RWY 09 should be aware of aircraft departing Foley RWY 18.', 'All NOLF Barin traffic will remain north of Keller Road if below 2,000\'.', 'KJKA standard instrument departure puts aircraft over KNBJ at 2,000\'.'], true),
  ]),
  knfd: card('(KNFD) NOLF Summerdale', [
    b('Field Elevation: 149\''),
    b('Runways', ['05/23: 4,000\' x 150\'', '11/29: 4,000\' x 150\'', 'RWY 16/34 is closed to TRAWING FIVE aircraft, to include low approaches.']),
    b('Frequency', ['345.2 UHF / 126.2 VHF / BN 10']),
    NOLF_ALTS(100),
    b('Entry', ['ELP only. Remain above 3,500\' MSL until clear of Chicken Ranch Course Rules.']),
    b('Restrictions', ['No overhead break.', 'No night operations.', 'Maximum number of aircraft in the pattern is **4**.', 'No SNA solo operations.']),
  ]),
  k12j: card('(K12J) NOLF Brewton', [
    b('Field Elevation: 99\''),
    b('Runways', ['06/24: 5,136\' x 150\'', '12/30: 5,001\' x 150\'', 'RWY 18/36 is closed to TRAWING FIVE aircraft. Low approaches to RWY 18/36 are not authorized.']),
    b('Frequencies', ['AWOS-3: 119.325 VHF', 'NOLF Common: 257.975 UHF / 122.725 VHF / BN 13']),
    NOLF_ALTS(100),
    b('Restrictions', ['Aircraft are NOT authorized to use NOLF Brewton at night.', 'Maximum number of aircraft in the pattern is **6**.', 'Aircraft not entering, departing, or established in the pattern shall remain outside of a 5 NM radius of the airport if below 3,000\' MSL.', 'Flights directly over the paper mill 2 NM northwest of NOLF Brewton are not authorized.']),
    b('Negative RDO Operations', ['Maximum of three AC in the pattern, with only one conducting PEL training at a time.', 'VHF will be the primary radio with normal CTAF calls. UHF shall be monitored for T-6 deconfliction. All left hand patterns, including the ELP.', 'Solo operations are prohibited.']),
  ]),
  kgzh: card('(KGZH) NOLF Evergreen', [
    b('Field Elevation: 259\''),
    b('Runways', ['01/19: 5,002\' x 150\'', '10/28: 5,000\' x 150\'']),
    b('Frequencies', ['ASOS: 133.425 VHF', 'NOLF Common: 254.35 UHF / 122.7 VHF / BN 14']),
    NOLF_ALTS(300),
    b('Restrictions', ['Night operations are not authorized.', 'Maximum number of aircraft in the pattern is **6**.', 'No high power run-ups will be conducted on the ramp.']),
    b('Negative RDO Operations', ['Maximum of three AC in the pattern, with only one conducting PEL training at a time.', 'VHF will be the primary radio with normal CTAF calls. UHF shall be monitored for T-6 deconfliction. All left hand patterns, including the ELP.', 'Solo operations are prohibited.']),
  ]),
  knpa: card('(KNPA) NAS Pensacola', [
    b('Field Elevation: 28\''),
    b('Runways', ['19/1: 7,137\' x 200\'', '7R/25L: 8,001\' x 200\'', '7L/25R: 8,001\' x 200\'']),
    b('Frequencies', ['ATIS: 266.8 UHF / 124.35 VHF / BN 41', 'Clearance Delivery: 268.7 UHF / 134.1 VHF / BN 42', 'Ground: 336.4 UHF / 121.7 VHF / BN 43', 'Tower: 340.2 UHF / 120.7 VHF / BN 44', 'Base ODO: 312.1 UHF', 'Pilot to METRO: 359.6 UHF']),
    b('Class C', ['Tower area of responsibility: 4 NM radius, surface to 3,000\' MSL', 'Pensacola TRACON controls airspace starting at 3,001\' MSL. Do not climb above 3,000\' MSL when in contact with tower without tower approval.']),
    b('Traffic', ['RWY 07: right traffic', 'RWY 25: left traffic', 'RWY 19: left traffic', 'RWY 01: right traffic']),
    b('Weekend Operations', ['Due to limited weekend operational hours at NAS Whiting Field, TRAWING FIVE aircraft, with CTW-5 approval, may reposition to Sherman Field to conduct weekend operations.', 'Upon arrival at Sherman Field, close out the flight plan and ask Tower/Ground to notify North Whiting Tower/Ground of safe arrival.', 'All pilots departing Sherman Field shall file a DD-1801 and receive a weather brief, regardless of the type of flight or destination.']),
  ]),
  knfj: card('(KNFJ) NOLF Choctaw', [
    b('Field Elevation: 102\''),
    b('Runway', ['18/36: 8,000\' x 50\'']),
    b('Frequencies', ['ATIS: 290.55 UHF / BN 21, 134.525 VHF / BN 21', 'Common: 259.25 UHF']),
    b('Pattern', ['The Choctaw normal pattern is oriented to the west to avoid R-2915A.']),
    b('Authorized Operations', ['Training at NOLF Choctaw is not authorized for T-6B operations due to significant helicopter traffic. Choctaw remains an option in the event of an emergency only.']),
    b('WARNING!', ['Be aware of helicopters operating from the parallel taxiway to the tower-side of the runway. Helicopters may request practice auto rotations to the duty runway.'], true),
  ]),
};

// ---------------------------------------------------------------------------------------

function seed() {
  const { ids } = build();
  const idOf = (key) => {
    if (!ids[key]) throw new Error(`No map placemark keyed ${key}`);
    return ids[key];
  };
  const legs = {};
  for (const area of ['area1', 'fox', 'north', 'area3']) {
    for (const rw of ['05', '14', '23', '32']) legs[idOf(`dep-${area}-${rw}`)] = departure(area, rw);
  }
  for (const [key, leg] of Object.entries({ ...RECOVERIES, ...FIELD, ...NOLFS, ...AREAS, ...PATTERNS, ...SHERMAN })) legs[idOf(key)] = leg;
  const airfields = Object.fromEntries(Object.entries(AIRFIELDS).map(([key, c]) => [idOf(key), c]));
  return {
    id: 'tw5',
    aircraft: 'T-6B',
    school: 'Primary',
    wing: 'TW-5',
    source: { publication: 'TW-5 Fixed-Wing Standard Operating Procedures (FWOP)', number: 'COMTRAWINGFIVEINST 3710.2Z', date: 'Change 6, Nov 2025' },
    legs,
    airfields,
  };
}

module.exports = { seed };

async function main() {
  const doc = seed();
  const out = path.resolve(ROOT, arg('out', '_courserules-seed'));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'tw5.json'), `${JSON.stringify(doc, null, 2)}\n`);
  const legs = Object.values(doc.legs);
  const marks = legs.reduce((n, l) => n + (l.rule || []).reduce((m, q) => m + (q.text.match(/\[\[/g) || []).length, 0), 0);
  console.log(`${legs.length} legs, ${marks} quiz blanks, ${legs.filter((l) => l.comms).length} with radio calls, `
    + `${Object.keys(doc.airfields).length} airfield cards, ${Math.round(Buffer.byteLength(JSON.stringify(doc)) / 1024)} KB`);

  if (!flag('publish')) return;
  const api = arg('api');
  const token = process.env.DISCUSS_ADMIN_TOKEN;
  if (!api || !token) throw new Error('--publish needs --api=<url> and DISCUSS_ADMIN_TOKEN');
  const author = arg('author', process.env.PSM_AUTHOR);
  if (!author) throw new Error('--publish needs --author=<name> or PSM_AUTHOR');
  const res = await fetch(`${api.replace(/\/$/, '')}/import-courserules`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Admin-Token': token },
    body: JSON.stringify({ id: doc.id, doc, author, summary: 'The TW-5 course rules from the FWOP (3710.2Z, Change 6)' }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`import-courserules: ${res.status} ${body.error || ''}`);
  console.log(`Published ${doc.id} at revision ${body.rev}`);
}

if (require.main === module) main().catch((error) => { console.error(error.message || error); process.exit(1); });
