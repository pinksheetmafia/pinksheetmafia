import fs from 'fs';
import { fmsGoAround, fmsInit, fmsKey, fmsLoad, fmsNav, fmsRead, fmsStep, fmsVnav, placesOf, setRnavPlates } from './fms';
import { arrivalsOf } from './fmsDb';
import { fgsInit, fgsPress, fgsRead, fgsStep } from './fgs';
import { holdTorque, step, tasOf } from './biModel';
import { navStart } from './navTask';
import { along, frameOf, localizerIn, LOC_KEYS, placeIn, receiveIn } from './navdb';
import { tuneNav } from './radios';
import { rnavPlateOf } from './plates';
import { bearing, distance } from '../inav/inavModel';

// Every approach the FMS offers at the Local Approaches airports and San Antonio, by every
// transition its ARRIVAL page lists and with none, flown coupled from short of its first fix to
// the runway on the page's own models (the FMS tab's loop, without the page), then the missed
// approach to its hold.

setRnavPlates((key) => !!rnavPlateOf(key));
const DAY = new Date(2026, 11, 21, 5, 0, 0);
const AIRPORTS = ['KCRP', 'KNGP', 'KHRL', 'KMFE', 'KBRO', 'KVCT', 'KCLL', 'KSAT'];
const F = frameOf('KNGP');
const DT = 0.2;
const TRACE = !!process.env.SWEEP_ONLY;

const modeLine = (r) => `${r.lat ? r.lat.text : ''}/${r.vert ? r.vert.text : ''}`;

// `onLoc`: at the final approach fix the NAV source is changed to the plate's localizer and APPR
// pushed again, as an ILS or localizer approach is flown after the FMS has brought it in.
export function flyApproach(icao, a, trans, onLoc = false) {
  const out = { name: `${icao} ${a.name}${trans ? ` via ${trans}` : ''}${onLoc ? ' on LOC' : ''}`, key: a.key, faults: [], seq: [], trace: [] };
  let fms = fmsLoad(fmsInit({ date: DAY }), { origin: 'KNGP', rwy: '13R', dest: icao, appr: a.key, apprTrans: trans });
  const legs0 = fms.act.legs;
  const P0 = placesOf(F, legs0);
  out.legs = legs0.map((g) => `${g.id}${g.t === 'hold' ? '(H)' : ''}${g.seg === 'missed' ? '*' : ''}`).join(' ');
  const i = legs0.findIndex((g, k) => g.seg && g.t === 'wp' && P0[k]);
  const j = legs0.findIndex((g, k) => k > i && P0[k]);
  if (i < 0 || j < 0) { out.faults.push('no first fix'); return out; }
  const iRwy = legs0.findIndex((g) => g.seg === 'appr' && g.t === 'rwy');
  const last = iRwy >= 0 ? iRwy : legs0.map((g) => g.seg).lastIndexOf('appr');
  const endId = legs0[last].id;
  const crs0 = bearing(P0[i], P0[j]);
  const at = along(along(P0[i], crs0 + 180, 6), crs0 + 90, 1.5);
  const firstAlt = (legs0.slice(i, last + 1).find((g) => g.alt && g.t !== 'rwy') || {}).alt;
  // A visual approach is begun on its 3 degree path's level, 1,600 ft above the runway.
  const alt0 = a.visual ? Math.round((legs0[last].alt ? legs0[last].alt.a : 0) + 1600) : Math.max(firstAlt ? firstAlt.a : 0, 2000) + (firstAlt ? 0 : 1000);
  let s = navStart({ start: { x: at.x, y: at.y, hdg: (crs0 + 340) % 360 } }, alt0);
  const ctxOf = (vert, pre) => ({ f: F, ac: s, gs: tasOf(s.ias, s.alt), track: s.hdg, onGround: false, pre, vert });
  fms = [...legs0[i].id, 'L1'].reduce((st, k) => fmsKey(st, k, ctxOf(null, alt0)), fms);
  // A name at both ends of the plan (a runway's) is asked for: the destination's.
  if (fms.page.id === 'SELECT' || /SELECT WPT/.test(fmsRead(fms, ctxOf(null, alt0)).title.map((r) => r.t).join(''))) {
    const row = fmsRead(fms, ctxOf(null, alt0)).rows.findIndex((r) => (r.l || []).map((x) => x.t).join('').includes(icao));
    fms = fmsKey(fms, `L${row + 1}`, ctxOf(null, alt0));
  }
  fms = fmsKey(fms, 'EXEC', ctxOf(null, alt0));
  if (fms.act.legs[1].id !== legs0[i].id) { out.faults.push(`direct-to gave ${fms.act.legs[1].id}`); return out; }

  let b = { hdg: s.hdg, alt: alt0, spd: 150 };
  let st = fgsPress(fgsPress(fgsPress(fgsInit(), 'AP', s), 'HDG', s), 'ALT', s);
  st = fgsPress(st, 'NAV', s, 0, alt0, fmsNav(fms, ctxOf(null, alt0)));
  let appr = false;
  let radio = false;
  let vert = null;
  let toId = fms.act.legs[1].id;
  let toT = fms.act.legs[1].t;
  let toLeg = fms.act.legs[1];
  let since = 0;
  let onFinal = false;
  out.maxFinalXtk = 0;
  out.maxXtk = 0;
  const loc = /^(ILS|LOC)/.test(a.name) ? LOC_KEYS().map((k) => [k, localizerIn(F, k)]).find(([k, l]) => l && k.startsWith(icao) && l.runway === a.rw) : null;
  let t = 0;
  let ended = false;
  for (; t < 7200; t += DT) {
    const ctx = ctxOf(vert, b.alt);
    const nav = fmsNav(fms, ctx);
    const to = fms.act.legs[1];
    if (to.id !== toId || to.t !== toT) {
      const from = toLeg.alt ? toLeg : null;
      // An altitude "at or above" crossed low, or "at" missed by more than 300 ft.
      if (from && from.t === 'wp' && from.alt.d !== 'B' && s.alt < from.alt.a - 100) out.faults.push(`${toId} crossed at ${Math.round(s.alt)}, coded ${from.alt.a}${from.alt.d}`);
      out.seq.push(`${toId}${toT === 'hold' ? '(H)' : ''}`);
      toId = to.id;
      toT = to.t;
      toLeg = to;
      since = 0;
    }
    if (since > (to.t === 'hold' ? 900 : 2400)) { out.faults.push(`stuck 15 min on ${toId} (${to.t}), ${nav.dist == null ? '?' : nav.dist.toFixed(1)} NM`); break; }
    if (nav.invalid) { out.faults.push(`no leg to fly at ${toId}`); break; }
    // A procedure turn stays inside the 10 NM most plates give it (15 where coded so).
    if (to.t === 'pt' && distance(s, placeIn(F, to.turn)) > 15 && !out.faults.includes('procedure turn past 15 NM')) out.faults.push('procedure turn past 15 NM');
    const msg = fms.msgs.map((m) => m.text).filter((m) => !['CHECK ALT SEL'].includes(m));
    msg.forEach((m) => { if (!out.faults.includes(`message ${m}`)) out.faults.push(`message ${m}`); });
    // On the last leg in: how well the course is held, and the localizer of the plate agrees.
    if (to.id === endId && to.seg === 'appr') {
      onFinal = true;
      if (since > 30 || nav.dist < 4) out.maxFinalXtk = Math.max(out.maxFinalXtk, Math.abs(nav.xtk));
      if (loc && nav.dist > 1 && nav.dist < 8 && !out.locChecked) {
        out.locChecked = true;
        const r = receiveIn({ frame: F }, tuneNav(loc[1].freq), '1', s, nav.crs, loc[1].freq);
        if (r.invalid || r.ident !== loc[1].ident) out.faults.push(`on final ${loc[1].freq} gives ${r.ident || 'nothing'}, plate ${loc[1].ident}`);
        else if (r.bc) out.faults.push('localizer reads back course on the front course');
        else if (Math.abs(r.dots - nav.dots) > 1 && Math.abs(nav.xtk) < 0.1) out.faults.push(`localizer ${r.dots.toFixed(1)} dots with the FMS on course (${nav.crs.toFixed(0)} against ${loc[1].crs.toFixed(0)})`);
      }
      if (nav.dist < 0.25 || (to.alt && s.alt <= to.alt.a + 15)) { ended = true; out.endDist = nav.dist; out.endAlt = Math.round(s.alt); out.endXtk = nav.xtk; break; }
    }
    if (TRACE && Math.round(t / DT) % Math.round(10 / DT) === 0) out.trace.push(`${Math.round(t)} TO ${to.id}/${to.t} d${(nav.dist || 0).toFixed(1)} x${nav.xtk.toFixed(2)} crs${nav.crs.toFixed(0)} hdg${s.hdg.toFixed(0)} alt${Math.round(s.alt)} ${out.mode} hold${fms.hold ? `${fms.hold.kind}:${fms.hold.i}` : '-'}`);
    // The localizer's own reading, once it is the NAV source: the course set is the plate's.
    const locNav = radio ? { ...receiveIn({ frame: F }, tuneNav(loc[1].freq), '1', s, loc[1].crs, loc[1].freq), key: `LOC1:${loc[1].freq}`, hdg: s.hdg } : null;
    const all = { ...b, nav: locNav || nav, vnav: fmsVnav(fms, ctx) };
    if (onLoc && appr && !radio && to.seg === 'appr' && (to.faf || to.id === endId) && nav.dist < 3 && Math.abs(nav.xtk) < 0.2) {
      radio = true;
      const r = { ...receiveIn({ frame: F }, tuneNav(loc[1].freq), '1', s, loc[1].crs, loc[1].freq), key: `LOC1:${loc[1].freq}`, hdg: s.hdg };
      st = fgsPress(fgsStep(st, s, { ...b, nav: r, vnav: all.vnav }, false, DT), 'APPR', s, 0, b.alt, r);
      all.nav = r;
    }
    if (!appr && st.lat === 'NAV') {
      st = fgsPress(fgsPress(st, 'VNAV', s, 0, b.alt, nav), 'APPR', s, 0, b.alt, nav);
      b = { ...b, alt: 0 };
      appr = true;
    }
    st = fgsStep(st, s, all, false, DT);
    const read = fgsRead(st, s, all);
    vert = read.vert ? read.vert.text : null;
    out.mode = modeLine(read);
    if (!st.ap) { out.faults.push(`autopilot let go at ${Math.round(t)} s, TO ${toId}, ${Math.round(s.alt)} ft`); break; }
    fms = fmsStep(fms, { ...ctx, vert }, DT);
    since += DT;
    if (appr && since > 60 && to.t === 'wp') out.maxXtk = Math.max(out.maxXtk, Math.abs(nav.xtk));
    const kias = onFinal || to.faf ? 120 : 150;
    s = step(s, { torque: holdTorque({ ...s, nose: st.cmd.nose }, kias, false), bank: st.cmd.bank, nose: st.cmd.nose }, DT, false);
  }
  out.secs = Math.round(t);
  if (!ended && !out.faults.length) out.faults.push(`never reached ${endId}: TO ${toId} after ${Math.round(t)} s`);
  if (out.maxXtk > 0.5) out.faults.push(`${out.maxXtk.toFixed(2)} NM off a leg a minute after its turn`);
  if (ended) {
    const to = fms.act.legs[1];
    if (out.maxFinalXtk > 0.3) out.faults.push(`final held to ${out.maxFinalXtk.toFixed(2)} NM`);
    if (Math.abs(out.endXtk) > 0.1) out.faults.push(`${out.endXtk.toFixed(2)} NM off the centreline at ${endId}`);
    if (to.t === 'rwy' && to.alt && to.ang && (!onLoc || /^ILS/.test(a.name))) {
      if (!onLoc && !/VGP/.test(out.mode)) out.faults.push(`at the runway in ${out.mode}, not VGP`);
      const want = to.alt.a + out.endDist * 6076 * Math.tan(to.ang * Math.PI / 180);
      if (Math.abs(s.alt - want) > 60) out.faults.push(`${Math.round(s.alt - want)} ft off the glidepath at ${out.endDist.toFixed(2)} NM`);
    }
    if (!onLoc && !/^APPR FMS/.test(out.mode)) out.faults.push(`lateral mode ${out.mode}`);
    if (onLoc && !new RegExp(`^APPR LOC1/${/^ILS/.test(a.name) ? 'GS' : ''}`).test(out.mode)) out.faults.push(`on the localizer the modes are ${out.mode}`);
    // The missed approach: put on the path each step and climbed, to see it sequence to its hold.
    const missed = fms.act.legs.filter((g) => g.seg === 'missed');
    if (missed.length) {
      fms = fmsGoAround(fms);
      const holdAt = missed.find((g) => g.t === 'hold');
      let ac = { ...s, ias: 150 };
      let tm = 0;
      let entered = false;
      let prev = fms.act.legs[1].id;
      let stay = 0;
      for (; tm < 2400; tm += 1) {
        const ctx = { f: F, ac, gs: 170, track: ac.hdg, onGround: false, pre: 5000, vert: null };
        const nav = fmsNav(fms, ctx);
        if (nav.invalid) { out.faults.push(`missed: no leg to fly at ${fms.act.legs[1].id}`); break; }
        const want = nav.crs + Math.max(-45, Math.min(45, nav.xtk * 60));
        const turn = Math.max(-3, Math.min(3, ((want - ac.hdg + 540) % 360) - 180));
        const hdg = (ac.hdg + turn + 360) % 360;
        ac = { ...ac, hdg, alt: Math.min(ac.alt + 20, 5000), x: ac.x + Math.sin(hdg * Math.PI / 180) * (170 / 3600), y: ac.y + Math.cos(hdg * Math.PI / 180) * (170 / 3600), t: ac.t + 1 };
        if (TRACE && tm % 10 === 0) out.trace.push(`m${tm} TO ${fms.act.legs[1].id}/${fms.act.legs[1].t} d${(nav.dist || 0).toFixed(1)} x${nav.xtk.toFixed(2)} crs${nav.crs.toFixed(0)} hdg${ac.hdg.toFixed(0)} alt${Math.round(ac.alt)}`);
        fms = fmsStep(fms, { ...ctx, ac, track: hdg }, 1);
        const to2 = fms.act.legs[1];
        if (to2.id !== prev) { out.seq.push(`${prev}*`); prev = to2.id; stay = 0; }
        stay += 1;
        if (to2.t === 'hold' && fms.hold) { entered = true; out.holdKind = fms.hold.kind; break; }
        if (stay > 1200 && to2.t !== 'hold') { out.faults.push(`missed: stuck on ${to2.id} (${to2.t})`); break; }
      }
      if (holdAt && !entered && !out.faults.some((x) => x.startsWith('missed'))) out.faults.push(`missed: the hold at ${holdAt.id} never entered (TO ${fms.act.legs[1].id})`);
      if (!holdAt) out.note = 'no hold coded in the missed approach';
      if (holdAt && entered && distance(ac, placesOf(F, fms.act.legs)[1]) > 3) out.faults.push(`missed: hold entered ${distance(ac, placesOf(F, fms.act.legs)[1]).toFixed(1)} NM from ${holdAt.id}`);
    } else out.note = 'no missed approach';
  }
  return out;
}

const RUNS = AIRPORTS.flatMap((icao) => arrivalsOf(icao, (k) => !!rnavPlateOf(k))
  .flatMap((a) => [...a.trans, null].flatMap((tr) => [[icao, a, tr, false], ...(/^(ILS|LOC)/.test(a.name) ? [[icao, a, tr, true]] : [])])))
  .filter(([icao, a, tr, on]) => !process.env.SWEEP_ONLY || process.env.SWEEP_ONLY.split('|').includes(`${icao} ${a.name}${tr ? ` via ${tr}` : ''}${on ? ' on LOC' : ''}`));

describe('every approach flown through the FMS', () => {
  const all = [];
  afterAll(() => {
    if (process.env.SWEEP_OUT) fs.writeFileSync(process.env.SWEEP_OUT, all.map((o) => JSON.stringify(o)).join('\n'));
  });
  test.each(RUNS.map(([icao, a, tr, on]) => [`${icao} ${a.name}${tr ? ` via ${tr}` : ''}${on ? ' on LOC' : ''}`, icao, a, tr, on]))('%s', (name, icao, a, tr, on) => {
    let o;
    try { o = flyApproach(icao, a, tr, on); } catch (e) { o = { name, faults: [`threw ${e.message}`] }; }
    all.push(o);
    expect(o.faults).toEqual([]);
  });
});
