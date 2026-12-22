import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import BiMap from './BiMap';
import { Choice, ControlRows, CourseBox, DriftMenu } from './ControlPanel';
import ManeuverMenu, { itemsOf } from './ManeuverMenu';
import useBiControls from './useBiControls';
import BiNav from './BiNav';
import { APPROACH_FOLDERS, NAV_TASKS, isApproach, isNav } from './navTask';
import BiApproach from './BiApproach';
import BiFms from './BiFms';
import { FMS_STARTS, isFms } from './fmsStarts';
import { RNAV_PLATES } from './plates';
import BiProfile from './BiProfile';
import Esis from './Esis';
import Pfd from './Pfd';
import Torquemeter from './Torquemeter';
import TurnSlip from './TurnSlip';
import { fmt3, heading360 } from '../inav/inavModel';
import { BASE_ALT, ESIS_OK, LIMITS, STALLS, isFree, stallOf, stepsOf, unusualAttitude, vsOf, NO_TURN, PATTERNS, clamp, idealFlight, isSingle, legsOf, marksOf, nextLevel, offered, profileOf, settingTimes, settingsOf, startOf, takenByHand, takes, tuneFrom, turnOn } from './biModel';

// The Instrument Sim (/t44c/bi, a sub-nav tab each for BI Patterns, BI Maneuvers, Radio Navigation and
// Approaches): the turn pattern, Oscar, Bravo, Charlie and Yankee flown on torque, AOB
// and nose buttons, and stalls, unusual attitudes and free flight; the ESIS may stand in for the
// PFD on those the I2103 CTS flies on it. The aircraft goes where it is flown; nothing is graded.

const SPEEDS = [1, 2, 5];
// No line to follow on a free maneuver's map.
const FREE_LINE = [{ x: 0, y: 0 }];
// The failed engine's torque in the Yankee. The sim fails the engine outright, so it reads zero (the
// user); in the aircraft it would be NATOPS's zero thrust setting, 100 ft-lbs at 1900 rpm.
const DEAD_TORQUE = 0;
const DEFAULT = { pattern: NAV_TASKS[0].id, firstTurn: 'left', dead: 'left', speed: 1, drift: true, showMap: true, showFreeMap: false, showSet: false, showClock: true, tune: tuneFrom(null), esis: false, stall: 'clean', last: {} };
const STORE = 'biSettings';

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) || '{}');
    return {
      pattern: PATTERNS.some((p) => p.id === v.pattern) || isNav(v.pattern) || isApproach(v.pattern) || isFms(v.pattern) ? v.pattern : DEFAULT.pattern,
      firstTurn: v.firstTurn === 'right' ? 'right' : 'left',
      dead: v.dead === 'right' ? 'right' : 'left',
      speed: SPEEDS.includes(v.speed) ? v.speed : 1,
      drift: v.drift !== false,
      tune: tuneFrom(v.tune),
      showMap: v.showMap !== false,
      // The maneuvers have no pattern to show, so their map starts off.
      showFreeMap: v.showFreeMap === true,
      showSet: v.showSet === true,
      // Hidden, the PFD's ET is the only clock.
      showClock: v.showClock !== false,
      esis: v.esis === true,
      stall: STALLS.some((x) => x.id === v.stall) ? v.stall : 'clean',
      last: v.last && typeof v.last === 'object' ? v.last : {},
    };
  } catch (e) {
    return DEFAULT;
  }
}

const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const FIRST = { torque: 1, bank: 1, nose: 1, hdg: 1 };
// A free maneuver's steps have no starting setting before them.
const firstOf = (pattern) => (isFree(pattern) ? { torque: 0, bank: 0, nose: 0, hdg: 1 } : FIRST);
const FLAPS = [[0, 'Flaps up'], [0.5, 'Approach'], [1, 'Down']];
// The unusual attitude's eyes-closed time, then the handover's words.
const COVERED = 3000;
const HANDED = 1500;

// The sub-nav's tabs, `id` the address's; the dropdown lists the open one's.
const TABS = [
  { id: 'patterns', label: 'BI Patterns', items: PATTERNS.filter((p) => !p.free) },
  { id: 'maneuvers', label: 'BI Maneuvers', items: PATTERNS.filter((p) => p.free) },
  { id: 'radio-navigation', label: 'Radio Navigation', items: NAV_TASKS },
  { id: 'approaches', label: 'Local Approaches', folders: APPROACH_FOLDERS },
  // A start that flies an RNAV (GPS) approach is offered once that approach's plate is in.
  // Off the bar until it is listed: reached by its address, and shown in the bar while open.
  { id: 'fms', label: 'FMS', hidden: true, items: FMS_STARTS.filter((x) => !x.rnav || RNAV_PLATES.some((p) => p.rnav === x.rnav)) },
];
const holds = (tab, pattern) => itemsOf(tab).some((i) => i.id === pattern);

export default function BiPatterns() {
  const [saved, setOpt] = useState(load);
  // The address's tab, else the one last used, which on a first visit is Radio Navigation (DEFAULT's
  // pattern). A tab opens on what was last flown
  // in it (`last`), else its first.
  const { tab: at } = useParams();
  const tab = TABS.find((t) => t.id === at) || TABS.find((t) => holds(t, saved.pattern));
  const was = saved.last[tab.id];
  const first = holds(tab, was) ? was : itemsOf(tab)[0].id;
  const pattern = holds(tab, saved.pattern) ? saved.pattern : first;
  const opt = saved.pattern === pattern ? saved : { ...saved, pattern };
  useEffect(() => {
    setOpt((o) => (o.pattern === pattern && o.last[tab.id] === pattern ? o : { ...o, pattern, last: { ...o.last, [tab.id]: pattern } }));
  }, [tab.id, pattern]);
  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch (e) { /* private mode */ }
  }, [saved]);
  // Another maneuver is a fresh trainer, from its own start; one nav task to another keeps the trainer.
  const menu = <ManeuverMenu value={opt.pattern} group={tab} onChange={(id) => setOpt({ ...opt, pattern: id })} />;
  let trainer = <PatternTrainer key={pattern} opt={opt} setOpt={setOpt} menu={menu} />;
  if (isApproach(pattern)) trainer = <BiApproach key={pattern} pattern={pattern} menu={menu} opt={opt} setOpt={setOpt} />;
  else if (isFms(pattern)) trainer = <BiFms key={pattern} pattern={pattern} menu={menu} opt={opt} setOpt={setOpt} />;
  else if (isNav(pattern)) trainer = <BiNav pattern={pattern} menu={menu} opt={opt} setOpt={setOpt} />;
  return (
    <>
      <nav className="sub-navbar sub-navbar--scrollable bi-tabs" aria-label="Instrument Sim">
        {TABS.filter((t) => !t.hidden || t === tab).map((t) => (
          <Link key={t.id} to={`/t44c/bi/${t.id}`} className={`sub-navbar-link${t === tab ? ' active' : ''}`} aria-current={t === tab ? 'page' : undefined}>{t.label}</Link>
        ))}
      </nav>
      {trainer}
    </>
  );
}

function PatternTrainer({ opt, setOpt, menu }) {
  const single = isSingle(opt.pattern);
  const free = isFree(opt.pattern);
  const esis = opt.esis && ESIS_OK.includes(opt.pattern);
  const stallId = esis && opt.stall === 'turn' ? 'clean' : opt.stall;
  // On the ESIS the stopwatch is shown whatever the saved setting (the ESIS has no ET), and hiding it
  // there lasts only until the PFD is back, which brings back the saved setting.
  const [esisClock, setEsisClock] = useState(true);
  useEffect(() => { if (esis) setEsisClock(true); }, [esis]);
  const showClock = esis ? esisClock : opt.showClock;
  const toggleClock = () => (esis ? setEsisClock(!esisClock) : setOpt({ ...opt, showClock: !opt.showClock }));

  // On whenever the page opens, so never saved.
  const [limits, setLimits] = useState(true);
  const { live, s, set, aim, playing, setPlaying, press, nudge, put, change } = useBiControls({
    limits,
    start: startOf(opt.pattern), single, drift: opt.drift, tune: opt.tune, speed: opt.speed,
  });
  const [next, setNext] = useState(() => firstOf(opt.pattern));
  const [track, setTrack] = useState(() => [{ x: 0, y: 0, t: 0, alt: BASE_ALT }]);
  const [hdgBug, setHdgBug] = useState(360);
  const [altBug, setAltBug] = useState(BASE_ALT);
  const [course, setCourse] = useState(315);
  // An unusual attitude being set up ('covered') or just handed over ('yours').
  const [cover, setCover] = useState(null);

  const flight = useMemo(() => idealFlight(opt.pattern, opt.firstTurn), [opt.pattern, opt.firstTurn]);
  const marks = useMemo(() => marksOf(opt.pattern, opt.firstTurn, flight), [opt.pattern, opt.firstTurn, flight]);
  const profile = useMemo(() => profileOf(opt.pattern, flight), [opt.pattern, flight]);
  const list = useMemo(
    () => ({ ...settingsOf(opt.pattern, opt.firstTurn), ...(free ? stepsOf(opt.pattern, stallId) : {}) }),
    [opt.pattern, opt.firstTurn, free, stallId],
  );

  // Sim time to the pattern's clock, which a jump to a letter sets to the published time.
  const [shift, setShift] = useState(0);
  if (live.current.tp == null) Object.assign(live.current, { track, shift: 0, tp: NO_TURN });
  // The turn pattern's leg being flown. Its Nexts go by that, not the clock.
  const untimed = opt.pattern === 'turn';
  const [leg, setLeg] = useState(0);

  // `next` is the place after the last setting taken; `due` what Next offers.
  const times = useMemo(() => settingTimes(opt.pattern, opt.firstTurn, flight), [opt.pattern, opt.firstTurn, flight]);
  const now = s.t + shift;
  const dueOf = (k) => {
    if (free) return next[k];
    if (!untimed) return offered(times[k], next[k], now);
    if (k === 'hdg') return Math.max(next.hdg, leg < 2 ? 1 : 2);
    const last = list[k].length - 1;
    return leg === last && aim[k] === list[k][last] ? last + 1 : Math.min(leg + 1, last);
  };
  const due = Object.fromEntries(Object.keys(next).map((k) => [k, dueOf(k)]));
  const take = (key) => setNext((old) => ({ ...old, [key]: due[key] + 1 }));
  const byHand = (key, value) => {
    const i = due[key];
    if (untimed || free) return;
    if (i < list[key].length && takenByHand(key, list[key][i], value, times[key], i, now)) take(key);
  };
  const click = (key) => { if (free || (untimed ? key === 'hdg' : takes(key, times[key], due[key], now))) take(key); };

  // A press set by hand may take the setting on offer (assigned after the hook's own, each render).
  live.current.onPress = byHand;
  live.current.turn = untimed ? { legs: legsOf('turn', opt.firstTurn), a: marks[0] } : null;

  // The turn pattern taken up with this leg all but done.
  const startTurns = useCallback((at) => {
    live.current.tp = at > 0 ? { leg: at, turned: 360 } : NO_TURN;
    live.current.entry = null;
    setLeg(at);
  }, [live]);

  // To a letter of the pattern, flying on if it was flying.
  const jumpTo = (to) => {
    put(to.s, to.set);
    startTurns(to.next.bank - 1);
    live.current.shift = to.clock - to.s.t;
    setShift(live.current.shift);
    live.current.track = [{ x: to.s.x, y: to.s.y, t: to.clock, alt: to.s.alt }];
    live.current.sampled = to.s.t;
    setNext(to.next);
    setHdgBug(to.hdgBug);
    setAltBug(to.altBug);
    setTrack(live.current.track);
  };

  const restart = useCallback((pattern) => {
    const s0 = startOf(pattern);
    put(s0);
    startTurns(0);
    live.current.shift = 0;
    setShift(0);
    live.current.track = [{ x: 0, y: 0, t: 0, alt: s0.alt }];
    live.current.sampled = 0;
    setNext(firstOf(pattern));
    clearTimeout(live.current.coverTimer);
    setCover(null);
    setHdgBug(360);
    setAltBug(BASE_ALT);
    setTrack(live.current.track);
    setPlaying(false);
  }, [startTurns, put, live, setPlaying]);

  const choose = (patch) => {
    const o = { ...opt, ...patch };
    setOpt(o);
    restart(o.pattern);
  };

  // The pattern's own part of each step flown: the turn pattern's turns, and the track.
  live.current.onTick = (v, from) => {
    if (v.turn) {
      if (Math.abs(v.s.bank) < 8) v.entry = v.s;
      const tp = turnOn(v.tp, from, v.s, v.turn.legs);
      if (tp.first) {
        // The first turn begun, wherever and whichever way: the map has it at a.
        const { a } = v.turn;
        const at = v.entry || v.s;
        v.s = { ...v.s, x: v.s.x - at.x + a.x, y: v.s.y - at.y + a.y };
        v.entry = null;
        v.track = [{ x: a.x, y: a.y, t: v.s.t + v.shift, alt: v.s.alt }];
        setTrack(v.track);
        v.turn = { ...v.turn, legs: legsOf('turn', tp.first) };
        setOpt((o) => (o.firstTurn === tp.first ? o : { ...o, firstTurn: tp.first }));
      }
      if (tp.leg !== v.tp.leg) setLeg(tp.leg);
      v.tp = { leg: tp.leg, turned: tp.turned };
    }
    if (v.s.t - (v.sampled || 0) >= 1) {
      v.sampled = v.s.t;
      v.track = [...v.track, { x: v.s.x, y: v.s.y, t: v.s.t + v.shift, alt: v.s.alt }];
      setTrack(v.track);
    }
  };

  const jump = (key) => {
    press(key, list[key][due[key]]);
    click(key);
  };
  const drift = (on) => {
    setOpt({ ...opt, drift: on });
    if (!on) change({ torque: aim.torque, bank: aim.bank, nose: aim.nose });
  };

  const nextHdg = free ? null : list.hdg[due.hdg];
  const nextAlt = free ? null : list.alt[nextLevel(times.alt, now)];
  const none = free ? '—' : 'Done';
  const mapKey = free ? 'showFreeMap' : 'showMap';
  const mapOn = opt[mapKey];

  // A configuration change: the flaps, or the gear (true down).
  const configure = (patch) => change(patch);

  // An unusual attitude: the instruments covered while the aircraft is put into it, then handed over.
  const newUa = () => {
    const u = unusualAttitude();
    const into = { torque: u.torque, bank: u.bank, nose: u.nose, config: false, flaps: 0, gear: false };
    const s1 = { ...live.current.s, ...into, gear: 0, ias: u.ias };
    const vs = vsOf(s1, false);
    put({ ...s1, vs, vsi: vs }, into);
    setNext(firstOf('ua'));
    setCover('covered');
    setPlaying(true);
    clearTimeout(live.current.coverTimer);
    live.current.coverTimer = setTimeout(() => {
      setCover('yours');
      live.current.coverTimer = setTimeout(() => setCover(null), HANDED);
    }, COVERED);
  };
  useEffect(() => () => clearTimeout(live.current.coverTimer), [live]);
  const warning = stallOf(s);
  const setAlt = (by) => setAltBug(clamp(altBug + by, LIMITS.alt));

  const torqueOf = (side) => (single && opt.dead === side ? DEAD_TORQUE : s.torque);

  return (
    <div className="bi-page">
      <div className="bi-bar">
        {menu}
        {untimed && <Choice label="First turn" value={opt.firstTurn} options={[['left', 'Left first'], ['right', 'Right first']]} onChange={(v) => choose({ firstTurn: v })} />}
        {single && <Choice label="Engine out" value={opt.dead} options={[['left', 'Left engine out'], ['right', 'Right engine out']]} onChange={(v) => choose({ dead: v })} />}
        {opt.pattern === 'stalls' && (
          <Choice label="Stall" value={stallId} options={STALLS.filter((x) => !(esis && x.noEsis)).map((x) => [x.id, x.label])} onChange={(v) => choose({ stall: v })} />
        )}
        {opt.pattern === 'ua' && <button type="button" className="inav-btn inav-btn--go" onClick={newUa}>New unusual attitude</button>}
        {ESIS_OK.includes(opt.pattern) && (
          <label className="inav-check">
            <input type="checkbox" checked={opt.esis} onChange={(e) => setOpt({ ...opt, esis: e.target.checked })} />
            ESIS (partial panel)
          </label>
        )}
        <span className="bi-bar-run">
          <label className="inav-check">
            <input type="checkbox" checked={opt.drift} onChange={(e) => drift(e.target.checked)} />
            Random drift
          </label>
          <button type="button" className="inav-btn inav-btn--go" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
          <button type="button" className="inav-btn" onClick={() => restart(opt.pattern)}>Restart</button>
          <select className="inav-select" aria-label="Speed" value={opt.speed} onChange={(e) => { setOpt({ ...opt, speed: Number(e.target.value) }); e.target.blur(); }}>
            {SPEEDS.map((x) => <option key={x} value={x}>{x}×</option>)}
          </select>
        </span>
      </div>

      <div className="bi-map-box">
        {mapOn && (
          <div className="bi-views">
            <BiMap ideal={free ? FREE_LINE : flight.points} marks={marks} track={track} s={s} onJump={jumpTo} />
            {/* Not for the level patterns, the turn pattern and the Bravo. */}
            {profile.line.some((p) => p.alt !== BASE_ALT) && <BiProfile profile={profile} marks={marks} track={track} now={{ t: s.t + shift, alt: s.alt }} onJump={jumpTo} />}
          </div>
        )}
        <span className="bi-map-toggle">
          <button type="button" className="inav-btn inav-btn--small" onClick={() => setOpt({ ...opt, [mapKey]: !mapOn })}>
            {mapOn ? 'Hide map' : 'Show map'}
          </button>
        </span>
      </div>

      <div className="bi-cockpit">
        <div className={`bi-instr${warning.buffet && playing ? ' bi-instr--buffet' : ''}`}>
          {esis ? (
            <div className="bi-standby">
              <Esis s={s} course={course} />
              <TurnSlip s={s} />
            </div>
          ) : (
            <Pfd s={s} et={untimed || free ? null : now} hdgBug={hdgBug} course={course} iasBug={single ? 120 : 150} altBug={altBug} />
          )}
          {cover && <div className={`bi-cover bi-cover--${cover}`} role="status">{cover === 'covered' ? 'Eyes closed' : 'Your controls'}</div>}
        </div>
        <div className="bi-side">
          <div className="bi-lamps">
            <span className={`bi-lamp${warning.warn ? ' bi-lamp--on' : ''}`} role="status" aria-label={warning.warn ? 'Stall warning on' : 'Stall warning off'}>STALL<br />WARNING</span>
          </div>
          <div className="bi-trqs">
            <Torquemeter value={torqueOf('left')} label="Left" />
            <Torquemeter value={torqueOf('right')} label="Right" />
            {/* An easter egg: all but invisible on purpose. */}
            <label className="bi-egg">
              <input type="checkbox" checked={!limits} onChange={(e) => setLimits(!e.target.checked)} />
              no limits
            </label>
          </div>
          <section className="bi-panel">
            <ControlRows
              aim={aim}
              showSet={opt.showSet}
              nudge={nudge}
              next={Object.fromEntries(['torque', 'bank', 'nose'].map((k) => {
                const to = list[k][due[k]];
                return [k, { to, hold: to === list[k][due[k] - 1] }];
              }))}
              none={none}
              onNext={jump}
              onToggleSet={() => setOpt({ ...opt, showSet: !opt.showSet })}
            />
            {(opt.pattern === 'stalls' || opt.pattern === 'free') && (
              <div className="bi-config" role="group" aria-label="Flaps and gear">
                <Choice label="Flaps" value={set.flaps} options={FLAPS} onChange={(v) => configure({ flaps: v })} />
                <button type="button" className="inav-btn bi-btn" aria-pressed={set.gear} onClick={() => configure({ gear: !set.gear })}>
                  {set.gear ? 'Gear up' : 'Gear down'}
                </button>
              </div>
            )}
            {single && (
              <button type="button" className="inav-btn bi-btn" aria-pressed={set.config} onClick={() => change({ config: !set.config })}>
                {set.config ? 'Gear up, flaps up' : 'Flaps approach, gear down'}
              </button>
            )}
          </section>
          {!untimed && !free && (
            <section className="bi-panel bi-clock">
              {showClock && <span className="inav-clock-time" aria-label="Stopwatch">{clock(now)}</span>}
              <button type="button" className="inav-btn inav-btn--small" onClick={toggleClock}>
                {showClock ? 'Hide' : 'Show stopwatch'}
              </button>
            </section>
          )}
          <section className="bi-panel">
            <div className="bi-control" role="group" aria-label="Altitude bug">
              <span className="bi-control-name">ALT</span>
              <button type="button" className="inav-btn bi-btn" onClick={() => setAlt(-500)}>−500</button>
              <span className="bi-control-value">{altBug}</span>
              <button type="button" className="inav-btn bi-btn" onClick={() => setAlt(500)}>+500</button>
              <button type="button" className="inav-btn inav-btn--go bi-btn bi-btn--next" disabled={nextAlt == null || nextAlt === altBug} onClick={() => setAltBug(nextAlt)}>
                {nextAlt == null ? none : `Next: ${nextAlt}`}
              </button>
            </div>
            <div className="bi-control" role="group" aria-label="Heading bug">
              <span className="bi-control-name">HDG</span>
              <span className="bi-control-value bi-hdg-value">{fmt3(hdgBug)}</span>
              <button type="button" className="inav-btn bi-btn" onClick={() => setHdgBug(heading360(s.hdg))}>Sync</button>
              <button type="button" className="inav-btn inav-btn--go bi-btn bi-btn--next" disabled={nextHdg == null || nextHdg === hdgBug} onClick={() => { setHdgBug(nextHdg); click('hdg'); }}>
                {nextHdg == null ? none : `Next: ${fmt3(nextHdg)}`}
              </button>
            </div>
            <label className="bi-control">
              <span className="bi-control-name">CRS</span>
              <CourseBox value={course} onSet={setCourse} />
            </label>
          </section>
        </div>
      </div>
      <DriftMenu tune={opt.tune} on={opt.drift} onChange={(tune) => setOpt({ ...opt, tune })} />
    </div>
  );
}
