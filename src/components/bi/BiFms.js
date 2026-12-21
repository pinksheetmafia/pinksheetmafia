import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CHARTS, Haloed, chartOf } from '../inav/NavMap';
import ApchMap from './ApchMap';
import MapStations from './MapStations';
import { bearing, groundTrack, heading360 } from '../inav/inavModel';
import { T44C } from '../practice/t44c/pattern/PatternWork';
import { Choice, ControlRows, CourseBox, DriftMenu, NumBox } from './ControlPanel';
import Pfd from './Pfd';
import Cdu from './Cdu';
import { avRead, useAvionics } from './avionics';
import { Dcp, Rtu } from './Dcp';
import Fgp from './Fgp';
import { fgsInit, fgsPress, fgsRead, fgsSlew, fgsStep } from './fgs';
import { fmsGoAround, fmsInit, fmsKey, fmsLoad, fmsRead, fmsRoute, placesOf } from './fms';
import { airport, mapPlaces, runway } from './fmsDb';
import { fmsStartOf } from './fmsStarts';
import Torquemeter from './Torquemeter';
import { LIMITS, clamp, slewed, stallOf, tasOf } from './biModel';
import { NAV_IAS, navStart } from './navTask';
import { along, frameOf, placeIn } from './navdb';
import { cycleNote } from './approachModel';
import useBiControls from './useBiControls';
import useFms from './useFms';
import { ZoomButtons, useMapZoom } from '../inav/MapZoom';

// The FMS tab of the Instrument Sim (/t44c/bi/fms): the flight management system (fms.js) worked
// on its CDU beside the PFD, over the country round Navy Corpus. On deck the FMS is as it is found
// before a flight (NATOPS §20.3.2.3: the data base checked, the position initialized, the flight
// plan built), the clock runs and the aircraft does not; Take off puts it off the departure end of
// the flight plan's runway, 400 feet up at 120 KIAS on the runway's heading (the page has no
// takeoff roll). Airborne starts have a plan already in. Nothing is graded.

const SPEEDS = [1, 2, 5, 10];
const STORE = 'biFmsSettings';
const DEFAULTS = { speed: 1, wind: 'off', windFrom: 270, windKt: 15, chart: 'ifr', north: 'true', showTrack: true, showMap: true, showRoute: true };
const loadSettings = () => {
  try {
    const v = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE) || '{}') };
    if (!['off', 'set'].includes(v.wind)) v.wind = 'off';
    if (!SPEEDS.includes(v.speed)) v.speed = 1;
    return v;
  } catch (e) {
    return { ...DEFAULTS };
  }
};
const FLAPS = [[0, 'Flaps up'], [0.5, 'Approach'], [1, 'Down']];
const HOME = 'KNGP';
const HOME_RWY = '13R';
const F = frameOf(HOME);
const T44C_PLANE = <g transform="rotate(-90) scale(0.054)"><T44C aob={0} /></g>;
const sv = (p) => `${p.x.toFixed(3)},${(-p.y).toFixed(3)}`;
const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
// Fuel flow for the FMS's fuel figures, both engines, pounds an hour (ESTIMATE: a line through
// 390 lb/hr a side at 1,500 ft-lbs and 130 at idle).
const fuelFlowOf = (s) => 2 * (130 + 0.173 * s.torque);
const TAKEOFF = { agl: 400, ias: 120, past: 0.3 };
const LINE_KIND = { leg: 'plate', active: 'plate', hold: 'plate', missed: 'missed' };

// A runway's threshold, magnetic course and length in the frame; Navy Corpus's 13R by default.
function runwayOf(plan) {
  const icao = plan && airport(plan.origin) ? plan.origin : HOME;
  const r = (plan && plan.origRwy && runway(icao, plan.origRwy)) || runway(HOME, HOME_RWY);
  return { at: placeIn(F, r), crs: r.crs + ((airport(icao) || {}).magvar || F.magvar) - F.magvar, length: r.length / 6076, elev: r.elev || 0 };
}
const parked = () => {
  const r = runwayOf(null);
  return { ...navStart({ start: { x: r.at.x, y: r.at.y, hdg: r.crs } }, r.elev), torque: 0, nose: 0 };
};
// Where a start begins and the FMS it begins with.
function beginOf(start) {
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

function Route({ route, show }) {
  const fs = 0.55;
  if (!show) return null;
  return (
    <g>
      {route.lines.map((l, n) => (
        <Haloed key={n} kind={LINE_KIND[l.kind]}>
          <polyline points={l.pts.map(sv).join(' ')} fill="none" vectorEffect="non-scaling-stroke" />
        </Haloed>
      ))}
      {route.points.map((p, n) => (
        <g key={`${p.id}${n}`}>
          <path d={`M${p.at.x} ${-p.at.y - 0.3}l0.26 0.45h-0.52Z`} className="inav-map-fix" vectorEffect="non-scaling-stroke" />
          <text x={p.at.x + 0.35} y={-p.at.y - 0.25} className="inav-map-ident" fontSize={fs} strokeWidth={fs * 0.25}>{p.id}</text>
        </g>
      ))}
    </g>
  );
}

export default function BiFms({ pattern, menu, opt, setOpt }) {
  const start = fmsStartOf(pattern);
  const first = useMemo(() => beginOf(start), [start]);
  const [cfg, setCfgState] = useState(loadSettings);
  const setCfg = (patch) => setCfgState((old) => {
    const n = { ...old, ...patch };
    try { localStorage.setItem(STORE, JSON.stringify(n)); } catch (e) { /* private mode */ }
    return n;
  });
  const wind = useMemo(() => (cfg.wind === 'set' ? { from: cfg.windFrom, kt: cfg.windKt } : null), [cfg.wind, cfg.windFrom, cfg.windKt]);
  const [deck, setDeck] = useState(first.deck);
  // Seconds the clock has run on deck, where the aircraft's own does not.
  const deckT = useRef(0);

  const avFor = (onDeck) => ({ fms: true, source: onDeck ? 'VOR1' : 'FMS', preset: onDeck ? 'FMS' : 'VOR1', brg1: 'VOR1' });
  const [avState, avDispatch] = useAvionics(avFor(first.deck));
  const [course, setCourse] = useState(() => heading360(first.s0.hdg));
  const [hdgBug, setHdgBug] = useState(() => heading360(first.s0.hdg));
  const [spdBug, setSpdBug] = useState(NAV_IAS);
  const [altBug, setAltBug] = useState(first.alt);
  const [track, setTrack] = useState(() => [{ x: first.s0.x, y: first.s0.y }]);
  const [centre, setCentre] = useState(() => ({ x: first.s0.x, y: first.s0.y }));
  const [optsOpen, setOptsOpen] = useState(false);

  const [fgs, setFgs] = useState(fgsInit);
  const fgsLive = useRef(fgs);
  const bugsLive = useRef(null);
  const avLive = useRef(avState);
  avLive.current = avState;
  const courseLive = useRef(course);
  courseLive.current = course;
  const windLive = useRef(wind);
  windLive.current = wind;
  const deckLive = useRef(deck);
  deckLive.current = deck;
  const vertLive = useRef(null);
  bugsLive.current = { hdg: hdgBug, alt: altBug, spd: spdBug };

  // What the FMS knows of the aircraft `a`.
  const ctxOf = (a) => {
    const tas = tasOf(a.ias, a.alt);
    const g = groundTrack(a.hdg, tas, windLive.current);
    const st = avLive.current;
    return {
      f: F, ac: deckLive.current ? { ...a, t: a.t + deckT.current } : a, gs: g.gs, track: g.track, tas, onGround: deckLive.current,
      pre: bugsLive.current.alt, vert: vertLive.current, wind: windLive.current, fuelFlow: fuelFlowOf(a),
      radios: { nav1: st.nav1.active, nav2: st.nav2.active },
    };
  };
  const fms = useFms(first.fms, ctxOf, (o) => avDispatch({ type: 'tune', radio: o.type, field: 'active', value: o.freq }));

  // The NAV source as NAV and APPR fly it: the FMS's own reading, or a radio's.
  const readAv = (a) => avRead(avLive.current, a, courseLive.current, a.t, 0, 0, { frame: F }, deckLive.current ? null : fms.guide(a).nav);
  const navFor = (a) => {
    const st = avLive.current;
    const r = readAv(a).nav;
    if (st.source === 'FMS') return { ...r, hdg: a.hdg };
    const freq = st.source === 'TCN' ? st.tacan : st.source === 'VOR2' ? st.nav2.active : st.nav1.active;
    return { ...r, key: `${st.source}:${freq}`, crs: courseLive.current, hdg: a.hdg };
  };
  const bugsFor = (a) => ({ ...bugsLive.current, nav: navFor(a), vnav: deckLive.current ? null : fms.guide(a).vnav });
  const guide = (a, dt) => {
    const n = fgsStep(fgsLive.current, a, bugsFor(a), false, dt);
    if (n !== fgsLive.current) {
      fgsLive.current = n;
      setFgs(n);
    }
    return n.ap ? n.cmd : null;
  };
  const [limits, setLimits] = useState(true);
  const mapZoom = useMapZoom();
  const { live, s, setS, set, aim, playing, setPlaying, nudge, put, change } = useBiControls({
    limits,
    start: first.s0, single: false, drift: opt.drift && !deck, tune: opt.tune, speed: cfg.speed, wind, guide, locked: fgs.ap,
    onLocked: (key, way) => (key === 'bank' ? setHdgBug((h) => heading360(h + way)) : live.current.fgsDo('WHEEL', way)),
  });
  const fgsDo = (id, by) => {
    if (deckLive.current) return;
    const a = live.current.s;
    const b = bugsFor(a);
    const n = fgsStep(fgsPress(fgsLive.current, id, a, by, b.alt, b.nav), a, b, false);
    fgsLive.current = n;
    setFgs(n);
    if (id === 'FLC' && n.vert === 'FLC') setSpdBug(Math.round(a.ias));
    if (id === 'GA') fms.set(fmsGoAround(fms.live.current));
  };
  live.current.fgsDo = fgsDo;
  const setPreselect = (v) => {
    setAltBug(v);
    bugsLive.current = { ...bugsLive.current, alt: v };
    fgsDo('PRESELECT');
  };
  if (live.current.track == null) Object.assign(live.current, { track, sampled: 0, centre });

  // Each step flown: the FMS's own step, the track, and the map kept round the aircraft.
  live.current.onTick = (v, from, dt) => {
    fms.tick(v.s, dt);
    if (v.s.t - v.sampled >= 1) {
      v.sampled = v.s.t;
      v.track = [...v.track.slice(-20000), { x: v.s.x, y: v.s.y }];
      setTrack(v.track);
      if (Math.abs(v.s.x - v.centre.x) > 14 || Math.abs(v.s.y - v.centre.y) > 7) {
        v.centre = { x: v.s.x, y: v.s.y };
        setCentre(v.centre);
      }
    }
  };
  // On deck the aircraft does not fly, and the FMS's clock runs by the wall's.
  const { tick: fmsTick } = fms;
  useEffect(() => {
    if (!deck) return undefined;
    if (playing) setPlaying(false);
    const id = setInterval(() => {
      deckT.current += 1;
      fmsTick(live.current.s, 1);
    }, 1000);
    return () => clearInterval(id);
  }, [deck, playing, setPlaying, fmsTick, live]);

  const place = (s0) => {
    put(s0);
    Object.assign(live.current, { track: [{ x: s0.x, y: s0.y }], sampled: 0, centre: { x: s0.x, y: s0.y } });
    setTrack(live.current.track);
    setCentre(live.current.centre);
    mapZoom.jumped();
  };
  const restart = () => {
    const b = beginOf(start);
    deckT.current = 0;
    deckLive.current = b.deck;
    setDeck(b.deck);
    place(b.s0);
    fms.set(b.fms);
    avDispatch({ type: 'reset', init: avFor(b.deck) });
    setCourse(heading360(b.s0.hdg));
    setHdgBug(heading360(b.s0.hdg));
    setAltBug(b.alt);
    setSpdBug(NAV_IAS);
    fgsLive.current = fgsInit();
    setFgs(fgsLive.current);
    setPlaying(false);
  };
  // Take off: off the departure end of the plan's runway, climbing out on its heading.
  const takeOff = () => {
    const r = runwayOf(fms.live.current.act);
    const at = along(r.at, r.crs, r.length + TAKEOFF.past);
    const level = navStart({ start: { x: at.x, y: at.y, hdg: heading360(r.crs) } }, r.elev + TAKEOFF.agl);
    const t = { ...level, t: live.current.s.t + deckT.current };
    const slow = slewed(t, { ...live.current.set, torque: t.torque, bank: 0, nose: t.nose }, { ias: TAKEOFF.ias });
    deckT.current = 0;
    deckLive.current = false;
    setDeck(false);
    put(slow.s, slow.set, { ...aim, ...slow.aim });
    Object.assign(live.current, { track: [{ x: at.x, y: at.y }], sampled: slow.s.t, centre: { x: at.x, y: at.y } });
    setTrack(live.current.track);
    setCentre(live.current.centre);
    setHdgBug(heading360(r.crs));
    setSpdBug(TAKEOFF.ias);
    mapZoom.jumped();
    setPlaying(true);
  };
  const clearTrack = () => {
    const { x, y } = live.current.s;
    live.current.track = [{ x, y }];
    setTrack(live.current.track);
  };
  const slew = (patch) => {
    if (deckLive.current) return;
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

  const ctx = ctxOf(s);
  const guideNow = deck ? { nav: null, vnav: null } : fms.guide(s);
  const av = avRead(avState, s, course, s.t, 0, 0, { frame: F }, guideNow.nav);
  const pfdAv = { ...av.pfd, key: (id) => avDispatch({ type: 'key', id, t: live.current.s.t }) };
  const bugs = { hdg: hdgBug, alt: altBug, spd: spdBug, nav: navFor(s), vnav: guideNow.vnav };
  const fgsNow = fgsRead(fgs, s, bugs);
  vertLive.current = fgsNow.vert ? fgsNow.vert.text : null;
  const view = fmsRead(fms.st, ctx);
  const route = fmsRoute(fms.st, ctx);
  const warning = deck ? { warn: false, buffet: false } : stallOf(s);
  // Parked, the instruments read a parked aircraft.
  const shown = deck ? { ...s, ias: 0, vs: 0, vsi: 0, nose: 0, bank: 0, accel: 0 } : s;
  const setAlt = (by) => setPreselect(clamp(altBug + by, LIMITS.alt));
  const setSpd = (by) => setSpdBug(Math.max(60, Math.min(250, spdBug + by)));
  const center = { ...centre, half: 12 };
  const fmsVnavAlt = fms.st.act.legs.length > 1 && guideNow.vnav ? guideNow.vnav.alt : null;

  return (
    <div className="bi-page bi-page--cdu">
      <div className="bi-bar">
        {menu}
        <span className="bi-bar-run">
          <label className="inav-check">
            <input type="checkbox" checked={opt.drift} onChange={(e) => setOpt({ ...opt, drift: e.target.checked })} />
            Random drift
          </label>
          {deck
            ? <button type="button" className="inav-btn inav-btn--go" onClick={takeOff}>Take off</button>
            : <button type="button" className="inav-btn inav-btn--go" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>}
          <button type="button" className="inav-btn" onClick={restart}>Restart</button>
          <select className="inav-select" aria-label="Speed" value={cfg.speed} onChange={(e) => { setCfg({ speed: Number(e.target.value) }); e.target.blur(); }}>
            {SPEEDS.map((x) => <option key={x} value={x}>{x}×</option>)}
          </select>
        </span>
      </div>

      <div className="bi-map-box">
        {cfg.showMap && (
          <div className="bi-navmap" ref={mapZoom.ref}>
            <ApchMap
              frame={F}
              center={center}
              extent={center.half}
              s={s}
              track={track}
              showTrack={cfg.showTrack}
              chart={cfg.chart}
              spider={null}
              trueNorth={cfg.north === 'true'}
              aircraft={T44C_PLANE}
              onMove={playing || deck ? null : (p) => slew({ x: p.x, y: p.y })}
              label="Map: the FMS's flight plan, the stations round it and the T-44C"
              zoom={mapZoom.zoom}
              centre={mapZoom.centre}
            >
              <Route route={route} show={cfg.showRoute} />
              <MapStations frame={F} fs={0.55} skip={[]} near={centre} reach={60} />
            </ApchMap>
          </div>
        )}
        {cfg.showMap && !playing && !deck && <span className="inav-map-tip bi-map-tip">Drag the T-44C to reposition</span>}
        <span className="bi-map-toggle">
          <button type="button" className="inav-btn inav-btn--small" onClick={() => setCfg({ showMap: !cfg.showMap })}>
            {cfg.showMap ? 'Hide map' : 'Show map'}
          </button>
          {cfg.showMap && <ZoomButtons z={mapZoom} />}
        </span>
      </div>

      <div className="bi-cockpit bi-cockpit--nav bi-cockpit--fms">
        <div className="bi-instr-col">
          <Fgp st={fgs} onPress={fgsDo} onHdgSync={() => setHdgBug(heading360(s.hdg))} />
          <div className="bi-pfd-row">
            <div className={`bi-instr${warning.buffet && playing ? ' bi-instr--buffet' : ''}`}>
              <Pfd
                s={shown}
                fgs={fgsNow}
                et={av.et}
                hdgBug={hdgBug}
                course={course}
                iasBug={spdBug}
                altBug={altBug}
                vnavAlt={fmsVnavAlt}
                nav={av.nav}
                brgs={av.brgs}
                av={pfdAv}
                track={ctx.track}
                wind={wind}
                min={av.min}
                route={route}
                places={mapPlaces(ctx.f)}
                onSlew={playing || deck ? null : (h) => slew({ hdg: h })}
              />
            </div>
            <Dcp av={avState} dispatch={avDispatch} s={s} playing={playing} onPause={() => setPlaying(false)} onSlew={slew} />
          </div>
          <p className={playing || deck ? 'bi-instr-tip bi-instr-tip--hidden' : 'bi-instr-tip'}>Paused: turn the compass card to change heading.</p>
        </div>
        <div className="bi-side bi-side--cdu">
          <Cdu view={view} onKey={(k) => fms.key(k, live.current.s)} />
          {deck && <p className="bi-fms-note">Parked at Navy Corpus. Set the FMS up, then Take off.</p>}
        </div>
        <div className="bi-under">
          <div className="bi-under-col">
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
          </div>
          <section className="bi-panel bi-panel--nonext">
            <ControlRows
              aim={aim}
              showSet={opt.showSet}
              nudge={deck ? () => {} : nudge}
              locked={fgs.ap ? { bank: true, nose: true } : {}}
              held={fgs.ap ? { bank: 'AP', nose: 'AP' } : {}}
              onToggleSet={() => setOpt({ ...opt, showSet: !opt.showSet })}
            />
            <div className="bi-config" role="group" aria-label="Flaps and gear">
              <Choice label="Flaps" value={set.flaps} options={FLAPS} onChange={(v) => change({ flaps: v })} />
              <button type="button" className="inav-btn bi-btn" aria-pressed={set.gear} onClick={() => change({ gear: !set.gear })}>
                {set.gear ? 'Gear up' : 'Gear down'}
              </button>
              <button type="button" className="inav-btn bi-btn" onClick={() => fgsDo('GA')}>Go around</button>
            </div>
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
            <div className="bi-clock">
              <span className="inav-clock-time" aria-label="Stopwatch">{clock(av.et || 0)}</span>
              <button type="button" className="inav-btn inav-btn--small" onClick={() => avDispatch({ type: 'et', op: 'toggle', t: s.t })}>
                {av.running ? 'Stop' : 'Start'}
              </button>
              <button type="button" className="inav-btn inav-btn--small" onClick={() => avDispatch({ type: 'et', op: 'reset', t: s.t })}>Reset</button>
            </div>
          </section>
          <Rtu av={avState} dispatch={avDispatch} near={airport(HOME)} />
          <button type="button" className="inav-btn bi-fold-toggle" aria-expanded={optsOpen} aria-controls="bi-fmsopts" onClick={() => setOptsOpen(!optsOpen)}>
            {optsOpen ? 'Hide wind and map' : 'Wind and map'}
          </button>
          {optsOpen && (
            <section className="bi-panel bi-navopts" id="bi-fmsopts">
              <div className="bi-optrow" role="group" aria-label="Wind">
                <span className="bi-control-name">Wind</span>
                <select className="inav-select" aria-label="Wind" value={cfg.wind} onChange={(e) => setCfg({ wind: e.target.value })}>
                  <option value="off">None</option>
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
                <label className="inav-check"><input type="checkbox" checked={cfg.showRoute} onChange={(e) => setCfg({ showRoute: e.target.checked })} />Flight plan</label>
                <label className="inav-check"><input type="checkbox" checked={cfg.showTrack} onChange={(e) => setCfg({ showTrack: e.target.checked })} />Track</label>
                <button type="button" className="inav-btn inav-btn--small" onClick={clearTrack}>Clear</button>
              </div>
              <p className="bi-plate-source">{cycleNote}</p>
            </section>
          )}
        </div>
      </div>
      <DriftMenu tune={opt.tune} on={opt.drift} onChange={(tune) => setOpt({ ...opt, tune })} />
    </div>
  );
}
