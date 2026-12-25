import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import NavMap, { CHARTS, chartOf } from '../inav/NavMap';
import MapStations from './MapStations';
import { distance, extentOf, groundTrack, heading360, hintArc, holdEntry, leadDme, leadRadial, NAMED_FIXES, STATION_HOLDS, nextTask, pencil, progress, radialOf, scenario, unlike } from '../inav/inavModel';
import { CustomTask, Hints, hintUse } from '../inav/TaskTools';
import { T44C } from '../practice/t44c/pattern/PatternWork';
import { ControlRows, CourseBox, DriftMenu, NumBox } from './ControlPanel';
import Pfd from './Pfd';
import Torquemeter from './Torquemeter';
import { LIMITS, clamp, slewed, stallOf, tasOf } from './biModel';
import { NAV_IAS, kindsOf, navStart } from './navTask';
import { inFrame } from './approachModel';
import { NAVDATA } from './navdb';
import { avRead, useAvionics, indicated } from './avionics';
import { Dcp, Rtu } from './Dcp';
import Fgp from './Fgp';
import { fgsInit, fgsPress, fgsRead, fgsSlew, fgsStep } from './fgs';
import { MAGVAR } from './plates';
import useBiControls from './useBiControls';
import { ZoomButtons, useMapZoom } from '../inav/MapZoom';

// The Primary trainer's frame: CRP's 9° declination north up.
const CRP_AT = NAVDATA.navaids.CRP;
const NORTH = 9;

// The navigation tasks on the BI page (/t44c/bi): radial intercepts, point to point, arcing and
// holding round CRP, as the Primary trainer sets them (inav/inavModel.js), flown on the T-44C's
// torque, AOB and nose with its PFD. ALT and HDG take the nose and the bank when chosen.
// The site sets the task and says when it is done; nothing is graded.

const SPEEDS = [1, 2, 5, 10];
const STORE = 'biNavSettings';
const MIN_D = [2, 5, 8, 10];
const MAX_D = [10, 15, 20, 25, 30];
const DEFAULTS = { speed: 1, wind: 'off', windFrom: 270, windKt: 15, chart: 'ifr', spider: false, north: 'true', showTrack: true, showMap: true, minD: 5, maxD: 20, v: 2 };
const loadNav = () => {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) || '{}');
    const out = { ...DEFAULTS, ...v };
    if (!['off', 'set', 'random'].includes(out.wind)) out.wind = 'off';
    if (!SPEEDS.includes(out.speed)) out.speed = 1;
    // Settings saved before the IFR low and true north defaults take them, once.
    if (!(out.v >= 2)) { out.chart = DEFAULTS.chart; out.north = DEFAULTS.north; out.v = 2; }
    return out;
  } catch (e) {
    return { ...DEFAULTS };
  }
};

let serial = 0;
const dressed = (task, wind) => ({
  ...task,
  id: (serial += 1),
  extent: Math.ceil(extentOf(task) / 5) * 5,
  randomWind: wind || { from: (Math.floor(Math.random() * 36) + 1) * 10, kt: 5 + Math.floor(Math.random() * 26) },
});
const CRP_FIXES = { fixes: NAMED_FIXES.CRP, stationHold: STATION_HOLDS.CRP, stationName: 'CRP' };
const newTask = (id, opts, prev = null) => {
  const kinds = kindsOf(id);
  return dressed(unlike(prev, () => scenario(kinds[Math.floor(Math.random() * kinds.length)], { ...opts, ...CRP_FIXES })));
};


const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const T44C_PLANE = <g transform="rotate(-90) scale(0.054)"><T44C aob={0} /></g>;

export default function BiNav({ pattern, menu, opt, setOpt }) {
  const [nav, setNavState] = useState(loadNav);
  const setNav = (patch) => setNavState((old) => {
    const n = { ...old, ...patch };
    try { localStorage.setItem(STORE, JSON.stringify(n)); } catch (e) { /* private mode */ }
    return n;
  });
  const [task, setTask] = useState(() => newTask(pattern, nav));
  const wind = useMemo(() => {
    if (nav.wind === 'set') return { from: nav.windFrom, kt: nav.windKt };
    if (nav.wind === 'random') return task.randomWind;
    return null;
  }, [task, nav.wind, nav.windFrom, nav.windKt]);

  const [hdgBug, setHdgBug] = useState(() => heading360(task.start.hdg));
  const [spdBug, setSpdBug] = useState(NAV_IAS);
  const [altBug, setAltBug] = useState(() => navStart(task).alt);
  const [course, setCourse] = useState(360);
  const [track, setTrack] = useState(() => [{ x: task.start.x, y: task.start.y }]);
  const [doneCount, setDoneCount] = useState(0);
  const [hints, setHints] = useState({});
  const [custom, setCustom] = useState(false);
  const [optsOpen, setOptsOpen] = useState(false);
  const [avState, avDispatch] = useAvionics();

  // The flight guidance (fgs.js): the FGP's modes, the flight director and the autopilot, which
  // flies the bank and nose in place of the buttons.
  const [fgs, setFgs] = useState(fgsInit);
  const fgsLive = useRef(fgs);
  const bugsLive = useRef(null);
  const avLive = useRef(avState);
  avLive.current = avState;
  const courseLive = useRef(course);
  courseLive.current = course;
  // The NAV source as NAV and APPR fly it (fgs.js): its reading, the course and heading in its
  // frame, and what it is tuned to, so a change of source or frequency drops the mode.
  const navFor = (a) => {
    const r = avRead(avLive.current, inFrame(a, NORTH), courseLive.current, a.t, MAGVAR - NORTH).nav;
    const st = avLive.current;
    const freq = st.source === 'TCN' ? st.tacan : st.source === 'VOR2' ? st.nav2.active : st.nav1.active;
    return { ...r, key: `${st.source}:${freq}`, crs: courseLive.current, hdg: inFrame(a, NORTH).hdg };
  };
  bugsLive.current = { hdg: hdgBug, alt: altBug, spd: spdBug };
  const guide = (a, dt) => {
    const n = fgsStep(fgsLive.current, indicated(avLive.current, a), { ...bugsLive.current, nav: navFor(a) }, false, dt);
    if (n !== fgsLive.current) {
      fgsLive.current = n;
      setFgs(n);
    }
    return n.ap ? n.cmd : null;
  };
  // On whenever the page opens, so never saved.
  const [limits, setLimits] = useState(true);
  const mapZoom = useMapZoom();
  // A new task, chained or asked for, puts the zoomed map back on the aircraft.
  const { jumped } = mapZoom;
  useEffect(() => { jumped(); }, [task, jumped]);
  const { live, s, setS, aim, playing, setPlaying, nudge, put } = useBiControls({
    limits,
    start: navStart(task), single: false, drift: opt.drift, tune: opt.tune, speed: nav.speed, wind, guide, locked: fgs.ap,
    // Under AP, A and D turn the heading bug a degree, W and S the pitch wheel a click.
    onLocked: (key, way) => (key === 'bank' ? setHdgBug((h) => heading360(h + way)) : live.current.fgsDo('WHEEL', way)),
  });
  const fgsDo = (id, by) => {
    const a = live.current.s;
    const nav = navFor(a);
    const i = indicated(avLive.current, a);
    const n = fgsStep(fgsPress(fgsLive.current, id, i, by, bugsLive.current.alt, nav), i, { ...bugsLive.current, nav }, false);
    fgsLive.current = n;
    setFgs(n);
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
    fgsDo('PRESELECT');
  };
  live.current.kinds = kindsOf(pattern);
  live.current.opts = { minD: nav.minD, maxD: nav.maxD, ...CRP_FIXES };
  if (live.current.task == null) Object.assign(live.current, { task, prog: null, track, sampled: 0 });


  // Each step flown: is the task done, and the track.
  live.current.onTick = (v) => {
    const g = groundTrack(v.s.hdg, tasOf(v.s.ias, v.s.alt), v.wind);
    v.prog = progress(v.task, v.prog, v.s, g.track);
    if (v.prog.done) {
      const next = dressed(nextTask(v.task, v.s, v.kinds, v.opts), v.task.randomWind);
      v.task = next;
      v.prog = null;
      setTask(next);
      setHints({});
      setDoneCount((c) => c + 1);
    }
    if (v.s.t - v.sampled >= 1) {
      v.sampled = v.s.t;
      v.track = [...v.track.slice(-20000), { x: v.s.x, y: v.s.y }];
      setTrack(v.track);
    }
  };

  // A fresh task: the aircraft at its start, paused.
  const fresh = useCallback(() => {
    const t = newTask(pattern, live.current.opts, live.current.task);
    const s0 = navStart(t);
    put(s0);
    Object.assign(live.current, { task: t, prog: null, track: [{ x: s0.x, y: s0.y }], sampled: 0 });
    setTask(t);
    setTrack(live.current.track);
    setHints({});
    setDoneCount(0);
    setHdgBug(heading360(t.start.hdg));
    setAltBug(s0.alt);
    fgsReset();
    avDispatch({ type: 'et', op: 'reset', t: 0 });
    setPlaying(false);
  }, [pattern, put, live, setPlaying, avDispatch]);
  const firstPattern = useRef(pattern);
  useEffect(() => {
    if (firstPattern.current !== pattern) { firstPattern.current = pattern; fresh(); }
  }, [pattern, fresh]);

  // Slewing, only while paused (as on the Primary trainer): the aircraft dragged on the map, the
  // compass card turned, or the DCP's SLEW. The track starts again from a new position.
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

  // Custom task: flown whatever the menu picked; the task after it follows the menu again.
  const startCustom = (t0) => {
    const t = { ...dressed(t0), custom: true };
    const s0 = navStart(t);
    put(s0);
    Object.assign(live.current, { task: t, prog: null, track: [{ x: s0.x, y: s0.y }], sampled: 0 });
    setTask(t);
    setTrack(live.current.track);
    setHints({});
    setDoneCount(0);
    setHdgBug(heading360(t.start.hdg));
    setAltBug(s0.alt);
    fgsReset();
    avDispatch({ type: 'et', op: 'reset', t: 0 });
    setPlaying(false);
    setCustom(false);
  };

  const tas = tasOf(s.ias, s.alt);
  const g = groundTrack(s.hdg, tas, wind);
  const hinted = (k) => !!hints[k] && !hintUse(k, task);
  // The 20° heading arc holds the no-wind heading to the fix; it moves only when that heading
  // nears its edge.
  const arcLo = useRef({ task: null, lo: null });
  if (arcLo.current.task !== task) arcLo.current = { task, lo: null };
  if (task.fix) arcLo.current.lo = hintArc(arcLo.current.lo, pencil(s, task.fix).heading);
  const hsiHints = {
    ruler: hinted('ruler'),
    pencil: hinted('pencil'),
    arc: hinted('arc'),
    leadRadial: hinted('leadRadial') ? { full: leadRadial(task, g.gs), half: leadRadial(task, g.gs, true) } : null,
    leadDme: hinted('leadDme') ? { full: leadDme(task, g.gs), half: leadDme(task, g.gs, true) } : null,
  };
  // The holding entry for the heading the aircraft would reach the fix on, kept once within 2 NM.
  const entryHdg = useRef({ task: null, hdg: null });
  if (entryHdg.current.task !== task) entryHdg.current = { task, hdg: null };
  if (task.hold && (entryHdg.current.hdg == null || distance(s, task.fix) > 2)) entryHdg.current.hdg = pencil(s, task.fix).heading;
  const entry = hinted('entry') ? holdEntry(task.hold, entryHdg.current.hdg, tas) : null;

  // The radios and the PFD's keys, read in the approach model's frame and turned back to this one.
  const av = avRead(avState, inFrame(s, NORTH), course, s.t, MAGVAR - NORTH);
  const watchTime = av.et || 0;
  const pfdAv = { ...av.pfd, key: (id) => avDispatch({ type: 'key', id, t: live.current.s.t }) };
  const warning = stallOf(s);
  const setAlt = (by) => setPreselect(clamp(altBug + by, LIMITS.alt));
  // The airspeed bug, set in 5 knots (a NAV_IAS start).
  const setSpd = (by) => setSpdBug(Math.max(60, Math.min(250, spdBug + by)));
  const mapPlane = useMemo(() => T44C_PLANE, []);

  return (
    <div className="bi-page">
      <div className="bi-bar">
        {menu}
        <span className="bi-bar-run">
          <label className="inav-check">
            <input type="checkbox" checked={opt.drift} onChange={(e) => setOpt({ ...opt, drift: e.target.checked })} />
            Random drift
          </label>
          <button type="button" className="inav-btn inav-btn--go" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
          <select className="inav-select" aria-label="Speed" value={nav.speed} onChange={(e) => { setNav({ speed: Number(e.target.value) }); e.target.blur(); }}>
            {SPEEDS.map((x) => <option key={x} value={x}>{x}×</option>)}
          </select>
        </span>
      </div>

      <div className="inav-clearance">
        <div>
          <span className="inav-clearance-label">
            Clearance
            {doneCount > 0 && <span className="inav-done">{`✓ ${doneCount} done`}</span>}
          </span>
          <p key={task.id} className={doneCount > 0 ? 'inav-clearance-text inav-clearance-text--new' : 'inav-clearance-text'}>{task.clearance}</p>
        </div>
        <span className="inav-clearance-buttons">
          <button type="button" className="inav-btn" onClick={fresh}>New task</button>
          <button type="button" className="inav-btn" aria-expanded={custom} onClick={() => setCustom(!custom)}>Custom task</button>
        </span>
      </div>
      {custom && <CustomTask onStart={startCustom} onClose={() => setCustom(false)} />}

      <div className="bi-map-box">
        {nav.showMap && (
          <div className="bi-navmap" ref={mapZoom.ref}>
            <NavMap
              task={task}
              s={s}
              track={track}
              tas={tas}
              showTrack={nav.showTrack}
              chart={nav.chart}
              spider={nav.spider}
              trueNorth={nav.north === 'true'}
              hints={{ pattern: hinted('pattern'), entry: !!entry }}
              entry={entry}
              aircraft={mapPlane}
              onMove={playing ? null : (p) => slew({ x: p.x, y: p.y })}
              label="Map: CRP VORTAC, the stations round it, the task and the T-44C"
              zoom={mapZoom.zoom}
              centre={mapZoom.centre}
            >
              <MapStations north={NORTH} fs={task.extent * 0.045} near={{ x: 0, y: 0 }} reach={40} />
            </NavMap>
          </div>
        )}
        {nav.showMap && !playing && <span className="inav-map-tip bi-map-tip">Drag the T-44C to reposition</span>}
        <span className="bi-map-toggle">
          <button type="button" className="inav-btn inav-btn--small" onClick={() => setNav({ showMap: !nav.showMap })}>
            {nav.showMap ? 'Hide map' : 'Show map'}
          </button>
          {nav.showMap && <ZoomButtons z={mapZoom} />}
        </span>
      </div>

      <div className="bi-cockpit bi-cockpit--nav">
        <div className="bi-instr-col">
          <Fgp st={fgs} onPress={fgsDo} onHdgSync={() => setHdgBug(heading360(s.hdg))} />
          <div className="bi-pfd-row">
            <div className={`bi-instr${warning.buffet && playing ? ' bi-instr--buffet' : ''}`}>
              <Pfd
                s={s}
                fgs={fgsRead(fgs, indicated(avState, s), { hdg: hdgBug, alt: altBug, spd: spdBug, nav: navFor(s) })}
                et={av.et}
                hdgBug={hdgBug}
                course={course}
                iasBug={spdBug}
                altBug={altBug}
                nav={av.nav}
                brgs={av.brgs}
                min={av.min}
                av={pfdAv}
                track={g.track}
                wind={wind}
                hints={hsiHints}
                task={task}
                radial={radialOf(s)}
                arcLo={arcLo.current.lo}
                onSlew={playing ? null : (h) => slew({ hdg: h })}
              />
            </div>
            <Dcp av={avState} dispatch={avDispatch} s={s} playing={playing} onPause={() => setPlaying(false)} onSlew={slew} />
          </div>
          <p className={playing ? 'bi-instr-tip bi-instr-tip--hidden' : 'bi-instr-tip'}>Paused: turn the compass card to change heading.</p>
          <button type="button" className="inav-btn bi-fold-toggle" aria-expanded={optsOpen} aria-controls="bi-navopts" onClick={() => setOptsOpen(!optsOpen)}>
            {optsOpen ? 'Hide wind, map and hints' : 'Wind, map and hints'}
          </button>
        </div>
        <div className="bi-side">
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
              <button type="button" className="inav-btn bi-btn" onClick={() => setAlt(-500)}>−500</button>
              <NumBox value={altBug} onSet={setPreselect} label="Altitude bug" min={LIMITS.alt[0]} max={LIMITS.alt[1]} step={100} />
              <button type="button" className="inav-btn bi-btn" onClick={() => setAlt(500)}>+500</button>
            </div>
            <label className="bi-control">
              <span className="bi-control-name">CRS</span>
              <span className="bi-control-mid"><CourseBox value={course} onSet={setCourse} /></span>
            </label>
          </section>
          <Rtu av={avState} dispatch={avDispatch} near={CRP_AT} />
        </div>
          {optsOpen && (
            <section className="bi-panel bi-navopts" id="bi-navopts">
              <div className="bi-optrow" role="group" aria-label="Wind">
                <span className="bi-control-name">Wind</span>
                <select className="inav-select" aria-label="Wind" value={nav.wind} onChange={(e) => setNav({ wind: e.target.value })}>
                  <option value="off">None</option>
                  <option value="random">Random</option>
                  <option value="set">Set</option>
                </select>
                {nav.wind === 'set' && (
                  <>
                    <CourseBox value={nav.windFrom} onSet={(v) => setNav({ windFrom: v })} label="Wind from" />
                    <input
                      className="inav-num-input bi-course"
                      aria-label="Wind knots"
                      inputMode="numeric"
                      value={nav.windKt}
                      onChange={(e) => setNav({ windKt: Math.min(60, Number(e.target.value.replace(/\D/g, '').slice(0, 2)) || 0) })}
                    />
                    <span>kt</span>
                  </>
                )}
              </div>
              <div className="bi-optrow" role="group" aria-label="Map">
                <select className="inav-select" value={nav.north} onChange={(e) => setNav({ north: e.target.value })} aria-label="Map orientation">
                  <option value="magnetic">Magnetic north up</option>
                  <option value="true">True north up</option>
                </select>
                <select className="inav-select" value={chartOf(nav.chart) || 'none'} onChange={(e) => setNav({ chart: e.target.value })} aria-label="Chart under the map">
                  {Object.entries(CHARTS).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
                  <option value="none">No chart</option>
                </select>
                <label className="inav-check"><input type="checkbox" checked={nav.spider} onChange={(e) => setNav({ spider: e.target.checked })} />Spiderweb</label>
                <label className="inav-check"><input type="checkbox" checked={nav.showTrack} onChange={(e) => setNav({ showTrack: e.target.checked })} />Track</label>
                <button type="button" className="inav-btn inav-btn--small" onClick={clearTrack}>Clear</button>
              </div>
              <div className="bi-optrow" role="group" aria-label="Start distance">
                <span className="inav-unit">Start DME</span>
                <select className="inav-select" value={nav.minD} onChange={(e) => setNav({ minD: Number(e.target.value) })} aria-label="Nearest start, NM from CRP">
                  {MIN_D.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
                <span className="inav-unit">to</span>
                <select className="inav-select" value={nav.maxD} onChange={(e) => setNav({ maxD: Number(e.target.value) })} aria-label="Farthest start, NM from CRP">
                  {MAX_D.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
                <span className="inav-unit">NM, next task</span>
              </div>
              <Hints task={task} hints={hints} setHints={setHints} />
            </section>
          )}
      </div>
      <DriftMenu tune={opt.tune} on={opt.drift} onChange={(tune) => setOpt({ ...opt, tune })} />
    </div>
  );
}
