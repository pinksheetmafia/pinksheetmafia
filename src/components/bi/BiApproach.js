import React, { useCallback, useMemo, useRef, useState } from 'react';
import { CHARTS, Haloed, chartOf } from '../inav/NavMap';
import ApchMap from './ApchMap';
import MapStations from './MapStations';
import { groundTrack, heading360 } from '../inav/inavModel';
import { T44C } from '../practice/t44c/pattern/PatternWork';
import {
  approachProgress, cycleNote, planOf, procOf, transitionStart, weatherOf,
} from './approachModel';
import { NAVDATA, airportOf } from './navdb';
import { Choice, ControlRows, CourseBox, DriftMenu, NumBox } from './ControlPanel';
import Pfd from './Pfd';
import { avRead, useAvionics, indicated } from './avionics';
import { Dcp, Rtu } from './Dcp';
import Fgp from './Fgp';
import Cdu from './Cdu';
import { mapPlaces } from './fmsDb';
import { fmsGoAround, fmsInit, fmsLoad, fmsRead, fmsRoute } from './fms';
import useFms from './useFms';
import { fgsInit, fgsPress, fgsRead, fgsSlew, fgsStep } from './fgs';
import Torquemeter from './Torquemeter';
import { LIMITS, clamp, slewed, stallOf, tasOf } from './biModel';
import { NAV_IAS, approachOf, navStart } from './navTask';
import { plateOf } from './plates';
import useBiControls from './useBiControls';
import { ZoomButtons, useMapZoom } from '../inav/MapZoom';

// The approaches on the BI page (/t44c/bi): each a published procedure, flown from its plate
// (bi/plates.js; never an approach that does not exist). The aircraft starts
// over an IAF the plate names, at its altitude, cleared for the approach. Inside the FAF it breaks
// out or it does not, by the weather chosen; with no runway at the DA (or the MAP) the plate's
// missed approach is flown to its holding fix. Nothing is graded.

const SPEEDS = [1, 2, 5, 10];
const STORE = 'biApproachSettings';
const DEFAULTS = {
  speed: 1, wind: 'off', windFrom: 270, windKt: 15, chart: 'ifr', spider: false, north: 'true', showTrack: true, showMap: true,
  transition: null, weather: 'random', v: 2,
};
const loadSettings = () => {
  try {
    const v = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE) || '{}') };
    if (!['off', 'set', 'random'].includes(v.wind)) v.wind = 'off';
    if (!['random', 'out', 'missed'].includes(v.weather)) v.weather = 'random';
    if (!SPEEDS.includes(v.speed)) v.speed = 1;
    // Settings saved before the IFR low and true north defaults take them, once.
    if (!(v.v >= 2)) { v.chart = DEFAULTS.chart; v.north = DEFAULTS.north; v.v = 2; }
    return v;
  } catch (e) {
    return { ...DEFAULTS };
  }
};
const FLAPS = [[0, 'Flaps up'], [0.5, 'Approach'], [1, 'Down']];
// What the side column shows: the flying controls, or the FMS's CDU.
const PANELS = [['controls', 'Controls'], ['fms', 'FMS']];
// The Controls | FMS switch is offered only at an address ending ?fms, until the FMS is listed.
const FMS_OFFERED = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('fms');
const WEATHER = [['random', 'Random'], ['out', 'Break out'], ['missed', 'No runway']];
const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const T44C_PLANE = <g transform="rotate(-90) scale(0.054)"><T44C aob={0} /></g>;
const sv = (p) => `${p.x.toFixed(3)},${(-p.y).toFixed(3)}`;

// What the plan view's lines are drawn as.
const LINE_KIND = { feeder: 'plate', final: 'plate', 'hold-feeder': 'plate', runway: 'runway', missed: 'missed', hold: 'missed' };

// The hints: the approach (its routes, the final and their fixes) and the
// missed approach (to its holding fix and the hold), each shown only when ticked. The runway is
// always drawn.
const MISSED_LINES = ['missed', 'hold'];
const NO_HINTS = { approach: false, missed: false };
function PlatePlan({ plan, show, frame, center }) {
  const fs = 0.55;
  const shown = (kind) => (kind === 'runway' || (MISSED_LINES.includes(kind) ? show.missed : show.approach));
  return (
    <g>
      {plan.lines.filter((l) => shown(l.kind)).map((l, n) => (
        <Haloed key={n} kind={LINE_KIND[l.kind]}>
          <polyline points={l.pts.map(sv).join(' ')} fill="none" vectorEffect="non-scaling-stroke" />
        </Haloed>
      ))}
      {plan.points.filter((p) => (p.group === 'missed' ? show.missed : show.approach)).map((p) => (
        <g key={p.id}>
          <path d={`M${p.at.x} ${-p.at.y - 0.3}l0.26 0.45h-0.52Z`} className="inav-map-fix" vectorEffect="non-scaling-stroke" />
          <text x={p.at.x + 0.35} y={-p.at.y - 0.25} className="inav-map-ident" fontSize={fs} strokeWidth={fs * 0.25}>{p.id}</text>
        </g>
      ))}
      <MapStations frame={frame} fs={fs} skip={[]} near={center} reach={45} />
    </g>
  );
}

export default function BiApproach({ pattern, menu, opt, setOpt }) {
  const approach = approachOf(pattern);
  const plate = plateOf(approach.plate);
  const { kind } = approach;
  const P = useMemo(() => procOf(plate, kind), [plate, kind]);
  const plan = useMemo(() => planOf(P), [P]);
  const apt = airportOf(plate.icao);

  const [cfg, setCfgState] = useState(loadSettings);
  const [hints, setHints] = useState(NO_HINTS);
  const setCfg = (patch) => setCfgState((old) => {
    const n = { ...old, ...patch };
    try { localStorage.setItem(STORE, JSON.stringify(n)); } catch (e) { /* private mode */ }
    return n;
  });
  const trId = P.transitions.some((t) => t.id === cfg.transition) ? cfg.transition : P.transitions[0].id;

  // One run: where it starts, the weather, a random wind.
  const newRun = useCallback((tr = trId, weather = cfg.weather) => {
    const st = transitionStart(P, tr);
    return {
      st,
      s0: navStart({ start: { x: st.at.x, y: st.at.y, hdg: st.hdg } }, st.alt),
      w: weatherOf(weather, P.min),
      randomWind: { from: (Math.floor(Math.random() * 36) + 1) * 10, kt: 5 + Math.floor(Math.random() * 21) },
    };
  }, [P, trId, cfg.weather]);
  const [run, setRun] = useState(() => newRun());
  const wind = useMemo(() => {
    if (cfg.wind === 'set') return { from: cfg.windFrom, kt: cfg.windKt };
    if (cfg.wind === 'random') return run.randomWind;
    return null;
  }, [run, cfg.wind, cfg.windFrom, cfg.windKt]);

  // The radios as the run starts (approachModel radiosFor), and the BARO MIN set to the plate's DA
  // or MDA, as it is set before the approach.
  const avFor = (st) => {
    const { crs, ...radios } = st.radios;
    return { ...radios, baroMin: P.min.alt, fms: true };
  };
  const [avState, avDispatch] = useAvionics(avFor(run.st));
  const [course, setCourse] = useState(run.st.radios.crs);
  const [hdgBug, setHdgBug] = useState(() => heading360(run.st.hdg));
  const [spdBug, setSpdBug] = useState(NAV_IAS);
  const [altBug, setAltBug] = useState(run.st.alt);
  const [track, setTrack] = useState(() => [{ x: run.s0.x, y: run.s0.y }]);
  const [prog, setProg] = useState(null);
  const [optsOpen, setOptsOpen] = useState(false);

  // The flight guidance (fgs.js): the FGP's modes, the flight director and the autopilot, which
  // flies the bank and nose in place of the buttons.
  const [fgs, setFgs] = useState(fgsInit);
  const fgsLive = useRef(fgs);
  const bugsLive = useRef(null);
  const avLive = useRef(avState);
  avLive.current = avState;
  const courseLive = useRef(course);
  courseLive.current = course;
  const windLive = useRef(wind);
  windLive.current = wind;
  const vertLive = useRef(null);
  // The FMS (fms.js), worked on the CDU the side column can show in place of the controls: its
  // position set and a flight plan from Navy Corpus to this airport, with no approach in it yet.
  const fmsStart = useMemo(() => fmsLoad(fmsInit(), { origin: 'KNGP', dest: plate.icao }), [plate]);
  const ctxOf = (a) => {
    const g0 = groundTrack(a.hdg, tasOf(a.ias, a.alt), windLive.current);
    const st = avLive.current;
    return {
      f: P.f, ac: a, gs: g0.gs, track: g0.track, tas: tasOf(a.ias, a.alt), onGround: false, pre: bugsLive.current.alt,
      vert: vertLive.current, wind: windLive.current, radios: { nav1: st.nav1.active, nav2: st.nav2.active },
    };
  };
  const fms = useFms(fmsStart, ctxOf, (o) => avDispatch({ type: 'tune', radio: o.type, field: 'active', value: o.freq }));
  const [panel, setPanel] = useState('controls');
  // The NAV source as NAV and APPR fly it (fgs.js): its reading, the course and heading in its
  // frame, and what it is tuned to, so a change of source or frequency drops the mode.
  const navFor = (a) => {
    const st = avLive.current;
    if (st.source === 'FMS') return { ...fms.guide(a).nav, hdg: a.hdg };
    const r = avRead(avLive.current, a, courseLive.current, a.t, 0, P.runway.elev, { frame: P.f, prefer: P.loc && P.loc.key }).nav;
    const freq = st.source === 'TCN' ? st.tacan : st.source === 'VOR2' ? st.nav2.active : st.nav1.active;
    return { ...r, key: `${st.source}:${freq}`, crs: courseLive.current, hdg: a.hdg };
  };
  bugsLive.current = { hdg: hdgBug, alt: altBug, spd: spdBug };
  const guide = (a, dt) => {
    const i = indicated(avLive.current, a);
    const n = fgsStep(fgsLive.current, i, { ...bugsLive.current, nav: navFor(a), vnav: fms.guide(i).vnav }, false, dt);
    if (n !== fgsLive.current) {
      fgsLive.current = n;
      setFgs(n);
    }
    return n.ap ? n.cmd : null;
  };
  // On whenever the page opens, so never saved.
  const [limits, setLimits] = useState(true);
  const mapZoom = useMapZoom();
  const { live, s, setS, set, aim, playing, setPlaying, nudge, put, change } = useBiControls({
    limits,
    start: run.s0, single: false, drift: opt.drift, tune: opt.tune, speed: cfg.speed, wind, guide, locked: fgs.ap,
    // Under AP, A and D turn the heading bug a degree, W and S the pitch wheel a click.
    onLocked: (key, way) => (key === 'bank' ? setHdgBug((h) => heading360(h + way)) : live.current.fgsDo('WHEEL', way)),
  });
  const fgsDo = (id, by) => {
    const a = live.current.s;
    const nav = navFor(a);
    const i = indicated(avLive.current, a);
    const n = fgsStep(fgsPress(fgsLive.current, id, i, by, bugsLive.current.alt, nav), i, { ...bugsLive.current, nav, vnav: fms.guide(i).vnav }, false);
    fgsLive.current = n;
    setFgs(n);
    // Go around: the FMS goes on to the missed approach.
    if (id === 'GA') fms.set(fmsGoAround(fms.live.current));
    // FLC takes the airspeed it is at as its reference (§20.5.1.1.1 item 3c).
    if (id === 'FLC' && n.vert === 'FLC') setSpdBug(Math.round(a.ias));
  };
  live.current.fgsDo = fgsDo;
  const fgsReset = () => {
    fgsLive.current = fgsInit();
    setFgs(fgsLive.current);
  };
  // The ALT row is the ALT knob: the preselected altitude.
  const setPreselect = (v) => {
    setAltBug(v);
    bugsLive.current = { ...bugsLive.current, alt: v };
    fgsDo('PRESELECT');
  };
  if (live.current.run == null) Object.assign(live.current, { run, prog: null, track, sampled: 0 });


  // Each step flown: how the approach is going, and the track.
  live.current.onTick = (v, from, dt) => {
    fms.tick(v.s, dt);
    const before = v.prog;
    v.prog = approachProgress(P, v.run.w, v.prog, v.s);
    if (v.prog !== before) {
      setProg(v.prog);
      if (v.prog.phase === 'done') setPlaying(false);
    }
    if (v.s.t - v.sampled >= 1) {
      v.sampled = v.s.t;
      v.track = [...v.track.slice(-20000), { x: v.s.x, y: v.s.y }];
      setTrack(v.track);
    }
  };

  const begin = (r) => {
    setHints(NO_HINTS);
    put(r.s0);
    Object.assign(live.current, { run: r, prog: null, track: [{ x: r.s0.x, y: r.s0.y }], sampled: 0 });
    setRun(r);
    setTrack(live.current.track);
    setProg(null);
    avDispatch({ type: 'reset', init: avFor(r.st) });
    setCourse(r.st.radios.crs);
    setHdgBug(heading360(r.st.hdg));
    setAltBug(r.st.alt);
    fgsReset();
    fms.set(fmsStart);
    setSpdBug(NAV_IAS);
    setPlaying(false);
    // A new approach or a restart puts the zoomed map back on the aircraft.
    mapZoom.jumped();
  };
  const restart = (tr, weather) => begin(newRun(tr, weather));

  const clearTrack = () => {
    const { x, y } = live.current.s;
    live.current.track = [{ x, y }];
    setTrack(live.current.track);
  };
  const slew = (patch) => {
    const r = slewed(live.current.s, live.current.set, patch);
    if (patch.ias != null) put(r.s, r.set, { ...aim, ...r.aim });
    else {
      live.current.s = r.s;
      setS(r.s);
    }
    if (patch.x != null) {
      live.current.track = [{ x: r.s.x, y: r.s.y }];
      setTrack(live.current.track);
    }
    fgsLive.current = fgsSlew(fgsLive.current, patch);
    setFgs(fgsLive.current);
  };

  const fmsNow = fms.guide(s);
  const av = avRead(avState, s, course, s.t, 0, P.runway.elev, { frame: P.f, prefer: P.loc && P.loc.key }, fmsNow.nav);
  const fmsCtx = ctxOf(s);
  const fgsNow = fgsRead(fgs, indicated(avState, s), { hdg: hdgBug, alt: altBug, spd: spdBug, nav: navFor(s), vnav: fmsNow.vnav });
  vertLive.current = fgsNow.vert ? fgsNow.vert.text : null;
  const fmsOn = avState.source === 'FMS';
  const pfdAv = { ...av.pfd, key: (id) => avDispatch({ type: 'key', id, t: live.current.s.t }) };

  const tas = tasOf(s.ias, s.alt);
  const g = groundTrack(s.hdg, tas, wind);
  const warning = stallOf(s);
  const watchTime = av.et || 0;
  const setAlt = (by) => setPreselect(clamp(altBug + by, LIMITS.alt));
  // The airspeed bug, set in 5 knots (a NAV_IAS start).
  const setSpd = (by) => setSpdBug(Math.max(60, Math.min(250, spdBug + by)));
  const phase = prog ? prog.phase : 'approach';
  const tr = run.st.tr;
  const name = P.short;
  const center = useMemo(() => {
    const xs = plan.lines.filter((l) => l.kind !== 'hold' && l.kind !== 'missed').flatMap((l) => l.pts.map((p) => p.x));
    const ys = plan.lines.filter((l) => l.kind !== 'hold' && l.kind !== 'missed').flatMap((l) => l.pts.map((p) => p.y));
    const half = Math.max((Math.max(...ys) - Math.min(...ys)) / 2, (Math.max(...xs) - Math.min(...xs)) / 3.6) + 1.5;
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, half: Math.max(6, half) };
  }, [plan]);
  // The spiderweb about the station the final is flown on, else the first a leg is flown on.
  const spiderId = useMemo(() => {
    const legs = [...P.raw.final, ...P.transitions.flatMap((tr) => tr.legs)];
    const id = legs.map((g) => g.navaid).find((n) => n && NAVDATA.navaids[n] && NAVDATA.navaids[n].kind !== 'DME');
    return id || null;
  }, [P]);

  let status = null;
  if (phase === 'missed') status = 'No runway at minimums: fly the missed approach.';
  else if (prog && prog.how === 'landed') status = 'Over the threshold with the runway in sight: landed.';
  else if (prog && prog.how === 'missed') status = `At ${P.missedFix}: missed approach flown.`;

  return (
    <div className={panel === 'fms' ? 'bi-page bi-page--cdu' : 'bi-page'}>
      <div className="bi-bar">
        {menu}
        <span className="bi-bar-run">
          <label className="inav-check">
            <input type="checkbox" checked={opt.drift} onChange={(e) => setOpt({ ...opt, drift: e.target.checked })} />
            Random drift
          </label>
          <button type="button" className="inav-btn inav-btn--go" disabled={phase === 'done'} onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
          <button type="button" className="inav-btn" onClick={() => restart()}>Restart</button>
          <select className="inav-select" aria-label="Speed" value={cfg.speed} onChange={(e) => { setCfg({ speed: Number(e.target.value) }); e.target.blur(); }}>
            {SPEEDS.map((x) => <option key={x} value={x}>{x}×</option>)}
          </select>
        </span>
      </div>

      <div className="inav-clearance">
        <div>
          <span className="inav-clearance-label">Clearance</span>
          <p className="inav-clearance-text">{`Cleared ${name} approach via ${tr.iaf}.`}</p>
          {prog && prog.calls.length > 0 && <p className="bi-apch-calls">{prog.calls.join(' · ')}</p>}
          {status && <p className="bi-apch-status">{status}</p>}
        </div>
        <span className="inav-clearance-buttons bi-apch-setup">
          <label className="inav-field">
            <span>Start</span>
            <select className="inav-select" value={trId} onChange={(e) => { setCfg({ transition: e.target.value }); restart(e.target.value); }}>
              {P.transitions.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <label className="inav-field">
            <span>Weather</span>
            <select className="inav-select" value={cfg.weather} onChange={(e) => { setCfg({ weather: e.target.value }); restart(trId, e.target.value); }}>
              {WEATHER.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </label>
        </span>
      </div>

      <div className="bi-map-box">
        {cfg.showMap && (
          <div className="bi-navmap" ref={mapZoom.ref}>
            <ApchMap
              frame={P.f}
              center={center}
              extent={center.half}
              s={s}
              track={track}
              showTrack={cfg.showTrack}
              chart={cfg.chart}
              spider={cfg.spider ? spiderId : null}
              trueNorth={cfg.north === 'true'}
              aircraft={T44C_PLANE}
              onMove={playing ? null : (p) => slew({ x: p.x, y: p.y })}
              label={`Map: ${plate.icao} ${plate.title}, the stations round it and the T-44C`}
              zoom={mapZoom.zoom}
              centre={mapZoom.centre}
            >
              <PlatePlan plan={plan} show={hints} frame={P.f} center={center} />
            </ApchMap>
          </div>
        )}
        {cfg.showMap && !playing && <span className="inav-map-tip bi-map-tip">Drag the T-44C to reposition</span>}
        <span className="bi-map-toggle">
          <button type="button" className="inav-btn inav-btn--small" onClick={() => setCfg({ showMap: !cfg.showMap })}>
            {cfg.showMap ? 'Hide map' : 'Show map'}
          </button>
          {cfg.showMap && <ZoomButtons z={mapZoom} />}
        </span>
      </div>

      <div className="bi-cockpit bi-cockpit--nav">
        <div className="bi-instr-col">
          <Fgp st={fgs} onPress={fgsDo} onHdgSync={() => setHdgBug(heading360(s.hdg))} />
          <div className="bi-pfd-row">
            <div className={`bi-instr${warning.buffet && playing ? ' bi-instr--buffet' : ''}`}>
              <Pfd
                s={s}
                fgs={fgsNow}
                et={av.et}
                hdgBug={hdgBug}
                course={course}
                iasBug={spdBug}
                altBug={altBug}
                vnavAlt={fmsOn && fmsNow.vnav ? fmsNow.vnav.alt : null}
                route={fmsRoute(fms.st, fmsCtx)}
                places={mapPlaces(fmsCtx.f)}
                nav={av.nav}
                brgs={av.brgs}
                av={pfdAv}
                track={g.track}
                wind={wind}
                min={phase !== 'done' && av.min}
                onSlew={playing ? null : (h) => slew({ hdg: h })}
              />
            </div>
            <Dcp av={avState} dispatch={avDispatch} s={s} playing={playing} onPause={() => setPlaying(false)} onSlew={slew} />
          </div>
          <p className={playing ? 'bi-instr-tip bi-instr-tip--hidden' : 'bi-instr-tip'}>Paused: turn the compass card to change heading.</p>
          <button type="button" className="inav-btn bi-fold-toggle" aria-expanded={optsOpen} aria-controls="bi-apchopts" onClick={() => setOptsOpen(!optsOpen)}>
            {optsOpen ? 'Hide wind, map and hints' : 'Wind, map and hints'}
          </button>
        </div>
        <div className={panel === 'fms' ? 'bi-side bi-side--cdu' : 'bi-side'}>
          {FMS_OFFERED && <Choice label="Beside the PFD" value={panel} options={PANELS} onChange={setPanel} />}
          {panel === 'fms' && (
            <>
              <Cdu view={fmsRead(fms.st, fmsCtx)} onKey={(k) => fms.key(k, live.current.s)} />
              <section className="bi-panel bi-panel--nonext">
                <div className="bi-control" role="group" aria-label="Torque">
                  <span className="bi-control-name">Torque</span>
                  <button type="button" className="inav-btn bi-btn" onClick={() => nudge('torque', -1)}>−50</button>
                  <span className="bi-control-value">{Math.round(s.torque)}</span>
                  <button type="button" className="inav-btn bi-btn" onClick={() => nudge('torque', 1)}>+50</button>
                </div>
                <div className="bi-control" role="group" aria-label="Altitude bug">
                  <span className="bi-control-name">ALT</span>
                  <button type="button" className="inav-btn bi-btn" onClick={() => setAlt(-100)}>−100</button>
                  <NumBox value={altBug} onSet={setPreselect} label="Altitude bug" min={LIMITS.alt[0]} max={LIMITS.alt[1]} step={100} />
                  <button type="button" className="inav-btn bi-btn" onClick={() => setAlt(100)}>+100</button>
                </div>
                <div className="bi-config" role="group" aria-label="Flaps and gear">
                  <Choice label="Flaps" value={set.flaps} options={FLAPS} onChange={(v) => change({ flaps: v })} />
                  <button type="button" className="inav-btn bi-btn" aria-pressed={set.gear} onClick={() => change({ gear: !set.gear })}>
                    {set.gear ? 'Gear up' : 'Gear down'}
                  </button>
                  <button type="button" className="inav-btn bi-btn" onClick={() => fgsDo('GA')}>Go around</button>
                </div>
              </section>
            </>
          )}
          {panel === 'controls' && (
          <>
          <div className="bi-lamps">
            <span className={`bi-lamp${warning.warn ? ' bi-lamp--on' : ''}`} role="status" aria-label={warning.warn ? 'Stall warning on' : 'Stall warning off'}>STALL<br />WARNING</span>
          </div>
          <div className="bi-trqs">
            <Torquemeter value={s.torque} label="Left" />
            <Torquemeter value={s.torque} label="Right" />
            {/* An easter egg: all but invisible on purpose. */}
            <label className="bi-egg">
              <input type="checkbox" checked={!limits} onChange={(e) => setLimits(!e.target.checked)} />
              no limits
            </label>
          </div>
          <section className="bi-panel bi-panel--nonext">
            <ControlRows
              aim={aim}
              showSet={opt.showSet}
              nudge={nudge}
              locked={fgs.ap ? { bank: true, nose: true } : {}}
              held={fgs.ap ? { bank: 'AP', nose: 'AP' } : {}}
              onToggleSet={() => setOpt({ ...opt, showSet: !opt.showSet })}
            />
            <div className="bi-config" role="group" aria-label="Flaps and gear">
              <Choice label="Flaps" value={set.flaps} options={FLAPS} onChange={(v) => change({ flaps: v })} />
              <button type="button" className="inav-btn bi-btn" aria-pressed={set.gear} onClick={() => change({ gear: !set.gear })}>
                {set.gear ? 'Gear up' : 'Gear down'}
              </button>
              {/* The go-around button, on the power levers in the aircraft. */}
              <button type="button" className="inav-btn bi-btn" onClick={() => fgsDo('GA')}>Go around</button>
            </div>
          </section>
          <section className="bi-panel bi-clock">
            <span className="inav-clock-time" aria-label="Stopwatch">{clock(watchTime)}</span>
            <button type="button" className="inav-btn inav-btn--small" onClick={() => avDispatch({ type: 'et', op: 'toggle', t: s.t })}>
              {av.running ? 'Stop' : 'Start'}
            </button>
            <button type="button" className="inav-btn inav-btn--small" onClick={() => avDispatch({ type: 'et', op: 'reset', t: s.t })}>Reset</button>
          </section>
          <section className="bi-panel bi-panel--nonext">
            <div className="bi-control" role="group" aria-label="Airspeed bug">
              <span className="bi-control-name">SPD</span>
              <button type="button" className="inav-btn bi-btn" onClick={() => setSpd(-5)}>−5</button>
              <NumBox value={spdBug} onSet={setSpdBug} label="Airspeed bug" min={60} max={250} digits={3} />
              <button type="button" className="inav-btn bi-btn" onClick={() => setSpd(5)}>+5</button>
            </div>
            <div className="bi-control" role="group" aria-label="Heading bug">
              <span className="bi-control-name">HDG</span>
              <button type="button" className="inav-btn bi-btn" onClick={() => setHdgBug(heading360(hdgBug - 5))}>−5</button>
              <CourseBox value={hdgBug} onSet={setHdgBug} label="Heading bug" />
              <button type="button" className="inav-btn bi-btn" onClick={() => setHdgBug(heading360(hdgBug + 5))}>+5</button>
            </div>
            <div className="bi-control" role="group" aria-label="Altitude bug">
              <span className="bi-control-name">ALT</span>
              <button type="button" className="inav-btn bi-btn" onClick={() => setAlt(-100)}>−100</button>
              <NumBox value={altBug} onSet={setPreselect} label="Altitude bug" min={LIMITS.alt[0]} max={LIMITS.alt[1]} step={100} />
              <button type="button" className="inav-btn bi-btn" onClick={() => setAlt(100)}>+100</button>
            </div>
            <label className="bi-control">
              <span className="bi-control-name">CRS</span>
              <span className="bi-control-mid"><CourseBox value={course} onSet={setCourse} /></span>
            </label>
          </section>
          <Rtu av={avState} dispatch={avDispatch} near={apt} />
          </>
          )}
        </div>
          {optsOpen && (
            <section className="bi-panel bi-navopts" id="bi-apchopts">
              <div className="bi-optrow" role="group" aria-label="Wind">
                <span className="bi-control-name">Wind</span>
                <select className="inav-select" aria-label="Wind" value={cfg.wind} onChange={(e) => setCfg({ wind: e.target.value })}>
                  <option value="off">None</option>
                  <option value="random">Random</option>
                  <option value="set">Set</option>
                </select>
                {cfg.wind === 'set' && (
                  <>
                    <CourseBox value={cfg.windFrom} onSet={(v) => setCfg({ windFrom: v })} label="Wind from" />
                    <input
                      className="inav-num-input bi-course"
                      aria-label="Wind knots"
                      inputMode="numeric"
                      value={cfg.windKt}
                      onChange={(e) => setCfg({ windKt: Math.min(60, Number(e.target.value.replace(/\D/g, '').slice(0, 2)) || 0) })}
                    />
                    <span>kt</span>
                  </>
                )}
              </div>
              <div className="bi-optrow" role="group" aria-label="Map">
                <select className="inav-select" value={cfg.north} onChange={(e) => setCfg({ north: e.target.value })} aria-label="Map orientation">
                  <option value="magnetic">Magnetic north up</option>
                  <option value="true">True north up</option>
                </select>
                <select className="inav-select" value={chartOf(cfg.chart) || 'none'} onChange={(e) => setCfg({ chart: e.target.value })} aria-label="Chart under the map">
                  {Object.entries(CHARTS).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
                  <option value="none">No chart</option>
                </select>
                <label className="inav-check"><input type="checkbox" checked={cfg.spider} onChange={(e) => setCfg({ spider: e.target.checked })} />Spiderweb</label>
                <label className="inav-check"><input type="checkbox" checked={cfg.showTrack} onChange={(e) => setCfg({ showTrack: e.target.checked })} />Track</label>
                <button type="button" className="inav-btn inav-btn--small" onClick={clearTrack}>Clear</button>
              </div>
              <div className="bi-optrow" role="group" aria-label="Hints">
                <span className="inav-unit">Hints</span>
                <label className="inav-check"><input type="checkbox" checked={hints.approach} onChange={(e) => setHints({ ...hints, approach: e.target.checked })} />Show the approach</label>
                <label className="inav-check"><input type="checkbox" checked={hints.missed} onChange={(e) => setHints({ ...hints, missed: e.target.checked })} />Show the missed approach</label>
              </div>
              <p className="bi-plate-source">{cycleNote}</p>
            </section>
          )}
      </div>
      <DriftMenu tune={opt.tune} on={opt.drift} onChange={(tune) => setOpt({ ...opt, tune })} />
    </div>
  );
}
