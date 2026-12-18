import React, { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import Hsi from './Hsi';
import NavMap, { CHARTS, chartOf } from './NavMap';
import { Check, CustomTask, Hints, KIND_LABELS, hintUse } from './TaskTools';
import { ZoomButtons, useMapZoom } from './MapZoom';
import {
  KINDS, NAMED_FIXES, RATES, STATION_HOLDS, SRT, STATIONS, distance, extentOf, fmt3, groundTrack, heading360, hintArc, holdEntry, leadDme, leadRadial, nextTask, pencil, progress,
  scenario, step,
} from './inavModel';

// Instrument Navigation (/primary/inav): radial intercepts, point to point, arcing and holding
// round CRP. Above the clearance the kind of task: one (round keys) or a mix (checkboxes); the
// map is above the HSI between two control columns. The site sets the task and grades nothing. The aircraft can be slewed while paused, then flown at
// half or full standard rate.

// The old tab paths, read once as the kind to start on.
const TAB_KINDS = { intercepts: 'intercepts', 'point-to-point': 'point', arcing: 'arcing', holding: 'holding', mixed: 'mixed' };

const SPEEDS = [1, 2, 5, 10, 20, 50];
const TAS = [120, 150, 180, 200, 230];
const MIN_D = [2, 5, 8, 10];
const MAX_D = [10, 15, 20, 25, 30];
const TRACK_MAX = 20000;

const DEFAULTS = {
  speed: 2, tas: 200, minD: 5, maxD: 20, v: 3,
  wind: 'off', windFrom: 270, windKt: 15,
  chart: 'ifr', spider: false, showTrack: true, north: 'true', showMap: true,
  mode: 'single', single: 'point', station: 'CRP',
  mix: { intercepts: true, point: true, arcing: true, holding: true },
};

const NO_HINTS = {};
const STORE = 'inavSettings';

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
    // The first version stored wind as off/light/strong.
    if (!['off', 'set', 'random'].includes(saved.wind)) delete saved.wind;
    if (!SPEEDS.includes(saved.speed)) delete saved.speed;
    // 2026-12-17 (the user): the defaults became 2x and 200 knots, for every browser once.
    if (!(saved.v >= 2)) {
      delete saved.speed;
      delete saved.tas;
    }
    // 2026-12-17 (the user): true north up became the default, for every browser once.
    if (!(saved.v >= 3)) delete saved.north;
    saved.v = DEFAULTS.v;
    if (!saved.mix || !KINDS.some((k) => saved.mix[k])) delete saved.mix;
    if (!KINDS.includes(saved.single)) delete saved.single;
    if (!['single', 'mixed'].includes(saved.mode)) delete saved.mode;
    if (!STATIONS[saved.station]) delete saved.station;
    return { ...DEFAULTS, ...saved };
  } catch (e) {
    return { ...DEFAULTS };
  }
}

const KEY_WAYS = {
  arrowleft: ['turn', -1], a: ['turn', -1], arrowright: ['turn', 1], d: ['turn', 1],
  arrowup: ['speed', 1], w: ['speed', 1], arrowdown: ['speed', -1], s: ['speed', -1],
};

// One line, left to right (the user, 2026-12-17): standard rate, half, straight, half, standard.
// Short in the side column; in one column, with the page's width, the longer `wide` labels.
const TURNS = [
  { rate: -SRT, label: 'L', wide: 'L SRT', name: 'Left standard rate turn' },
  { rate: -SRT / 2, label: '½ L', wide: 'L ½', name: 'Left half standard rate turn' },
  { rate: 0, label: 'S', wide: 'S', name: 'Straight, wings level' },
  { rate: SRT / 2, label: '½ R', wide: 'R ½', name: 'Right half standard rate turn' },
  { rate: SRT, label: 'R', wide: 'R SRT', name: 'Right standard rate turn' },
];

const clock = (sec) => {
  const t = Math.max(0, Math.floor(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

// Not buttons: the keys still work just after one was clicked (the space bar plays rather than
// pressing it again). Checkboxes neither.
const isField = (el) => /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'checkbox';

// The kinds of task a tab sets: its own, or on Mixed those ticked.
const kindsFor = (settings) => (settings.mode === 'mixed' ? KINDS.filter((k) => settings.mix[k]) : [settings.single]);

let taskSerial = 0;
const dressed = (task, wind) => ({
  ...task,
  id: (taskSerial += 1),
  extent: Math.ceil(extentOf(task) / 5) * 5,
  randomWind: wind || { from: (Math.floor(Math.random() * 36) + 1) * 10, kt: 5 + Math.floor(Math.random() * 26) },
});

// What a task is drawn from: the start distances and the station's named fixes.
const optsOf = (settings) => ({
  minD: settings.minD, maxD: settings.maxD, fixes: NAMED_FIXES[settings.station] || [],
  stationHold: STATION_HOLDS[settings.station] || null, stationName: settings.station,
});

// A task from a fresh start.
function newTask(settings) {
  const kinds = kindsFor(settings);
  return dressed(scenario(kinds[Math.floor(Math.random() * kinds.length)], optsOf(settings)));
}

// A typed number: what is typed while the box has focus, otherwise the value. `read` turns the
// text into a value or null (refused).
const NumBox = forwardRef(function NumBox({ label, value, show, read, onSet, disabled, title, width = 3, big = false }, ref) {
  const [text, setText] = useState(null);
  const commit = () => {
    const v = read(text);
    setText(null);
    if (v != null) onSet(v);
  };
  return (
    <label className={big ? 'inav-num inav-num--big' : 'inav-num'} title={title}>
      <span>{label}</span>
      <input
        ref={ref}
        className={`inav-num-input inav-num-input--${width}`}
        inputMode="numeric"
        value={text == null ? show(value) : text}
        disabled={disabled}
        onFocus={(e) => { setText(show(value)); e.target.select(); }}
        onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, width))}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      />
    </label>
  );
});

const readHeading = (t) => {
  const n = parseInt(t, 10);
  return n >= 0 && n <= 360 ? heading360(n) : null;
};
const readKnots = (t) => {
  const n = parseInt(t, 10);
  return n >= 0 && n <= 99 ? n : null;
};

// `locked`: kept as it is (the last kind of task left ticked), unlike `disabled`, which reads off.
// The kind of task, above the clearance: one at a time on round keys, or a mix on checkboxes.
function TaskPicker({ settings, set }) {
  const mixed = settings.mode === 'mixed';
  const ticked = KINDS.filter((k) => settings.mix[k]);
  return (
    <div className="inav-tasks" role="group" aria-label="Tasks">
      <div className="inav-mode" role="radiogroup" aria-label="One kind of task or a mix">
        {[['single', 'Single'], ['mixed', 'Mixed']].map(([m, label]) => (
          <button key={m} type="button" role="radio" aria-checked={settings.mode === m} className="inav-mode-btn" onClick={() => set({ mode: m })}>
            {label}
          </button>
        ))}
      </div>
      {KINDS.map((k) => (mixed ? (
        <Check
          key={k}
          label={KIND_LABELS[k]}
          checked={!!settings.mix[k]}
          onChange={(v) => set({ mix: { ...settings.mix, [k]: v } })}
          locked={settings.mix[k] && ticked.length === 1}
          title={settings.mix[k] && ticked.length === 1 ? 'At least one kind of task' : undefined}
        />
      ) : (
        <label key={k} className="inav-check">
          <input type="radio" name="inav-single" checked={settings.single === k} onChange={() => set({ single: k })} />
          <span>{KIND_LABELS[k]}</span>
        </label>
      )))}
      {/* The station flown round: CRP (TW-4) or CEW, Crestview (TW-5). */}
      <select className="inav-select inav-station" value={settings.station} onChange={(e) => { set({ station: e.target.value }); e.target.blur(); }} aria-label="VORTAC">
        {Object.values(STATIONS).map((st) => <option key={st.ident} value={st.ident}>{st.ident}</option>)}
      </select>
    </div>
  );
}

export default function InstrumentNav() {
  const { tab } = useParams();
  const [settings, setSettings] = useState(() => {
    const saved = loadSettings();
    const k = TAB_KINDS[tab];
    if (k === 'mixed') return { ...saved, mode: 'mixed' };
    return k ? { ...saved, mode: 'single', single: k } : saved;
  });
  const set = (patch) => setSettings((old) => ({ ...old, ...patch }));
  const station = STATIONS[settings.station] || STATIONS.CRP;
  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch (e) { /* private mode */ }
  }, [settings]);

  const mapZoom = useMapZoom();
  const [task, setTask] = useState(() => newTask(settings));
  // A new task, chained or asked for, or a restart puts the zoomed map back on the aircraft.
  const { jumped } = mapZoom;
  useEffect(() => { jumped(); }, [task, jumped]);
  const [course, setCourse] = useState(360);
  const [bug, setBug] = useState(() => task.start.hdg);
  const [playing, setPlaying] = useState(false);
  const [s, setS] = useState(() => ({ ...task.start, rate: 0, tas: settings.tas, t: 0 }));
  const [track, setTrack] = useState(() => [{ x: task.start.x, y: task.start.y }]);
  const [watch, setWatch] = useState({ running: false, base: 0, acc: 0 });
  const [hintOn, setHintOn] = useState(NO_HINTS);
  const [doneCount, setDoneCount] = useState(0);
  const [custom, setCustom] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const headingBox = useRef(null);
  const courseBox = useRef(null);
  const bugBox = useRef(null);

  const wind = useMemo(() => {
    if (settings.wind === 'set') return { from: settings.windFrom, kt: settings.windKt };
    if (settings.wind === 'random') return task.randomWind;
    return { from: 360, kt: 0 };
  }, [task, settings.wind, settings.windFrom, settings.windKt]);

  const live = useRef({});
  live.current.speed = settings.speed;
  live.current.wind = wind;
  live.current.kinds = kindsFor(settings);
  live.current.opts = optsOf(settings);
  if (live.current.task !== task) {
    live.current.task = task;
    live.current.prog = null;
  }
  if (!live.current.s) live.current.s = s;
  if (!live.current.track) live.current.track = track;

  // Put the aircraft at a task's start, its track cleared, paused.
  const begin = useCallback((t, tas) => {
    const s0 = { ...t.start, rate: 0, tas, t: 0 };
    live.current.s = s0;
    live.current.track = [{ x: s0.x, y: s0.y }];
    live.current.lastSample = 0;
    setS(s0);
    setTrack(live.current.track);
    setPlaying(false);
    setWatch({ running: false, base: 0, acc: 0 });
    jumped();
  }, [jumped]);

  const fresh = useCallback(() => {
    const t = newTask(settings);
    setTask(t);
    setHintOn(NO_HINTS);
    setDoneCount(0);
    begin(t, settings.tas);
  }, [settings, begin]);

  const startCustom = (t) => {
    // Flown whatever kinds are ticked; the task after it follows the ticks again.
    const task1 = { ...dressed(t), custom: true };
    setTask(task1);
    setHintOn(NO_HINTS);
    setDoneCount(0);
    setCustom(false);
    begin(task1, settings.tas);
  };

  // A new task when the kind changes: Single to Mixed and back, another round key, or the task
  // in hand no longer among those ticked.
  const kindKey = settings.mode === 'mixed' ? 'mixed' : settings.single;
  const firstKind = useRef(kindKey);
  useEffect(() => {
    if (firstKind.current === kindKey) return;
    firstKind.current = kindKey;
    fresh();
  }, [kindKey, fresh]);
  useEffect(() => {
    if (settings.mode === 'mixed' && !settings.mix[task.kind] && !task.custom) fresh();
  }, [settings.mode, settings.mix, task.kind, task.custom, fresh]);

  // TAS applies at once, flying or not.
  useEffect(() => {
    live.current.s = { ...live.current.s, tas: settings.tas };
    setS(live.current.s);
  }, [settings.tas]);

  useEffect(() => {
    if (!playing) return undefined;
    let raf;
    let last = performance.now();
    const tick = (now) => {
      const v = live.current;
      const dt = (Math.min(250, now - last) / 1000) * v.speed;
      last = now;
      // In steps of a second at most, so the track keeps its curve at high speed.
      const n = Math.max(1, Math.ceil(dt));
      let grew = false;
      let done = false;
      for (let i = 0; i < n && !done; i += 1) {
        v.s = step(v.s, dt / n, v.wind);
        v.prog = progress(v.task, v.prog, v.s, groundTrack(v.s.hdg, v.s.tas, v.wind).track);
        done = v.prog.done;
        if (v.s.t - (v.lastSample || 0) >= 1) {
          v.lastSample = v.s.t;
          if (!grew) {
            v.track = v.track.length >= TRACK_MAX ? v.track.slice(1) : v.track.slice();
            grew = true;
          }
          v.track.push({ x: v.s.x, y: v.s.y });
        }
      }
      if (grew) setTrack(v.track);
      setS(v.s);
      if (done) {
        // Done: the next task, flown on from here.
        const next = dressed(nextTask(v.task, v.s, v.kinds, v.opts), v.task.randomWind);
        v.task = next;
        v.prog = null;
        setTask(next);
        setHintOn(NO_HINTS);
        setDoneCount((c) => c + 1);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const setRate = useCallback((rate) => {
    live.current.s = { ...live.current.s, rate };
    setS(live.current.s);
  }, []);

  // Slewing: heading and position, only while paused. The track starts again from there.
  const slew = (patch) => {
    const s1 = { ...live.current.s, ...patch };
    live.current.s = s1;
    if (patch.x != null) {
      live.current.track = [{ x: s1.x, y: s1.y }];
      setTrack(live.current.track);
    }
    setS(s1);
  };

  const clearTrack = () => {
    const { x, y } = live.current.s;
    live.current.track = [{ x, y }];
    setTrack(live.current.track);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isField(e.target)) return;
      if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
        return;
      }
      // Left and right (A and D) step through the turns; up and down (W and S) the clock's
      // speed, not the TAS (the user, 2026-12-17).
      const way = KEY_WAYS[e.key.toLowerCase()];
      if (!way) return;
      e.preventDefault();
      if (way[0] === 'turn') {
        const i = RATES.indexOf(live.current.s.rate);
        setRate(RATES[Math.max(0, Math.min(RATES.length - 1, i + way[1]))]);
      } else {
        setSettings((old) => {
          const i = SPEEDS.indexOf(old.speed);
          return { ...old, speed: SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i + way[1]))] };
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setRate]);

  const { track: gTrack, gs } = groundTrack(s.hdg, s.tas, wind);

  // The 20° heading arc holds the no-wind heading to the fix; it moves only when that heading
  // nears its edge.
  const arcLo = useRef({ task: null, lo: null });
  if (arcLo.current.task !== task) arcLo.current = { task, lo: null };
  if (task.fix) arcLo.current.lo = hintArc(arcLo.current.lo, pencil(s, task.fix).heading);

  const hinted = (k) => !!hintOn[k] && !hintUse(k, task);
  const hints = {
    ruler: hinted('ruler'),
    pencil: hinted('pencil'),
    arc: hinted('arc'),
    pattern: hinted('pattern'),
    entry: hinted('entry'),
    leadRadial: hinted('leadRadial') ? { full: leadRadial(task, gs), half: leadRadial(task, gs, true) } : null,
    leadDme: hinted('leadDme') ? { full: leadDme(task, gs), half: leadDme(task, gs, true) } : null,
  };

  // The holding entry for the heading the aircraft would reach the fix on, kept once it is
  // within 2 NM of the fix so it does not swing about overhead.
  const entryRef = useRef({ task: null, hdg: null });
  if (entryRef.current.task !== task) entryRef.current = { task, hdg: null };
  if (task.hold && (entryRef.current.hdg == null || distance(s, task.fix) > 2)) {
    entryRef.current.hdg = pencil(s, task.fix).heading;
  }
  const entry = useMemo(
    () => (hints.entry && task.hold ? holdEntry(task.hold, entryRef.current.hdg, s.tas) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hints.entry, task, Math.round(entryRef.current.hdg || 0), s.tas],
  );
  const watchTime = watch.acc + (watch.running ? s.t - watch.base : 0);
  const focus = (box) => () => { if (box.current) box.current.focus(); };

  return (
    <div>
      <div className="inav-page">
        <TaskPicker settings={settings} set={set} />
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

        <div className="inav-main">
          {/* Left: the clock, the three headings, the turn. */}
          <aside className="inav-side inav-side--left">
            <section className="inav-clock">
              <span className="inav-clock-time" aria-label="Stopwatch">{clock(watchTime)}</span>
              <div className="inav-clock-buttons">
                <button
                  type="button"
                  className="inav-btn"
                  onClick={() => setWatch(watch.running
                    ? { running: false, base: 0, acc: watchTime }
                    : { running: true, base: s.t, acc: watch.acc })}
                >
                  {watch.running ? 'Stop' : 'Start'}
                </button>
                <button type="button" className="inav-btn" onClick={() => setWatch({ running: watch.running, base: s.t, acc: 0 })}>Reset</button>
              </div>
            </section>
            <section className="inav-headings">
              <NumBox
                ref={headingBox}
                label="Heading"
                value={s.hdg}
                show={fmt3}
                read={readHeading}
                onSet={(h) => slew({ hdg: h })}
                disabled={playing}
                big
                title={playing ? 'Pause to slew the heading' : 'Or turn the compass card, or drag the aircraft on the map'}
              />
              <NumBox ref={bugBox} label="Heading bug" value={bug} show={fmt3} read={readHeading} onSet={setBug} big />
              <NumBox ref={courseBox} label="Course" value={course} show={fmt3} read={readHeading} onSet={setCourse} big />
            </section>
            <section className="inav-turn" role="group" aria-label="Rate of turn">
              <div className="inav-turn-row">
                {TURNS.map((x) => (
                  <button key={x.rate} type="button" className="inav-btn inav-btn--turn" aria-label={x.name} title={x.name} aria-pressed={s.rate === x.rate} onClick={() => setRate(s.rate === x.rate ? 0 : x.rate)}>
                    <span className="inav-turn-short">{x.label}</span>
                    <span className="inav-turn-wide">{x.wide}</span>
                  </button>
                ))}
              </div>
              <span className="inav-keys" aria-hidden="true">A D or ← →</span>
            </section>
          </aside>

          <div className="inav-stage">
            <div className="inav-scope">
              <div className={settings.showMap ? 'inav-map-wrap' : 'inav-map-wrap inav-map-wrap--hidden'} ref={mapZoom.ref}>
                {settings.showMap && (
                  <NavMap
                    task={task}
                    s={s}
                    track={track}
                    tas={s.tas}
                    chart={settings.chart}
                    spider={settings.spider}
                    showTrack={settings.showTrack}
                    trueNorth={settings.north === 'true'}
                    hints={hints}
                    entry={entry}
                    onMove={playing ? null : (p) => slew({ x: p.x, y: p.y })}
                    zoom={mapZoom.zoom}
                    centre={mapZoom.centre}
                    station={station}
                  />
                )}
                {settings.showMap && !playing && <span className="inav-map-tip">Drag T-6 to reposition</span>}
                <span className="inav-map-toggle">
                  {settings.showMap && <ZoomButtons z={mapZoom} />}
                  <button type="button" className="inav-btn inav-btn--small" onClick={() => set({ showMap: !settings.showMap })}>
                    {settings.showMap ? 'Hide map' : 'Show map'}
                  </button>
                </span>
              </div>
              <Hsi
                station={station}
                s={s}
                course={course}
                bug={bug}
                gs={gs}
                track={gTrack}
                wind={wind}
                hints={hints}
                task={task}
                arcLo={arcLo.current.lo}
                onSlew={playing ? null : (h) => slew({ hdg: h })}
                onPick={{ heading: playing ? undefined : focus(headingBox), course: focus(courseBox), bug: focus(bugBox) }}
              />
            </div>
          </div>

          {/* Right: play, then the options (speed, wind, map, hints), folded on a phone. */}
          <aside className="inav-side inav-side--right">
            <section className="inav-side-group inav-transport">
              <div className="inav-side-row">
                <button type="button" className="inav-btn inav-btn--go" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}<span className="bi-key" aria-hidden="true">SPACE</span></button>
                <button type="button" className="inav-btn" onClick={() => begin(task, settings.tas)}>Restart</button>
              </div>
            </section>
            <div className={optionsOpen ? 'inav-options inav-options--open' : 'inav-options'}>
            <button type="button" className="inav-btn inav-options-toggle" aria-expanded={optionsOpen} onClick={() => setOptionsOpen(!optionsOpen)}>
              {optionsOpen ? 'Hide options' : 'Wind, map and hints'}
            </button>
            <section className="inav-side-group inav-speed">
              <label className="inav-field">
                <span>Speed<span className="inav-keys" aria-hidden="true">W S or ↑ ↓</span></span>
                <select className="inav-select" value={settings.speed} onChange={(e) => set({ speed: Number(e.target.value) })}>
                  {SPEEDS.map((x) => <option key={x} value={x}>{x}×</option>)}
                </select>
              </label>
              <label className="inav-field">
                <span>TAS</span>
                <select className="inav-select" value={settings.tas} onChange={(e) => set({ tas: Number(e.target.value) })}>
                  {TAS.map((x) => <option key={x} value={x}>{x} knots</option>)}
                </select>
              </label>
            </section>
            <section className="inav-side-group">
              <label className="inav-field">
                <span>Wind</span>
                <select className="inav-select" value={settings.wind} onChange={(e) => set({ wind: e.target.value })}>
                  <option value="off">None</option>
                  <option value="set">Set</option>
                  <option value="random">Random</option>
                </select>
              </label>
              {settings.wind === 'set' && (
                <div className="inav-side-row">
                  <NumBox label="From" value={settings.windFrom} show={fmt3} read={readHeading} onSet={(v) => set({ windFrom: v })} />
                  <NumBox label="at" value={settings.windKt} show={String} read={readKnots} onSet={(v) => set({ windKt: v })} width={2} />
                  <span className="inav-unit">kt</span>
                </div>
              )}
            </section>
            <section className="inav-side-group">
              <h3 className="inav-side-title">Map</h3>
              <div className="inav-side-row">
                <span className="inav-unit">Up</span>
                <select className="inav-select" value={settings.north} onChange={(e) => set({ north: e.target.value })} aria-label="Map orientation">
                  <option value="magnetic">Magnetic north</option>
                  <option value="true">True north</option>
                </select>
              </div>
              <div className="inav-side-row">
                <span className="inav-unit">Chart</span>
                <select className="inav-select" value={chartOf(settings.chart) || 'none'} onChange={(e) => set({ chart: e.target.value })} aria-label="Chart under the map">
                  {Object.entries(CHARTS).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
                  <option value="none">None</option>
                </select>
              </div>
              <Check label="Spiderweb" checked={settings.spider} onChange={(v) => set({ spider: v })} />
              <div className="inav-side-row">
                <Check label="Track" checked={settings.showTrack} onChange={(v) => set({ showTrack: v })} />
                <button type="button" className="inav-btn inav-btn--small" onClick={clearTrack}>Clear</button>
              </div>
              <div className="inav-side-row">
                <span className="inav-unit">Start DME</span>
                <select className="inav-select" value={settings.minD} onChange={(e) => set({ minD: Number(e.target.value) })} aria-label="Nearest start, NM from the VOR">
                  {MIN_D.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
                <span className="inav-unit">to</span>
                <select className="inav-select" value={settings.maxD} onChange={(e) => set({ maxD: Number(e.target.value) })} aria-label="Farthest start, NM from the VOR">
                  {MAX_D.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </div>
            </section>
            <Hints task={task} hints={hintOn} setHints={setHintOn} />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
