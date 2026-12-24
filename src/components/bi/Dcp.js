import React, { useEffect, useRef, useState } from 'react';
import { CourseBox, NumBox } from './ControlPanel';
import { LIMITS } from './biModel';
import { heading360 } from '../inav/inavModel';
import { navChoices, parseNav, parseTacan, tacanChoices } from './radios';

// The pseudo-DCP and the RTU on the navigation pages.
//
// `Dcp`, a column beside the PFD, keeps only what sets the PFD's navigation (NATOPS
// §20.3.1.1.1, Fig. 20.3-1), in the figure's order: REFS, the MENU ADV knob (+ and −, held to
// run on) round its PUSH MENU SET, NAV/BRG, RADAR, GCS, then the TILT and RANGE knobs round PUSH
// AUTO. There is no BARO knob. SLEW at its top is the site's, not the aircraft's (`slew` false
// leaves it off).
//
// `Rtu` is laid out as the RTU's page (§20.3.7.1.6, Figs. 20.3-58 and 20.3-59) in the page's own
// controls, one line a radio: NAV, the active frequency, the swap, the preset in its box, and the
// 1/2 button for NAV 1 or NAV 2; then the TACAN's channel (§20.3.8). A box is typed into; the list
// after it, which the aircraft has not got, preselects a station (never a localizer: those are
// typed, as on the RTU).

function Freq({ value, label, parse, onSet, boxed }) {
  const [text, setText] = useState(value || '');
  const [err, setErr] = useState(null);
  useEffect(() => { setText(value || ''); setErr(null); }, [value]);
  const commit = () => {
    if (text === (value || '')) return;
    const r = parse(text);
    if (r.error) { setErr(r.error); return; }
    setErr(null);
    onSet(r.freq || r.chan);
  };
  let cls = 'inav-num-input bi-rtu-freq';
  if (boxed) cls += ' bi-rtu-freq--boxed';
  if (err) cls += ' bi-rtu-freq--bad';
  return (
    <input
      className={cls}
      aria-label={label}
      aria-invalid={!!err}
      title={err || undefined}
      value={text}
      spellCheck={false}
      onChange={(e) => setText(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { commit(); e.target.blur(); } if (e.key === 'Escape') { setText(value); setErr(null); e.target.blur(); } }}
    />
  );
}

function Preselect({ label, choices, onPick }) {
  return (
    <select className="inav-select bi-rtu-pick" aria-label={label} value="" onChange={(e) => { if (e.target.value) onPick(e.target.value); e.target.blur(); }}>
      <option value="">Preselect</option>
      {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
    </select>
  );
}

// A knob click, and held, a click every 90 ms after 400.
function Turn({ label, children, onTurn }) {
  const timer = useRef(null);
  const stop = () => { clearTimeout(timer.current); clearInterval(timer.current); timer.current = null; };
  useEffect(() => stop, []);
  const start = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    stop();
    onTurn();
    timer.current = setTimeout(() => { timer.current = setInterval(onTurn, 90); }, 400);
  };
  return (
    <button
      type="button"
      className="bi-dcp-btn bi-dcp-turn"
      aria-label={label}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTurn(); } }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

// SLEW: pauses, and opens boxes for the aircraft's own altitude, airspeed and
// heading (the bugs are the side panel's); it closes when the flight goes on.
const IAS = [75, 230]; // what the model flies
function Slew({ s, playing, onPause, onSlew }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (playing) setOpen(false); }, [playing]);
  // Leaving a box as it was is not a slew.
  const to = (key, now) => (v) => { if (v !== now) onSlew({ [key]: v }); };
  const alt = Math.round(s.alt);
  const ias = Math.round(s.ias);
  const hdg = heading360(Math.round(s.hdg));
  return (
    <div className="bi-dcp-slew">
      <button
        type="button"
        className="bi-dcp-btn"
        aria-expanded={open}
        aria-pressed={open}
        title="Pause and set the aircraft's altitude, airspeed and heading"
        onClick={() => { if (!open) onPause(); setOpen(!open); }}
      >
        SLEW
      </button>
      {open && (
        <>
          <label className="bi-dcp-cap">ALT<NumBox value={alt} onSet={to('alt', alt)} label="Slew altitude" min={LIMITS.alt[0]} max={LIMITS.alt[1]} /></label>
          <label className="bi-dcp-cap">IAS<NumBox value={ias} onSet={to('ias', ias)} label="Slew airspeed" min={IAS[0]} max={IAS[1]} digits={3} /></label>
          <label className="bi-dcp-cap">HDG<CourseBox value={hdg} onSet={to('hdg', hdg)} label="Slew heading" /></label>
        </>
      )}
    </div>
  );
}

export function Dcp({ av, dispatch, s, playing, onPause, onSlew, slew = true }) {
  return (
    <div className="bi-dcp" role="group" aria-label="Display control panel">
      {slew && <Slew s={s} playing={playing} onPause={onPause} onSlew={onSlew} />}
      <button type="button" className="bi-dcp-btn" aria-pressed={av.menu === 'refs'} onClick={() => dispatch({ type: 'menu', menu: 'refs' })}>REFS</button>
      <div className="bi-dcp-knob" role="group" aria-label="MENU ADV knob">
        <span className="bi-dcp-cap">MENU ADV</span>
        <Turn label="MENU ADV up" onTurn={() => dispatch({ type: 'adv', by: 1 })}>+</Turn>
        <button type="button" className="bi-dcp-btn bi-dcp-push" onClick={() => dispatch({ type: 'set' })}>PUSH<br />SET</button>
        <Turn label="MENU ADV down" onTurn={() => dispatch({ type: 'adv', by: -1 })}>−</Turn>
      </div>
      <button type="button" className="bi-dcp-btn" aria-pressed={av.menu === 'navbrg'} onClick={() => dispatch({ type: 'menu', menu: 'navbrg' })}>NAV/<br />BRG</button>
      <button type="button" className="bi-dcp-btn" aria-pressed={av.menu === 'radar'} onClick={() => dispatch({ type: 'menu', menu: 'radar' })}>RADAR</button>
      <button type="button" className="bi-dcp-btn bi-dcp-btn--small" aria-pressed={av.radar.gcs} title="Ground clutter suppression" onClick={() => dispatch({ type: 'radar', op: 'gcs' })}>GCS</button>
      {/* The outer knob tilts the antenna and its centre is PUSH AUTO; the inner knob, on a page
          with the FMS, is the map's range. */}
      <div className="bi-dcp-knob" role="group" aria-label="TILT and RANGE knobs">
        <div className="bi-dcp-half" role="group" aria-label="TILT knob">
          <span className="bi-dcp-cap">TILT</span>
          <Turn label="Tilt down" onTurn={() => dispatch({ type: 'radar', op: 'tilt', by: -1 })}>−</Turn>
          <Turn label="Tilt up" onTurn={() => dispatch({ type: 'radar', op: 'tilt', by: 1 })}>+</Turn>
        </div>
        {av.fms && (
          <div className="bi-dcp-half" role="group" aria-label="RANGE knob">
            <span className="bi-dcp-cap">RANGE</span>
            <Turn label="Range in" onTurn={() => dispatch({ type: 'range', by: -1 })}>−</Turn>
            <Turn label="Range out" onTurn={() => dispatch({ type: 'range', by: 1 })}>+</Turn>
          </div>
        )}
        <button type="button" className="bi-dcp-btn bi-dcp-push bi-dcp-push--auto" aria-pressed={av.radar.auto} title="Automatic tilt" onClick={() => dispatch({ type: 'radar', op: 'auto' })}>PUSH<br />AUTO</button>
      </div>
    </div>
  );
}

// `near` (a latitude and longitude) puts the nearest stations first in the preselect lists.
export function Rtu({ av, dispatch, near }) {
  const navList = navChoices(near);
  const tacanList = tacanChoices(near);
  const n = av.rtu;
  const radio = `nav${n}`;
  const set = (field) => (value) => dispatch({ type: 'tune', radio, field, value });
  return (
    <section className="bi-panel bi-rtu" aria-label="Radio tuning unit">
      <div className="bi-rtu-line" role="group" aria-label={`NAV ${n}`}>
        <span className="bi-control-name bi-rtu-name">{`NAV${n}`}</span>
        <Freq key={`a${n}`} value={av[radio].active} label={`NAV ${n} active`} parse={parseNav} onSet={set('active')} />
        <button type="button" className="inav-btn bi-btn bi-rtu-key" title="Swap active and preset" aria-label={`Swap NAV ${n} active and preset`} onClick={() => dispatch({ type: 'swap', radio })}>⇄</button>
        <Freq key={`p${n}`} value={av[radio].preset} label={`NAV ${n} preset`} parse={parseNav} onSet={set('preset')} boxed />
        <button type="button" className="inav-btn bi-btn bi-rtu-key" title="Tune NAV 1 or NAV 2" aria-label={`Tuning NAV ${n}: switch to NAV ${n === 1 ? 2 : 1}`} onClick={() => dispatch({ type: 'rtu' })}>1/2</button>
        <Preselect label={`NAV ${n} preselect`} choices={navList} onPick={set('preset')} />
      </div>
      <div className="bi-rtu-line" role="group" aria-label="TACAN">
        <span className="bi-control-name bi-rtu-name">TCN</span>
        <Freq value={av.tacan} label="TACAN channel" parse={parseTacan} onSet={(value) => dispatch({ type: 'tune', radio: 'tacan', value })} boxed />
        <Preselect label="TACAN preselect" choices={tacanList} onPick={(value) => dispatch({ type: 'tune', radio: 'tacan', value })} />
      </div>
    </section>
  );
}
