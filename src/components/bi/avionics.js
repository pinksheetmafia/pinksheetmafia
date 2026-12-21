// The T-44C's PFD controls on the navigation pages, as one state: the PFD's line select keys, the
// DCP's REFS and NAV/BRG menus, its MENU ADV knob and MENU SET button, and the radios (the RTU's
// NAV 1 and NAV 2, active and preset, and the TACAN's channel). Pure (`avReduce`, `avRead`), so
// avionics.test.js pins it; `useAvionics` holds it for a page.
//
// Sources, NAVAIR 01-T44AAC-1: §20.3.1.1.1 (DCP), §20.3.1.1.2 and Fig. 20.3-7 (the keys, FORMAT,
// ET), Figs. 20.3-4 and 20.3-5 (the REFS menu: V speeds on L1 to L4, RA MIN, BARO MIN and VREF on
// R1 to R3), Fig. 20.3-12 (NAV/BRG: the NAV source list on L1, the #1 pointer's on R1, the #2's on
// R3), §20.3.1.3.1 (PFD setup: white is OFF, cyan ON; MENU ADV highlights, MENU SET selects; with
// no menu up MENU ADV scrolls the PRESET NAV source and MENU SET makes it active, as L2 does),
// §20.3.7.1.6 (RTU), §20.3.8 (TACAN). Left out: the radar and terrain menus, the BARO knob, and
// the FMS (listed, greyed, never selected).

import { useReducer } from 'react';
import { CRP_CTX } from './approachModel';
import { bearingIn, receiveIn } from './navdb';
import { isLocFreq, tuneNav, tuneTacan } from './radios';

// The NAV/BRG menu's lists (Fig. 20.3-12), each with the key its first line sits by.
export const NAV_LISTS = {
  source: { key: 'L1', items: ['FMS', 'VOR1', 'VOR2', 'TCN'] },
  brg1: { key: 'R1', items: ['OFF', 'FMS', 'VOR1', 'TCN', 'ADF1'] },
  brg2: { key: 'R3', items: ['OFF', 'FMS', 'VOR2', 'TCN'] },
};
// FMS is selectable only on a page that has the FMS (`fms` in the state); there is no ADF.
const unavailable = (st, id) => id === 'ADF1' || (id === 'FMS' && !st.fms);
const usable = (st, list) => NAV_LISTS[list].items.filter((i) => !unavailable(st, i));
// Every selectable line of the menu in MENU ADV's order: down the left, then down the right.
const navCursor = (st) => ['source', 'brg1', 'brg2'].flatMap((list) => usable(st, list).map((id) => ({ list, id })));
const presets = (st) => (st.fms ? ['FMS', 'VOR1', 'VOR2', 'TCN'] : ['VOR1', 'VOR2', 'TCN']);

// The REFS menu's values: their keys (Figs. 20.3-4 and 20.3-5), a click of the knob, and the value
// each holds until set, on (cyan) or not.
export const REFS = [
  { id: 'VT', key: 'L1', step: 1, first: 102, on: true, label: 'VT' },
  { id: 'V2', key: 'L2', step: 1, first: 102, label: 'V2' },
  { id: 'VR', key: 'L3', step: 1, first: 91, on: true, label: 'VR' },
  { id: 'V1', key: 'L4', step: 1, first: 91, label: 'V1' },
  { id: 'RA', key: 'R1', step: 10, first: 500, label: 'RA MIN' },
  { id: 'BARO', key: 'R2', step: 10, first: 520, on: true, label: 'BARO MIN' },
  { id: 'VREF', key: 'R3', step: 1, first: 110, on: true, label: 'VREF' },
];
const refByKey = (key) => REFS.find((r) => r.key === key);
const cycle = (list, cur, by = 1) => {
  const n = list.indexOf(cur);
  return list[(n + by + list.length * 2) % list.length];
};

export const avInit = (o = {}) => {
  const st = {
    nav1: { active: '115.50', preset: '111.30' },
    nav2: { active: '115.50', preset: '111.30' },
    tacan: '87X',
    rtu: 1,
    source: 'VOR1',
    preset: null,
    brg1: 'VOR1',
    brg2: 'OFF',
    menu: null,
    cursor: 0,
    edit: null,
    format: 'rose',
    range: 10,
    tfc: true, // TFC on (cyan), as on the poster; R3 toggles it. There is no traffic.
    refs: Object.fromEntries(REFS.map((r) => [r.id, { v: r.first, on: !!r.on }])),
    et: { mode: 'off', base: 0, acc: 0 },
    ...o,
  };
  if (o.baroMin != null) st.refs = { ...st.refs, BARO: { v: o.baroMin, on: true } };
  if (!st.preset) st.preset = st.source === 'VOR2' ? 'VOR1' : 'VOR2';
  return st;
};

// A REFS value turned on to be set (flashing): RA and BARO minimums are one or the other.
function editRef(st, id) {
  const r = REFS.find((x) => x.id === id);
  const refs = { ...st.refs, [id]: { v: st.refs[id].v ?? r.first, on: true } };
  if (id === 'RA' && refs.BARO.on) refs.BARO = { ...refs.BARO, on: false };
  if (id === 'BARO' && refs.RA.on) refs.RA = { ...refs.RA, on: false };
  return { ...st, refs, edit: id, cursor: REFS.indexOf(r) };
}

export function avReduce(st, a) {
  switch (a.type) {
    case 'reset': return avInit(a.init);
    case 'key': {
      if (st.menu === 'refs') {
        // A value's key: off, it turns on and flashes to be set; flashing, it stops (set); on and
        // steady, it turns off (§20.3.1.3.1 step 6, Fig. 20.3-5 items 11 and 12).
        const r = refByKey(a.id);
        if (!r) return st;
        if (st.edit === r.id) return { ...st, edit: null };
        if (st.refs[r.id].on) return { ...st, edit: null, cursor: REFS.indexOf(r), refs: { ...st.refs, [r.id]: { ...st.refs[r.id], on: false } } };
        return editRef(st, r.id);
      }
      // L4 is ET outside REFS: start, stop, then reset and blank (Fig. 20.3-7 item 1).
      if (a.id === 'L4') {
        const { et } = st;
        if (et.mode === 'off') return { ...st, et: { mode: 'run', base: a.t, acc: 0 } };
        if (et.mode === 'run') return { ...st, et: { mode: 'stop', base: 0, acc: et.acc + a.t - et.base } };
        return { ...st, et: { mode: 'off', base: 0, acc: 0 } };
      }
      if (st.menu === 'navbrg') {
        const list = Object.keys(NAV_LISTS).find((l) => NAV_LISTS[l].key === a.id);
        if (!list) return st;
        const id = cycle(usable(st, list), st[list]);
        return { ...st, [list]: id, cursor: navCursor(st).findIndex((c) => c.list === list && c.id === id) };
      }
      // FORMAT: the rose, the arc and, with FMS the NAV source, the present position map
      // (NATOPS 20.3.1.1.2).
      if (a.id === 'R1') {
        const formats = st.source === 'FMS' ? ['rose', 'arc', 'map'] : ['rose', 'arc'];
        return { ...st, format: formats[(formats.indexOf(st.format) + 1) % formats.length] };
      }
      if (a.id === 'R3') return { ...st, tfc: !st.tfc };
      if (a.id === 'L2') return { ...st, source: st.preset, preset: st.source };
      return st;
    }
    // REFS and NAV/BRG: each shows its menu, and again takes it away.
    case 'menu': {
      const menu = st.menu === a.menu ? null : a.menu;
      let cursor = 0;
      if (menu === 'navbrg') cursor = Math.max(0, navCursor(st).findIndex((c) => c.list === 'source' && c.id === st.source));
      if (menu === 'refs') cursor = Math.max(0, REFS.findIndex((r) => r.id === 'BARO'));
      return { ...st, menu, cursor, edit: null };
    }
    // The MENU ADV knob: the value being set (+ more), else the box (+ up the list), else the
    // PRESET source.
    case 'adv': {
      const dir = a.by > 0 ? -1 : 1;
      if (st.menu === 'refs') {
        if (st.edit) {
          const r = REFS.find((x) => x.id === st.edit);
          const v = Math.max(0, st.refs[r.id].v - dir * r.step);
          return { ...st, refs: { ...st.refs, [r.id]: { v, on: true } } };
        }
        return { ...st, cursor: (st.cursor + dir + REFS.length) % REFS.length };
      }
      if (st.menu === 'navbrg') return { ...st, cursor: (st.cursor + dir + navCursor(st).length) % navCursor(st).length };
      return { ...st, preset: cycle(presets(st).filter((p) => p !== st.source), st.preset, dir) };
    }
    // MENU SET: selects what the box is on (a value flashes to be set; a flashing one is set).
    case 'set': {
      if (st.menu === 'refs') {
        if (st.edit) return { ...st, edit: null };
        return editRef(st, REFS[st.cursor].id);
      }
      if (st.menu === 'navbrg') {
        const c = navCursor(st)[st.cursor];
        return { ...st, [c.list]: c.id };
      }
      return { ...st, source: st.preset, preset: st.source };
    }
    // The side panel's stopwatch buttons run the same ET.
    case 'et': {
      const { et } = st;
      if (a.op === 'reset') return { ...st, et: et.mode === 'run' ? { mode: 'run', base: a.t, acc: 0 } : { mode: 'off', base: 0, acc: 0 } };
      if (et.mode === 'run') return { ...st, et: { mode: 'stop', base: 0, acc: et.acc + a.t - et.base } };
      return { ...st, et: { mode: 'run', base: a.t, acc: et.acc } };
    }
    case 'tune': {
      if (a.radio === 'tacan') return { ...st, tacan: a.value };
      return { ...st, [a.radio]: { ...st[a.radio], [a.field]: a.value } };
    }
    // The RTU's 1/2 button (§20.3.7.1.6 item 15): which NAV radio its line tunes.
    case 'rtu': return { ...st, rtu: st.rtu === 1 ? 2 : 1 };
    // The DCP's RANGE knob: the map's range.
    case 'range': {
      const i = RANGES.indexOf(st.range) + (a.by > 0 ? 1 : -1);
      return { ...st, range: RANGES[Math.max(0, Math.min(RANGES.length - 1, i))] };
    }
    case 'swap': {
      const r = st[a.radio];
      return { ...st, [a.radio]: { active: r.preset, preset: r.active } };
    }
    default: return st;
  }
}

// The map's ranges, NM at the arc (ESTIMATE: the trainer shows 10; the others are the usual steps).
export const RANGES = [5, 10, 25, 50, 100, 200];

// What a NAV source is called on the PFD: VOR or LOC by what its radio is tuned to.
export const navName = (st, id) => {
  if (id === 'VOR1' && isLocFreq(st.nav1.active)) return 'LOC1';
  if (id === 'VOR2' && isLocFreq(st.nav2.active)) return 'LOC2';
  return id;
};

// What the PFD shows, for the aircraft `s` in the approach frame, the course `crs` set, at time
// `t`. `turn` is added to every bearing: a page in another frame gives the difference. `ground`,
// the elevation under the aircraft, makes the radio altitude. `ctx` is the frame `s` is in and the
// localizer preferred where two share a frequency (navdb.js receiveIn); CRP's by default. `fms`,
// on a page with the FMS, is what it flies (fms.js fmsNav): the NAV source when FMS is chosen,
// with the course its own, and a bearing pointer on FMS points at its TO waypoint.
export function avRead(st, s, crs, t, turn = 0, ground = 0, ctx = CRP_CTX, fms = null) {
  const t1 = tuneNav(st.nav1.active);
  const t2 = tuneNav(st.nav2.active);
  const tt = tuneTacan(st.tacan);
  let nav;
  if (st.source === 'FMS') nav = fms || { source: 'FMS', fms: true, invalid: true, crs };
  else if (st.source === 'TCN') nav = receiveIn(ctx, tt, 'TCN', s, crs, st.tacan);
  else if (st.source === 'VOR2') nav = receiveIn(ctx, t2, 2, s, crs, st.nav2.active);
  else nav = receiveIn(ctx, t1, 1, s, crs, st.nav1.active);
  const pointer = (src) => {
    if (src === 'OFF') return null;
    if (src === 'FMS') {
      if (!fms || fms.invalid || fms.brg == null) return null;
      return src === st.source ? { letter: 'F', bearing: fms.brg + turn } : { letter: 'F', bearing: fms.brg + turn, dist: fms.dist, ident: fms.ident };
    }
    const b = bearingIn(ctx, src === 'TCN' ? tt : src === 'VOR2' ? t2 : t1, s);
    if (!b) return null;
    const letter = src === 'TCN' ? 'T' : 'V';
    return src === st.source ? { letter, bearing: b.bearing + turn } : { letter, bearing: b.bearing + turn, dist: b.dist, ident: b.ident };
  };
  const et = st.et.mode === 'off' ? null : st.et.acc + (st.et.mode === 'run' ? t - st.et.base : 0);
  const agl = s.alt - ground;
  const { RA, BARO } = st.refs;
  let minimum = null;
  if (RA.on) minimum = { v: RA.v, kind: 'RA', reached: agl <= RA.v };
  else if (BARO.on) minimum = { v: BARO.v, kind: 'BARO', reached: s.alt <= BARO.v };
  const flat = navCursor(st)[st.cursor];
  const lists = Object.fromEntries(Object.keys(NAV_LISTS).map((list) => [list, NAV_LISTS[list].items.map((id) => ({
    id,
    label: unavailable(st, id) ? id : navName(st, id),
    on: st[list] === id,
    off: unavailable(st, id),
    cursor: st.menu === 'navbrg' && flat && flat.list === list && flat.id === id,
  }))]));
  return {
    nav,
    brgs: [pointer(st.brg1), pointer(st.brg2)],
    et,
    running: st.et.mode === 'run',
    min: !!minimum && minimum.reached,
    pfd: {
      menu: st.menu,
      // Off the FMS the map is not available. ESTIMATE: the arc is shown in its place.
      format: st.format === 'map' && st.source !== 'FMS' ? 'arc' : st.format,
      range: st.range,
      tfc: st.tfc,
      preset: navName(st, st.preset),
      lists,
      refs: REFS.map((r, n) => ({ ...r, ...st.refs[r.id], edit: st.edit === r.id, cursor: st.menu === 'refs' && st.cursor === n })),
      vspeeds: REFS.slice(0, 4).filter((r) => st.refs[r.id].on).map((r) => ({ id: r.id, v: st.refs[r.id].v })),
      // Shown under the altimeter setting below 2,500 feet AGL, or with REFS up (items 11 and 12).
      minimum: minimum && (agl < 2500 || st.menu === 'refs') ? minimum : null,
    },
  };
}

export function useAvionics(init) {
  return useReducer(avReduce, init, avInit);
}
