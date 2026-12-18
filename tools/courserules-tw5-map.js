#!/usr/bin/env node
//
// Builds the TW-5 (Whiting Field) course rules map: public/kml/course-rules-tw5.kml and
// src/components/CourseRulesFeaturesTW5.js, the route graph the page's Flight Path Builder walks.
//
// Most of the drawing is TW-5's own, from the wing's ForeFlight content packs (2023 and 2024) in
// _reference-docs/T6b Primary/Fundamental References/TW5 Course Rules/: the recoveries, the
// Waldo and Easy runway entries, the Barin entries and Keller Road. What the packs do not carry is
// drawn here from the FWOP (COMTRAWINGFIVEINST 3710.2Z, Change 6) and the FAA CIFP's runway
// thresholds, and is marked `drawn` below (a record here only; the page is not told):
//   - the KNSE VFR departures (§6.8.1), shaped as Figs. 6-5 and 6-6 draw them: climb-out heading
//     from the upwind numbers, the turn on course placed 6 NM out (the FWOP turns "leaving 4,200'
//     MSL"), then the area's heading to its NSE DME;
//   - the Area 1 NOLF exits from Barin and Summerdale (§8.9.1 h, §8.9.2 h), traced from Fig. 8-7;
//   - the 4 NM initials at Brewton and Evergreen (§8.3.1), on the extended centerline;
//   - the working areas of Ch. 7 (most traced from its figures, the reference lines laid on
//     OpenStreetMap's roads and shores), from tools/courserules-tw5-traces.json.
//
// Every nextNode link is a route the FWOP names; the paragraph is beside it.
//
// Feature ids are `${category}-${subType}-${n}` in placemark order, worked out the way the page's
// KmlLayer does (classify below). The server's tw5 document is keyed by them, so once the words
// are published, do not reorder or remove placemarks: add new ones at the end.
//
//   node tools/courserules-tw5-map.js          writes both files
//   node tools/courserules-tw5-map.js --check  fails if either file differs from what it would write

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, '_reference-docs/T6b Primary/Fundamental References/TW5 Course Rules');
const KML_OUT = path.join(ROOT, 'public/kml/course-rules-tw5.kml');
const JS_OUT = path.join(ROOT, 'src/components/CourseRulesFeaturesTW5.js');

// ---------------------------------------------------------------------------------------
// Reading the packs

function readText(file) {
  const raw = fs.readFileSync(file);
  if (raw[0] === 0xff && raw[1] === 0xfe) return raw.toString('utf16le').replace(/^﻿/, '');
  if (raw[0] === 0x50 && raw[1] === 0x4b) return unzipFirst(raw);
  return raw.toString('utf8');
}

// A KMZ holding one file: its local header, then the deflated doc.kml.
function unzipFirst(buf) {
  const method = buf.readUInt16LE(8);
  const size = buf.readUInt32LE(18);
  const nameLen = buf.readUInt16LE(26);
  const extraLen = buf.readUInt16LE(28);
  const start = 30 + nameLen + extraLen;
  const data = buf.subarray(start, start + size);
  return (method === 0 ? data : zlib.inflateRawSync(data)).toString('utf8');
}

function placemarks(file) {
  const s = readText(path.join(SRC, file));
  const out = {};
  for (const m of s.matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)) {
    const name = (m[1].match(/<name>([\s\S]*?)<\/name>/) || [])[1];
    const coords = (m[1].match(/<coordinates>([\s\S]*?)<\/coordinates>/) || [])[1];
    if (!name || !coords) continue;
    const pts = coords.trim().split(/\s+/).map((p) => p.split(',').slice(0, 2).map(Number));
    out[name.trim()] = pts;
  }
  return out;
}

const CR = placemarks('Whiting_content_pack/layers/Course Rules.kml');
const FIVE = placemarks('VT_WhitingContentPack_APR2023/layers/VT_5LAKES CR.kml');
const CHK = placemarks('VT_WhitingContentPack_APR2023/layers/VT_Chicken Ranch CR.kml');
const JAY = placemarks('VT_WhitingContentPack_APR2023/layers/VT_JAY VR.kml');
const A3 = placemarks('Area 3.kml');
const RWY = placemarks('RWY Entry.kml');
const BARIN = placemarks('Whiting_content_pack/layers/Barin Entry.kml');
const FIELDS = placemarks('KNSE and NOLFs.kml');
const KELLER = placemarks('Keller Road.kmz');
const WP = placemarks('Whiting_content_pack/navdata/user-waypoints.kml');

const pt = (src, name) => {
  if (!src[name]) throw new Error(`No placemark "${name}"`);
  return src[name][0];
};
const line = (src, name, from = 0, to) => {
  if (!src[name]) throw new Error(`No line "${name}"`);
  return src[name].slice(from, to);
};

// ---------------------------------------------------------------------------------------
// Geometry. Points are [lon, lat]; bearings are true, distances nautical miles.

const RAD = Math.PI / 180;
function move([lon, lat], bearing, nm) {
  const d = nm / 60;
  return [lon + (d * Math.sin(bearing * RAD)) / Math.cos(lat * RAD), lat + d * Math.cos(bearing * RAD)];
}
const dist = ([a, b], [c, d]) => Math.hypot((c - a) * Math.cos(((b + d) / 2) * RAD), d - b) * 60;
// From `p` on `bearing` until `dme` NM from the station.
function toDme(p, bearing, station, dme) {
  let q = p;
  for (let i = 0; i < 4000 && dist(q, station) < dme; i += 1) q = move(q, bearing, 0.02);
  return q;
}
const round = (p) => [Number(p[0].toFixed(6)), Number(p[1].toFixed(6))];

// The CIFP's DDMMSSss / DDDMMSSss.
function dms(s) {
  const ns = s[0] === 'N' || s[0] === 'S';
  const d = Number(s.slice(1, ns ? 3 : 4));
  const r = s.slice(ns ? 3 : 4);
  const v = d + Number(r.slice(0, 2)) / 60 + Number(r.slice(2)) / 360000;
  return s[0] === 'S' || s[0] === 'W' ? -v : v;
}
const fix = (lat, lon) => [dms(lon), dms(lat)];

// FAA CIFP cycle 2612 (_reference-docs/T44C Advanced/plates/cifp/): runway thresholds, magnetic
// bearings and each field's variation (east positive).
const NSE_TACAN = fix('N30432642', 'W087010500');
const RUNWAYS = {
  KNSE: { vari: -2, rw: {
    '05': [fix('N30425470', 'W087015868'), 49.0], '14': [fix('N30434864', 'W087014201'), 139.0],
    '23': [fix('N30433514', 'W087010830'), 229.0], '32': [fix('N30430512', 'W087005521'), 319.0] } },
  KNBJ: { vari: 1, rw: {
    '09': [fix('N30231908', 'W087382950'), 89.8], '15': [fix('N30235315', 'W087380020'), 149.8],
    '27': [fix('N30231835', 'W087373242'), 269.8], '33': [fix('N30230995', 'W087373235'), 329.8] } },
  KNFD: { vari: 1, rw: {
    '05': [fix('N30302105', 'W087390493'), 44.4], '11': [fix('N30302527', 'W087391091'), 104.4],
    '23': [fix('N30304881', 'W087383236'), 224.5], '29': [fix('N30301474', 'W087382684'), 284.4] } },
  K12J: { vari: -1, rw: {
    '06': [fix('N31025991', 'W087043282'), 64.0], '12': [fix('N31030572', 'W087042258'), 121.0],
    '24': [fix('N31032307', 'W087034027'), 244.0], '30': [fix('N31024107', 'W087033273'), 301.0] } },
  KGZH: { vari: -3, rw: {
    '01': [fix('N31242348', 'W087025197'), 8.0], '10': [fix('N31250390', 'W087025135'), 103.0],
    '19': [fix('N31251282', 'W087024659'), 188.0], '28': [fix('N31245572', 'W087015440'), 283.0] } },
};
const OPPOSITE = { '05': '23', 23: '05', 14: '32', 32: '14', '09': '27', 27: '09', 15: '33', 33: '15', 11: '29', 29: '11',
  '06': '24', 24: '06', 12: '30', 30: '12', '01': '19', 19: '01', 10: '28', 28: '10' };
const thr = (field, rw) => RUNWAYS[field].rw[rw][0];
const trueOf = (field, mag) => (mag + RUNWAYS[field].vari + 360) % 360;
const runwayTrue = (field, rw) => trueOf(field, RUNWAYS[field].rw[rw][1]);

// The bearing (true) from a to b, and the turn from heading `h` onto a course direct to
// `target`, flown at `radius` NM: right (+1), left (-1), or the shorter way (0). Points along
// the arc, 10 degrees apart; the caller adds the target.
const bearing = ([a, b], [c, d]) => (Math.atan2((c - a) * Math.cos(((b + d) / 2) * RAD), d - b) / RAD + 360) % 360;
function turnInto(p, h, target, radius, dir = 0) {
  const pts = [];
  const step = 10;
  const chord = 2 * radius * Math.sin((step / 2) * RAD);
  const off = (q, hh) => (((bearing(q, target) - hh) % 360) + 360) % 360;
  let q = p;
  let hh = h;
  const d = dir || (off(q, hh) <= 180 ? 1 : -1);
  for (let i = 0; i < 36; i += 1) {
    const o = off(q, hh);
    if ((d > 0 ? o : 360 - o) < step || (d > 0 ? o : 360 - o) > 360 - step) break;
    q = move(q, hh + (d * step) / 2, chord);
    hh = (hh + d * step + 360) % 360;
    pts.push(q);
  }
  return pts;
}

// Chaikin's corner cutting, `n` times; the ends stay where they are.
function smooth(pts, n = 2) {
  let s = pts;
  for (let k = 0; k < n; k += 1) {
    const out = [s[0]];
    for (let i = 0; i < s.length - 1; i += 1) {
      const [a, b] = [s[i], s[i + 1]];
      if (i > 0) out.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
      if (i < s.length - 2) out.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    out.push(s[s.length - 1]);
    s = out;
  }
  return s;
}

// What the packs do not carry, traced from the FWOP's figures and laid over OpenStreetMap's
// roads and shores (tools/courserules-tw5-traces.json says how each was read).
const TRACES = JSON.parse(fs.readFileSync(path.join(__dirname, 'courserules-tw5-traces.json'), 'utf8'));

// ---------------------------------------------------------------------------------------
// KNSE departures (§6.8.1, Figs. 6-5 and 6-6), drawn as the figures draw them: over the
// upwind numbers, the shorter turn to the climb-out heading; the turn on course leaving
// 4,200' MSL (placed 6 NM out: the climb begins clear of the pattern at about 1.5 DME, 180
// KIAS); then a standard-rate turn onto the area's heading to its VFR termination point.
// Each area's two climb-outs meet at one point there, as the figures draw them. Area 3 is
// vectored ("180° when cleared"): off 010 the figure turns right, east of the field, off 340
// left, west of it.

const CLIMB_OUT = { '05': 10, 14: 10, 23: 340, 32: 340 };
const PAIR = { '05': ['05', '14'], 14: ['05', '14'], 23: ['23', '32'], 32: ['23', '32'] };
const ON_COURSE_NM = 6;
function onCourse(rw) {
  const [a, b] = PAIR[rw].map((r) => thr('KNSE', OPPOSITE[r]));
  return move([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], trueOf('KNSE', CLIMB_OUT[rw]), ON_COURSE_NM);
}
// From midway between the two turn points, on the area's heading to its DME.
const AREA_HEADING = { area1: 270, fox: 295, north: 360, area3: 180 };
const AREA_DME = { area1: 24, fox: 17, north: 12, area3: 10 };
function areaEnd(area) {
  const [a, b] = [onCourse('05'), onCourse('23')];
  return toDme([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], trueOf('KNSE', AREA_HEADING[area]), NSE_TACAN, AREA_DME[area]);
}
function departure(rw, area) {
  const up = thr('KNSE', OPPOSITE[rw]);
  const t = onCourse(rw);
  const climb = trueOf('KNSE', CLIMB_OUT[rw]);
  const toT = turnInto(up, runwayTrue('KNSE', rw), t, 0.5);
  const dir = area === 'area3' ? (CLIMB_OUT[rw] === 10 ? 1 : -1) : 0;
  const end = areaEnd(area);
  return [thr('KNSE', rw), up, ...toT, t, ...turnInto(t, climb, end, 1, dir), end];
}

// ---------------------------------------------------------------------------------------
// Area 1 NOLF exits (§8.9.1 h, §8.9.2 h), drawn: Fig. 8-7's tracks, traced and smoothed. Off
// the runway, round to west of HWY 59, north past Silverhill, east north of HWY 90, then to
// Chicken Ranch. The trace near each field is the figure's runway symbol, so it starts at the
// departure end instead.

const SILVERHILL = [-87.7511, 30.5452];
const TURN_TO_CR = pt(CHK, 'Turn to Chicken Ranch');
const CHICKEN_RANCH = pt(CR, 'Chicken Ranch');
const EXITS = TRACES.fig8_7.routes;

function nolfExit(field, key, rw) {
  const trace = EXITS[key];
  const ref = trace[0];
  const end = thr(field, OPPOSITE[rw]);
  let body = trace.filter((p) => dist(p, ref) > 0.6 && dist(p, end) > 0.4);
  // Each joins the trunk at its first point, or (KNFD 29) further up it.
  const last = body[body.length - 1];
  const trunk = EXITS.trunk;
  const at = trunk.findIndex((p) => p[1] > last[1] + 0.002);
  if (dist(last, trunk[0]) < 0.2) body = body.slice(0, -1);
  const rest = dist(last, trunk[0]) < 0.2 ? trunk : trunk.slice(at);
  return [thr(field, rw), ...smooth([end, ...body, ...rest], 3)];
}
const barinExit = (rw) => nolfExit('KNBJ', `knbj${rw}`, rw);
const summerdaleExit = (rw) => nolfExit('KNFD', `knfd${rw}`, rw);

// The 4 NM initial (§8.3.1), on the extended centerline.
function initial(field, rw) {
  const t = thr(field, rw);
  return [move(t, (runwayTrue(field, rw) + 180) % 360, 4), t];
}

// ---------------------------------------------------------------------------------------
// The placemarks, in map order. A folder's placemarks are written before its subfolders, as the
// page reads them. `key` names a placemark for the graph and for the words.

const KNSE_F = '(KNSE) NAS Whiting Field North';
const KNBJ_F = '(KNBJ) NOLF Barin';
const KNFD_F = '(KNFD) NOLF Summerdale';
const K12J_F = '(K12J) NOLF Brewton';
const KGZH_F = '(KGZH) NOLF Evergreen';

const P = [];
const add = (key, folder, name, geom, more = {}) => P.push({ key, folder, name, geom, ...more });
const point = (p) => ({ point: p });
const path_ = (pts) => ({ line: pts });

// KNSE
add('knse', [KNSE_F], 'KNSE', point(pt(FIELDS, 'KNSE')));
const DEP_AREAS = [
  ['area1', 'Area 1 Departures', 'CDUBB (NSE 24 DME)', 'cdubb'],
  ['fox', 'Fox Area Departures', 'HWY 29 (NSE 17 DME)', 'hwy29dme'],
  ['north', 'Area 2 Departures', 'HWY 4 (NSE 12 DME)', 'hwy4dme'],
  ['area3', 'Area 3 Departures', 'I-10 (NSE 10 DME)', 'i10dme'],
];
for (const [area, folder, endName, endKey] of DEP_AREAS) {
  const first = departure('05', area);
  add(endKey, [KNSE_F, folder], endName, point(first[first.length - 1]), { drawn: true });
  for (const rw of ['05', '14', '23', '32']) {
    add(`dep-${area}-${rw}`, [KNSE_F, folder], rw, path_(departure(rw, area)), { drawn: true });
  }
}

// Recoveries. The 2024 lines run on to the runways; each is cut at Point Waldo or Point Easy.
const A1 = [KNSE_F, 'Area 1 Arrivals'];
add('chicken-ranch', A1, 'Chicken Ranch', point(CHICKEN_RANCH));
add('hwy29', A1, 'HWY 29 (retention ponds)', point(pt(CR, 'Hwy 29')));
add('molino', A1, 'Molino (triangle of trees)', point(pt(CR, 'Molino (triangle of trees)')));
add('chumuckla', A1, 'Chumuckla', point(pt(CR, 'Chumuckla')));
add('nugget', A1, 'Point Nugget', point(pt(CR, 'Pt. Nugget')));
add('rec-a1-waldo', A1, 'Chicken Ranch to Waldo', path_([TURN_TO_CR, ...line(CR, 'Chicken Ranch to Waldo')]));
add('rec-a1-easy', A1, 'Chicken Ranch to Easy', path_([TURN_TO_CR, ...line(CR, 'Chicken Ranch to Easy')]));

const JY = [KNSE_F, 'North Arrivals (Point Jay)'];
add('hwy113', JY, 'HWY 113', point(pt(CR, 'Hwy 113')));
add('t-intersection', JY, 'T Intersection (HWY 113 and HWY 31)', point(pt(CR, 'T-Intersection')));
add('jay', JY, 'Point Jay', point(pt(CR, 'Pt. Jay')));
add('rec-jay-waldo', JY, 'Jay to Waldo', path_(line(CR, 'Jay to Waldo', 0, 5)));
add('rec-jay-easy', JY, 'Jay to Easy', path_(line(CR, 'Jay to Easy', 0, 6)));

const CB = [KNSE_F, 'North Arrivals (Conecuh River Bridge)'];
add('five-lakes', CB, '5 Lakes Field', point(pt(CR, '5 Lakes Field')));
add('powerline', CB, 'Southern power-line slash', point(pt(CR, 'Southern Pwr Line Slash')));
add('crb', CB, 'Conecuh River Bridge', point(pt(CR, 'Con Rvr Brdg')));
add('munson', CB, 'Munson', point(pt(WP, 'MUNSON')));
add('hwy191-bend', CB, 'HWY 191 bend', point(pt(CR, 'Hwy191')));
add('hwy191-reenter', CB, 'Re-entering HWY 191', point(pt(CR, 'Hwy 191')));
add('rec-crb-waldo', CB, 'Conecuh River Bridge to Waldo', path_(line(CR, '5 Lakes to Waldo', 0, 5)));
add('rec-crb-easy', CB, 'Conecuh River Bridge to Easy', path_(line(CR, '5 Lakes to Easy', 0, 7)));

// Area 3.kml is one line out to Waldo and back to Sweet, then on to Easy.
const a3 = A3['Line 9'];
const waldoAt = a3.findIndex((p) => dist(p, pt(WP, 'WALDO')) < 0.3);
const A3F = [KNSE_F, 'Area 3 Arrivals'];
add('garcon', A3F, 'Garcon Point', point(pt(A3, 'Garcon Point')));
add('sweet', A3F, 'Point Sweet', point(pt(WP, 'SWEET')));
add('spencer', A3F, 'NOLF Spencer', point(pt(A3, 'NOLF Spencer')));
add('pace', A3F, 'NOLF Pace', point(pt(A3, 'NOLF Pace')));
add('hwy182', A3F, 'HWY 182', point(pt(A3, 'HWY182')));
add('peter-prince', A3F, 'Peter Prince Airport', point(pt(A3, 'Peter Prince')));
add('harold', A3F, 'NOLF Harold', point(pt(A3, 'NOLF Harold')));
add('deaton', A3F, 'Deaton Bridge', point(pt(A3, 'Deaton Bridge')));
add('mile-square', A3F, 'Mile Square Field', point(pt(A3, 'Mile Square Field')));
add('rec-a3-waldo', A3F, 'Sweet to Waldo', path_(a3.slice(0, waldoAt + 1)));
add('rec-a3-easy', A3F, 'Sweet to Easy', path_([...a3.slice(0, 2), ...a3.slice(a3.length - 5)]));

// Runway entries from Points Waldo and Easy (§6.13, §6.14, Figs. 6-11 and 6-12).
const WF = [KNSE_F, 'Point Waldo Arrivals'];
add('waldo', WF, 'Point Waldo', point(pt(CR, 'Pt. Waldo')));
add('entry-05', WF, '05', path_(line(RWY, '05')));
add('entry-14', WF, '14', path_(line(RWY, 'Line 1')));
const EF = [KNSE_F, 'Point Easy Arrivals'];
add('easy', EF, 'Point Easy', point(pt(CR, 'Pt. Easy')));
add('entry-23', EF, '23', path_(line(RWY, 'Line 3')));
add('entry-32', EF, '32', path_(line(RWY, 'Line 4')));

// Barin (§8.9.1)
add('knbj', [KNBJ_F], 'KNBJ', point(pt(FIELDS, 'KNBJ')));
const BA = [KNBJ_F, 'Arrivals'];
const ELBERTA = BARIN['Barin 27 Entry'][1];
add('weeks', BA, 'Weeks Bay', point(pt(BARIN, 'Weeks Bay')));
add('summerdale-bend', BA, 'Bend in HWY 59 (Summerdale)', point(pt(BARIN, 'North Entry Point')));
add('elberta', BA, 'Elberta', point(ELBERTA));
add('wolf', BA, 'NOLF Wolf', point(pt(BARIN, 'NOLF Wolf')));
add('barin-in-09', BA, '09', path_(line(BARIN, 'Barin 09 Entry')));
add('barin-in-15', BA, '15', path_(line(BARIN, 'Barin 15 Entry')));
add('barin-in-27', BA, '27', path_(line(BARIN, 'Barin 27 Entry')));
add('barin-in-33', BA, '33', path_([pt(BARIN, 'North Entry Point'), ELBERTA, ...line(BARIN, 'Barin 33 Entry')]));
const BD = [KNBJ_F, 'Departures'];
add('keller', BD, 'Keller Road', path_(KELLER['Keller Road']));
add('silverhill', BD, 'Silverhill', point(SILVERHILL), { drawn: true });
for (const rw of ['09', '15', '27', '33']) add(`barin-out-${rw}`, BD, rw, path_(barinExit(rw)), { drawn: true });

// Summerdale (§8.9.2): ELP only in, so departures only.
add('knfd', [KNFD_F], 'KNFD', point(pt(FIELDS, 'KNFD')));
for (const rw of ['05', '11', '23', '29']) {
  add(`knfd-out-${rw}`, [KNFD_F, 'Departures'], rw, path_(summerdaleExit(rw)), { drawn: true });
}

// Brewton and Evergreen (§8.10): the 4 NM initials.
add('k12j', [K12J_F], 'K12J', point(pt(FIELDS, '12J')));
for (const rw of ['06', '12', '24', '30']) add(`k12j-in-${rw}`, [K12J_F, 'Arrivals'], rw, path_(initial('K12J', rw)), { drawn: true });
add('kgzh', [KGZH_F], 'KGZH', point(pt(FIELDS, 'KGZH')));
for (const rw of ['01', '10', '19', '28']) add(`kgzh-in-${rw}`, [KGZH_F, 'Arrivals'], rw, path_(initial('KGZH', rw)), { drawn: true });

// ---------------------------------------------------------------------------------------
// Working areas (FWOP Ch. 7), after everything above so that no id moves. Blocks are
// polygons; reference and section lines are lines. `about` becomes the popup's subtitle.

const WA = 'Working Areas';
const area = (key, sub, name, ring, about, more = {}) => add(key, [WA, sub], name, { polygon: ring }, { about, ...more });
const ref = (key, sub, name, pts, about, more = {}) => add(key, [WA, sub], name, path_(pts), { about, ...more });

// The part of `poly` on the side of the line a-b (extended) where `keep` is.
function clip(poly, a, b, keep) {
  const side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const want = Math.sign(side(keep));
  const out = [];
  for (let i = 0; i < poly.length; i += 1) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const [sp, sq] = [side(p) * want, side(q) * want];
    if (sp >= 0) out.push(p);
    if ((sp >= 0) !== (sq >= 0)) {
      const t = sp / (sp - sq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out;
}
const clipAll = (poly, cuts) => cuts.reduce((acc, [line_, keep]) => clip(acc, line_[0], line_[line_.length - 1], keep), poly);

// North MOA and the Pelican beneath it (§7.2, §7.3, Fig. 7-4): twelve blocks, from the content
// pack's grid (MOAs.kml). Rows 1 to 4 north to south, columns A to C west to east. Area Fox is
// under the A column (§7.7).
const NMOA = [
  // west edge, A|B, B|C, east edge, at each row line from the top
  [[-87.3, 31.417], [-87.117, 31.456], [-86.912, 31.499], [-86.75, 31.534]],
  [[-87.401, 31.288], [-87.171, 31.315], [-86.957, 31.341], [-86.75, 31.365]],
  [[-87.508, 31.151], [-87.225, 31.171], [-86.999, 31.187], [-86.781, 31.203]],
  [[-87.625, 31.002], [-87.337, 31.019], [-87.104, 31.033], [-86.905, 31.045]],
  [[-87.683, 30.847], [-87.451, 30.863], [-87.209, 30.88], [-87.025, 30.892]],
];
const FOX = { 1: 'Fox North, 3,000\' to 5,000\' MSL', 2: 'Fox North, 1,000\' to 5,000\' MSL',
  3: 'Fox South, 1,000\' to 5,000\' MSL', 4: 'Fox South, 3,000\' to 5,000\' MSL' };
for (let r = 0; r < 4; r += 1) {
  for (let c = 0; c < 3; c += 1) {
    const ring = [NMOA[r][c], NMOA[r][c + 1]];
    if (c === 2 && r === 1) ring.push([-86.75, 31.243]);
    ring.push(NMOA[r + 1][c + 1], NMOA[r + 1][c]);
    if (c === 0 && r === 3) ring.push([-87.658, 30.959]);
    const block = `${r + 1}${'ABC'[c]}`;
    const notes = ['Pelican 6,000\' to 11,000\' MSL', 'North MOA 12,000\' to 17,500\' MSL'];
    if (block === '1B' || block === '4C') notes[0] += ' (ingress and egress, not training)';
    if (c === 0) notes.push(FOX[r + 1]);
    area(`pelican-${block.toLowerCase()}`, 'Pelican and North MOA', c === 0 ? `${block} (Fox ${r < 2 ? 'North' : 'South'})` : block, ring, notes.join('; '));
  }
}

// South MOA, Gator Area (§7.4, Fig. 7-5): the figure's outer boundary, the pack's block lines.
// Columns A to D west to east (the A line is A's east side), rows 1 to 3 north to south; 3A is
// not a block. Wahoo (§7.5, Fig. 7-6) lies under rows 1 to 3 of columns A and B, its 3A cut
// clear of the TRADR-TEEZY corridor.
const G = TRACES.fig7_5;
const MOA_LINE = {
  1: [[-87.915, 30.537], [-87.103, 30.589]], 2: [[-87.964, 30.386], [-87.099, 30.436]],
  A: [[-87.703, 30.249], [-87.705, 30.692]], B: [[-87.506, 30.287], [-87.508, 30.703]],
  C: [[-87.296, 30.323], [-87.301, 30.714]], D: [[-87.097, 30.341], [-87.104, 30.726]],
};
// A point on the side of a line to keep: far north, south, east or west of the blocks.
const [N, S, E_, W_] = [[-87.5, 32], [-87.5, 29], [-85, 30.5], [-90, 30.5]];
function block(outer, row, col, cols) {
  const i = cols.indexOf(col);
  const cuts = [];
  if (row === 1) cuts.push([MOA_LINE[1], N]);
  if (row === 2) cuts.push([MOA_LINE[1], S], [MOA_LINE[2], N]);
  if (row === 3) cuts.push([MOA_LINE[2], S]);
  if (i > 0) cuts.push([MOA_LINE[cols[i - 1]], E_]);
  cuts.push([MOA_LINE[col], W_]);
  return clipAll(outer, cuts);
}
const gator = [...G.north, ...[...G.south].reverse(), ...[...G.west].reverse().slice(1, -1)];
for (const row of [1, 2, 3]) {
  for (const col of ['A', 'B', 'C', 'D']) {
    if (row === 3 && col === 'A') continue;
    area(`gator-${row}${col.toLowerCase()}`, 'Gator (South MOA)', `${row}${col}`, block(gator, row, col, ['A', 'B', 'C', 'D']),
      'Gator Area 11,000\' to 23,000\' MSL');
  }
}
const W = TRACES.fig7_6;
const wahoo = [...W.north, ...[...W.south].reverse(), ...[...W.west].reverse().slice(1, -1)];
for (const row of [1, 2, 3]) {
  for (const col of ['A', 'B']) {
    area(`wahoo-${row}${col.toLowerCase()}`, 'Wahoo', `${row}${col}`, block(wahoo, row, col, ['A', 'B']),
      `Wahoo 6,000' to 9,500' MSL${row < 3 && col === 'A' ? '; TRAWING SIX priority' : ''}`);
  }
}

// Alert Area 292's areas (Fig. 7-1).
const A292 = {
  '1W': 'Area 1W, surface to 6,000\' MSL', '1E': 'Area 1E, surface to 11,000\' MSL',
  3: 'Area 3, surface to 9,500\' MSL', '1H': 'Area 1H', '2H': 'Area 2H', '2F': 'Area 2F', '2T': 'Area 2T', '3H': 'Area 3H',
};
for (const [name, ring] of Object.entries(TRACES.fig7_1.areas)) {
  area(`a292-${name.toLowerCase()}`, 'Alert Area 292', `Area ${name}`, ring, A292[name], { drawn: true });
}

// Area 1 reference lines (§7.6.1, Fig. 7-8) and Area 3 section lines (§7.8.1, Fig. 7-10).
for (const [name, pts] of Object.entries(TRACES.fig7_8.lines)) {
  ref(`a1-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, 'Area 1 Reference Lines', name, pts, 'Area 1 reference line');
}
for (const [name, pts] of Object.entries(TRACES.fig7_10.lines)) {
  ref(`a3-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, 'Area 3 Section Lines', name, pts, 'Area 3 section line',
    name === 'Choctaw' ? { drawn: true } : {});
}

// The Eastern Spin Area (§7.8.4, Fig. 7-11): the Midway Antenna to the east edge of NOLF Holley,
// 3 to 6 NM off Santa Rosa Island.
{
  const { westLon, eastLon } = TRACES.fig7_11;
  const beach = TRACES.fig7_10.lines.Beach;
  const shoreAt = (lon) => {
    for (let i = 0; i < beach.length - 1; i += 1) {
      const [a, b] = [beach[i], beach[i + 1]];
      if ((a[0] - lon) * (b[0] - lon) <= 0) return [lon, a[1] + ((lon - a[0]) / (b[0] - a[0])) * (b[1] - a[1])];
    }
    throw new Error(`No shore at ${lon}`);
  };
  const along = [shoreAt(westLon), ...beach.filter((p) => p[0] > westLon && p[0] < eastLon), shoreAt(eastLon)];
  const off = (nm) => along.map((p) => move(p, 180, nm));
  area('eastern-spin', 'Eastern Spin Area', 'Eastern Spin Area', [...off(3), ...off(6).reverse()],
    'Eastern Spin Area, 5,500\' AGL to 17,500\' MSL', { drawn: true });
}

// Egret and Flounder (§7.9, Figs. 7-12 and 7-13), and the entry along the power lines north of ROMEK.
const E = TRACES.fig7_12;
area('egret-north', 'Egret and Flounder', 'Egret North / Flounder North', E.areas['Egret North'],
  'Egret North 6,000\' to 11,000\' MSL; Flounder 4 North 4,500\' and 3 North 3,500\' MSL', { drawn: true });
area('egret-south', 'Egret and Flounder', 'Egret South / Flounder South', E.areas['Egret South'],
  'Egret South 6,000\' to 9,500\' MSL; Flounder 4 South 4,500\' and 3 South 3,500\' MSL', { drawn: true });
ref('egret-entry', 'Egret and Flounder', 'Entry (power lines north of ROMEK)', E.lines['Egret entry'],
  'Egret and Flounder entry', { drawn: true });

// ---------------------------------------------------------------------------------------
// Airspace, Sherman and Choctaw, after the working areas, each in a top folder of its own:
// a placemark added to a folder above would move every id after it.

const circle = (c, nm, n = 72) => Array.from({ length: n }, (_, i) => move(c, (i * 360) / n, nm));
const AS = 'Airspace';
const air = (key, sub, name, geom, about, more = {}) => add(key, [AS, sub], name, geom, { about, ...more });

// Whiting's Class C (§5.1, §5.2), centred on the field's published position.
const NSE_ARP = fix('N30432600', 'W087011900');
air('class-c-surface', 'Class C', 'Class C surface area', { polygon: circle(NSE_ARP, 5) },
  'Class C, 5 NM, surface to 4,200\' MSL');
air('class-c-outer', 'Class C', 'Class C outer ring', { polygon: circle(NSE_ARP, 10), hole: circle(NSE_ARP, 5) },
  'Class C, 5 to 10 NM, 1,400\' to 4,200\' MSL');

// The North Field/South Field dividing line (§5.3, Fig. 5-2).
air('langley-road', 'Field Limits', 'Langley Road (North/South Field dividing line)', path_(TRACES.fig5_2.line),
  'Stay north unless cleared for South Field Penetration');

// Controlled ejection areas (§10.11): 2 NM round each point, and the VMC way to each.
const KNFJ = pt(FIELDS, 'KNFJ');
const ATMORE = fix('N31005810', 'W087264830'); // CIFP, 0R1
const { EJECW, EJECL } = TRACES.ch10;
air('ejec-water', 'Controlled Ejection Areas', 'Controlled Ejection Area (over water, EJECW)', { polygon: circle(EJECW, 2) },
  'Over water: eject no higher than 2,000\' MSL');
air('ejec-land', 'Controlled Ejection Areas', 'Controlled Ejection Area (over land, EJECL)', { polygon: circle(EJECL, 2) },
  'Over land: eject no higher than 4,000\' MSL');
air('ejec-water-route', 'Controlled Ejection Areas', 'Choctaw to EJECW (heading 230)', path_([KNFJ, EJECW]),
  'Overfly Choctaw, then heading 230');
air('ejec-land-route', 'Controlled Ejection Areas', 'Atmore to EJECL (heading 180)', path_([ATMORE, EJECL]),
  'Overfly Atmore, then heading 180');

// NAS Pensacola arrival course rules (§14.12, Fig. 14-2): from Jack Edwards to each IAF, its
// fixes from the NPA TACAN, then to the duty runway and the break over it.
const NPA = fix('N30212859', 'W087185941');
const NPA_VAR = -3; // the CIFP's W003
const npa = (radial, dme) => move(NPA, (radial + NPA_VAR + 360) % 360, dme);
const KNPA_RW = {
  '07': [fix('N30210279', 'W087194480'), fix('N30205636', 'W087194185')],
  25: [fix('N30212559', 'W087181698'), fix('N30213203', 'W087181993')],
  '01': [fix('N30203127', 'W087191766')],
  19: [fix('N30214149', 'W087190882')],
};
const mid = (ps) => [ps.reduce((s, p) => s + p[0], 0) / ps.length, ps.reduce((s, p) => s + p[1], 0) / ps.length];
const KNPA_OPP = { '07': '25', 25: '07', '01': '19', 19: '01' };
const landing = (rw) => [mid(KNPA_RW[rw]), mid([...KNPA_RW[rw], ...KNPA_RW[KNPA_OPP[rw]]])];
const KJKA = fix('N30172270', 'W087401840');
const PERDIDO_PASS = [-87.5577, 30.2785];
const FERGUSON = [-87.3494, 30.3986];
const POINT = { golf: npa(254, 7), long: npa(180, 6), pickens: npa(104, 7), bronson: npa(288, 5) };
const NF = '(KNPA) NAS Pensacola';
const NA = [NF, 'Arrivals'];
add('knpa', [NF], 'KNPA', point(fix('N30211178', 'W087190470')));
add('kjka', NA, 'Jack Edwards (KJKA)', point(KJKA));
add('npa-wolf', NA, 'Wolf Field', point(pt(BARIN, 'NOLF Wolf')));
add('perdido-pass', NA, 'Perdido Pass', point(PERDIDO_PASS));
add('point-golf', NA, 'Point Golf (NPA 254/7)', point(POINT.golf));
add('point-long', NA, 'Point Long (NPA 180/6)', point(POINT.long));
add('pickens-gate', NA, 'Pickens Gate (NPA 104/7)', point(POINT.pickens));
add('point-bronson', NA, 'Point Bronson (NPA 288/5)', point(POINT.bronson));
add('ferguson', NA, 'Ferguson', point(FERGUSON));
add('npa-in-07', NA, '07', path_([KJKA, pt(BARIN, 'NOLF Wolf'), POINT.golf, ...landing('07')]), { drawn: true });
add('npa-in-25', NA, '25', path_([KJKA, PERDIDO_PASS, POINT.long, POINT.pickens, ...landing(25)]), { drawn: true });
add('npa-in-19', NA, '19', path_([KJKA, POINT.bronson, FERGUSON, ...landing(19)]), { drawn: true });
add('npa-in-01', NA, '01', path_([KJKA, PERDIDO_PASS, POINT.long, ...landing('01')]), { drawn: true });

// Choctaw (§8.11.1): emergencies only for T-6Bs.
add('knfj', ['(KNFJ) NOLF Choctaw'], 'KNFJ', point(KNFJ));

// ---------------------------------------------------------------------------------------
// Traffic patterns, in a top folder of their own after the rest. The side is the FWOP's: North
// Field's are drawn north of the runways, away from the tower and South Field (§6.15, §10.5,
// Figs. 6-11 and 6-12); the manned NOLFs' are left traffic (§8.1.b), one per runway; Sherman's
// are right traffic to 07 and 01, left to 25 and 19 (§14.12), so south of 7/25 and east of 1/19,
// drawn on the south runway, 7R/25L. The FWOP gives no pattern size. The FAM FTI (§602, p. 6-6)
// flies the downwind 3/4 to 1 wingtip distance out, set so the turn to final takes about 25-30°
// of bank: at 120 KIAS and 30° that is a 0.33 NM radius; the user set 0.7 NM abeam. The
// crosswind turn starts 1,350 ft past the departure end and the approach turn rolls out 1,350 ft
// before the threshold (the user's, 2026-12-15).

function patternLoop(T, U, side, abeam = 0.7, past = 1350 / 6076.12) {
  const h = bearing(T, U);
  const r = abeam / 2;
  const arc = (c, from) => Array.from({ length: 19 }, (_, k) => move(c, (from + side * k * 10 + 720) % 360, r));
  const up = move(U, h, past);
  const down = move(T, (h + 180) % 360, past);
  return [mid([T, U]),
    ...arc(move(up, (h + side * 90 + 360) % 360, r), (h + side * 90 + 180 + 360) % 360),
    ...arc(move(down, (h + side * 90 + 360) % 360, r), (h + side * 90 + 360) % 360),
    T];
}
const TP = 'Traffic Patterns';
const pattern = (key, field, name, pts) => add(key, [TP, field], name, path_(pts), { drawn: true });
pattern('tp-knse-05', KNSE_F, '05/23', patternLoop(thr('KNSE', '05'), thr('KNSE', '23'), -1));
pattern('tp-knse-14', KNSE_F, '14/32', patternLoop(thr('KNSE', '14'), thr('KNSE', '32'), -1));
const NOLF_PATTERNS = { KNBJ: [KNBJ_F, ['09', '15', '27', '33']], KNFD: [KNFD_F, ['05', '11', '23', '29']],
  K12J: [K12J_F, ['06', '12', '24', '30']], KGZH: [KGZH_F, ['01', '10', '19', '28']] };
for (const [field, [folder, rws]] of Object.entries(NOLF_PATTERNS)) {
  for (const rw of rws) {
    pattern(`tp-${field.toLowerCase()}-${rw}`, folder, rw, patternLoop(thr(field, rw), thr(field, OPPOSITE[rw]), -1));
  }
}
pattern('tp-knpa-07', NF, '07/25', patternLoop(KNPA_RW['07'][1], KNPA_RW[25][0], 1));
pattern('tp-knpa-01', NF, '01/19', patternLoop(KNPA_RW['01'][0], KNPA_RW[19][0], 1));

// ---------------------------------------------------------------------------------------
// The graph. nextNode: where the Flight Path Builder can go next; dependentNode: the landmarks
// drawn with a leg. Each link is a route the FWOP gives, paragraph beside it.

const KNSE_DEPS = DEP_AREAS.flatMap(([area]) => ['05', '14', '23', '32'].map((rw) => `dep-${area}-${rw}`));
const AREA1_IN = ['rec-a1-waldo', 'rec-a1-easy'];
// Working areas by the departure that reaches them (§7.1 a)
const keysLike = (re) => P.filter((p) => re.test(p.key)).map((p) => p.key);
const AREA_KEYS = {
  area1: keysLike(/^(gator|wahoo|a1)-/),
  fox: keysLike(/^pelican-\da$/),
  north: keysLike(/^pelican-/),
  area3: [...keysLike(/^a3-/), 'eastern-spin'],
};
const GRAPH = {
  knse: { next: KNSE_DEPS }, // §6.8.1
  // §6.8.1 f(3) to (6): each departure ends at its area's termination point, and from there into
  // the area's working blocks and lines (§7.1 a: Area 1 is the South MOA, Wahoo and the Area 1
  // reference lines; Area 2 the North MOA, Pelican and Fox; Area 3 its section lines and the
  // Eastern Spin Area). From any of them, the area's recoveries.
  cdubb: { next: AREA_KEYS.area1 },
  hwy29dme: { next: AREA_KEYS.fox },
  hwy4dme: { next: AREA_KEYS.north },
  i10dme: { next: AREA_KEYS.area3 },
  // §6.11.3 (recovery from Area 1), §8.9 (the Area 1 NOLFs)
  ...Object.fromEntries(AREA_KEYS.area1.map((k) => [k, { next: [...AREA1_IN, 'barin-in-09', 'barin-in-15', 'barin-in-27', 'barin-in-33', 'knfd'] }])),
  // §7.7.4 (formations may intercept Jay course rules)
  ...Object.fromEntries(AREA_KEYS.fox.map((k) => [k, { next: ['rec-jay-waldo', 'rec-jay-easy'] }])),
  // §6.11.4 (recovery from the North), §8.10 (the Pelican NOLFs). Fox's blocks are Pelican's column A,
  // so they take Area 2's recoveries, which include Jay's.
  ...Object.fromEntries(AREA_KEYS.north.map((k) => [k, { next: ['rec-jay-waldo', 'rec-jay-easy', 'rec-crb-waldo', 'rec-crb-easy',
    'k12j-in-06', 'k12j-in-12', 'k12j-in-24', 'k12j-in-30', 'kgzh-in-01', 'kgzh-in-10', 'kgzh-in-19', 'kgzh-in-28'] }])),
  // §6.11.5 (recovery from Area 3)
  ...Object.fromEntries(AREA_KEYS.area3.map((k) => [k, { next: ['rec-a3-waldo', 'rec-a3-easy'] }])),
  'rec-a1-waldo': { next: ['waldo'], deps: ['chicken-ranch', 'hwy29', 'molino', 'chumuckla'] },
  'rec-a1-easy': { next: ['easy'], deps: ['chicken-ranch', 'hwy29', 'molino', 'chumuckla', 'nugget'] },
  'rec-jay-waldo': { next: ['waldo'], deps: ['hwy113', 't-intersection', 'jay'] },
  'rec-jay-easy': { next: ['easy'], deps: ['hwy113', 't-intersection', 'jay', 'nugget'] },
  'rec-crb-waldo': { next: ['waldo'], deps: ['five-lakes', 'powerline', 'crb', 'nugget'] },
  'rec-crb-easy': { next: ['easy'], deps: ['five-lakes', 'powerline', 'crb', 'munson', 'hwy191-bend', 'hwy191-reenter'] },
  'rec-a3-waldo': { next: ['waldo'], deps: ['garcon', 'sweet', 'spencer', 'pace', 'hwy182'] },
  'rec-a3-easy': { next: ['easy'], deps: ['garcon', 'sweet', 'peter-prince', 'harold', 'deaton', 'mile-square'] },
  waldo: { next: ['entry-05', 'entry-14'] }, // §6.13
  easy: { next: ['entry-23', 'entry-32'] }, // §6.14
  'entry-05': { next: ['knse'] },
  'entry-14': { next: ['knse'] },
  'entry-23': { next: ['knse'] },
  'entry-32': { next: ['knse'] },
  // §8.9.1 g (entry), h (departure to Chicken Ranch)
  'barin-in-09': { next: ['knbj'], deps: ['weeks'] },
  'barin-in-15': { next: ['knbj'], deps: ['summerdale-bend'] },
  'barin-in-27': { next: ['knbj'], deps: ['summerdale-bend', 'elberta'] },
  'barin-in-33': { next: ['knbj'], deps: ['summerdale-bend', 'elberta', 'wolf'] },
  knbj: { next: ['barin-out-09', 'barin-out-15', 'barin-out-27', 'barin-out-33'] },
  'barin-out-09': { next: AREA1_IN, deps: ['keller', 'silverhill', 'chicken-ranch'] },
  'barin-out-15': { next: AREA1_IN, deps: ['keller', 'silverhill', 'chicken-ranch'] },
  'barin-out-27': { next: AREA1_IN, deps: ['silverhill', 'chicken-ranch'] },
  'barin-out-33': { next: AREA1_IN, deps: ['silverhill', 'chicken-ranch'] },
  // §8.9.2 g (ELP only, no route in), h (departure to Chicken Ranch)
  knfd: { next: ['knfd-out-05', 'knfd-out-11', 'knfd-out-23', 'knfd-out-29'] },
  ...Object.fromEntries(['05', '11', '23', '29'].map((rw) => [`knfd-out-${rw}`, { next: AREA1_IN, deps: ['silverhill', 'chicken-ranch'] }])),
  // §8.3.1
  ...Object.fromEntries(['06', '12', '24', '30'].map((rw) => [`k12j-in-${rw}`, { next: ['k12j'] }])),
  ...Object.fromEntries(['01', '10', '19', '28'].map((rw) => [`kgzh-in-${rw}`, { next: ['kgzh'] }])),
  // The FWOP gives these fields' departure (§8.6) but no route from them back to North Field.
  k12j: { endNote: 'The FWOP gives no course rules from Brewton back to North Field. Depart per §8.6.' },
  kgzh: { endNote: 'The FWOP gives no course rules from Evergreen back to North Field. Depart per §8.6.' },
  // §14.12: arrivals from the west, from Jack Edwards
  kjka: { next: ['npa-in-07', 'npa-in-25', 'npa-in-19', 'npa-in-01'] },
  'npa-in-07': { next: ['knpa'], deps: ['kjka', 'npa-wolf', 'point-golf'] },
  'npa-in-25': { next: ['knpa'], deps: ['kjka', 'perdido-pass', 'point-long', 'pickens-gate'] },
  'npa-in-19': { next: ['knpa'], deps: ['kjka', 'point-bronson', 'ferguson'] },
  'npa-in-01': { next: ['knpa'], deps: ['kjka', 'perdido-pass', 'point-long'] },
  knpa: { endNote: 'The FWOP gives no course rules from Sherman Field back to North Field.' },
  knfj: { endNote: 'T-6B training at Choctaw is not authorized; it is for emergencies only (§8.11.1).' },
};
// Each departure ends at its area's VFR termination point (§6.8.1 f, g).
for (const [area, , , endKey] of DEP_AREAS) {
  for (const rw of ['05', '14', '23', '32']) GRAPH[`dep-${area}-${rw}`] = { next: [endKey], deps: [endKey] };
}

// ---------------------------------------------------------------------------------------
// Ids, as KmlLayer (TW4CourseRules.js) works them out.

function classify(name, folderPath, isPoint) {
  let category = 'Other';
  let subType = null;
  // TW-5's areas and airspace, by folder; checked first, since "Working" holds "king".
  const wa = folderPath.match(/^(Working Areas|Airspace) > ([^>]+?)( > |$)/);
  if (wa) return { category: wa[1], subType: wa[2] };
  if (/class\s*[a-e]|radius|ejection|stand\s*off/i.test(name)) category = 'Airspace';
  else if (/mustang|foxtrot|king/i.test(name) || /mustang|foxtrot|king/i.test(folderPath)) {
    throw new Error(`"${name}" in "${folderPath}" would be read as a TW-4 working area`);
  } else if (/arrival/i.test(folderPath)) { category = 'Routes'; subType = 'Arrivals'; }
  else if (/departure/i.test(folderPath)) { category = 'Routes'; subType = 'Departures'; }
  else if (/transition/i.test(folderPath)) { category = 'Routes'; subType = 'Transitions'; }
  if (category === 'Other') {
    category = 'Routes';
    subType = 'Traffic Patterns';
    if (isPoint) { category = 'Point'; subType = null; }
  }
  if (isPoint) category = 'Point';
  return { category, subType };
}

function build() {
  // Group into folders, keeping first-seen order, placemarks before subfolders.
  const root = { name: null, items: [], subs: new Map() };
  for (const p of P) {
    let at = root;
    for (const f of p.folder) {
      if (!at.subs.has(f)) at.subs.set(f, { name: f, items: [], subs: new Map() });
      at = at.subs.get(f);
    }
    at.items.push(p);
  }
  const ordered = [];
  const walk = (node, trail) => {
    node.items.forEach((p) => ordered.push({ ...p, folderPath: trail.join(' > ') }));
    node.subs.forEach((sub) => walk(sub, [...trail, sub.name]));
  };
  root.subs.forEach((sub) => walk(sub, [sub.name]));

  const ids = {};
  ordered.forEach((p, i) => {
    const { category, subType } = classify(p.name, p.folderPath, !!p.geom.point);
    p.category = category;
    p.subType = subType;
    p.id = `${category}-${subType || 'default'}-${i}`;
    if (ids[p.key]) throw new Error(`Key ${p.key} twice`);
    ids[p.key] = p.id;
  });
  const idOf = (k) => {
    if (!ids[k]) throw new Error(`No placemark keyed ${k}`);
    return ids[k];
  };
  Object.keys(GRAPH).forEach(idOf);

  const features = {};
  for (const p of ordered) {
    const g = GRAPH[p.key] || {};
    features[p.id] = {
      key: p.key,
      name: p.name,
      parentFolder: p.folder[0],
      folderPath: p.folderPath,
      subCategory: p.subType || 'default',
      category: p.category,
      dependentNode: (g.deps || []).map(idOf),
      nextNode: (g.next || []).map(idOf),
      ...(g.endNote ? { endNote: g.endNote } : {}),
    };
  }

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const coords = (pts) => pts.map((q) => round(q).join(',') + ',0').join(' ');
  const out = ['<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2">',
    '<Document>',
    '<name>TW-5 Primary Course Rules</name>',
    '<!-- Generated by tools/courserules-tw5-map.js. Do not edit: the page keys its words by placemark order. -->'];
  const writeFolder = (node, depth) => {
    const pad = '  '.repeat(depth);
    out.push(`${pad}<Folder><name>${esc(node.name)}</name>`);
    for (const p of node.items) {
      let geom;
      if (p.geom.point) geom = `<Point><coordinates>${coords([p.geom.point])}</coordinates></Point>`;
      else if (p.geom.polygon) {
        const ring = (r) => coords([...r, r[0]]);
        const hole = p.geom.hole ? `<innerBoundaryIs><LinearRing><coordinates>${ring(p.geom.hole)}</coordinates></LinearRing></innerBoundaryIs>` : '';
        geom = `<Polygon><outerBoundaryIs><LinearRing><coordinates>${ring(p.geom.polygon)}</coordinates></LinearRing></outerBoundaryIs>${hole}</Polygon>`;
      } else geom = `<LineString><tessellate>1</tessellate><coordinates>${coords(p.geom.line)}</coordinates></LineString>`;
      const about = p.about ? `<description>${esc(p.about)}</description>` : '';
      out.push(`${pad}  <Placemark><name>${esc(p.name)}</name>${about}${geom}</Placemark>`);
    }
    node.subs.forEach((sub) => writeFolder(sub, depth + 1));
    out.push(`${pad}</Folder>`);
  };
  root.subs.forEach((sub) => writeFolder(sub, 1));
  out.push('</Document>', '</kml>', '');

  const js = `// Generated by tools/courserules-tw5-map.js from the TW-5 content packs and the FWOP; do not edit.
// Rerun the tool to change the map. The TW-5 course rules map's features, in the shape of
// CourseRulesFeatures.js (TW-4's): keyed by the page's feature ids, which come from placemark
// order in public/kml/course-rules-tw5.kml. \`key\` is the tool's own name for a placemark.

export const crFeaturesTW5 = ${JSON.stringify(features, null, 2)};
`;
  return { kml: out.join('\n'), js, ids, features };
}

module.exports = { build };

if (require.main === module) {
  const { kml, js, ids } = build();
  if (process.argv.includes('--check')) {
    const same = (f, s) => fs.existsSync(f) && fs.readFileSync(f, 'utf8') === s;
    if (!same(KML_OUT, kml) || !same(JS_OUT, js)) {
      console.error('The TW-5 course rules map is out of date: run node tools/courserules-tw5-map.js');
      process.exit(1);
    }
    console.log('TW-5 course rules map is current.');
  } else {
    fs.writeFileSync(KML_OUT, kml);
    fs.writeFileSync(JS_OUT, js);
    console.log(`Wrote ${path.relative(ROOT, KML_OUT)} and ${path.relative(ROOT, JS_OUT)}: ${Object.keys(ids).length} placemarks.`);
  }
}
