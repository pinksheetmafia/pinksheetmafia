import React, { useState } from 'react';
import { fmt3, heading360 } from '../inav/inavModel';
import { MAX_CONT, TUNING, tuneFrom, WORST } from './biModel';

// The cockpit panel's parts, shared by the BI patterns and the navigation tasks and approaches.

export const CONTROLS = [
  { key: 'torque', label: 'Torque', down: '−50', up: '+50', keys: ['DOWN', 'UP'], show: (v) => (v === 0 ? 'Idle' : v >= MAX_CONT ? 'Max cont' : `${v}#`) },
  { key: 'bank', label: 'AOB', down: 'L 5°', up: 'R 5°', keys: ['A', 'D'], show: (v) => (v === 0 ? '0°' : `${v < 0 ? 'L' : 'R'} ${Math.abs(v)}°`) },
  { key: 'nose', label: 'Nose', down: '−½°', up: '+½°', keys: ['S', 'W'], show: (v) => (v === 0 ? '0°' : `${Math.abs(v)} ${v > 0 ? 'NH' : 'NL'}`) },
];

export function Choice({ label, value, options, onChange }) {
  return (
    <div className="inav-mode" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className="inav-mode-btn" onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

// The course (or another heading): typed, no buttons (the user).
export function CourseBox({ value, onSet, label = 'Course' }) {
  const [text, setText] = useState(null);
  const commit = () => {
    const n = parseInt(text, 10);
    setText(null);
    if (n >= 0 && n <= 360) onSet(heading360(n));
  };
  return (
    <input
      className="inav-num-input bi-course"
      aria-label={label}
      inputMode="numeric"
      value={text == null ? fmt3(value) : text}
      onFocus={(e) => { setText(fmt3(value)); e.target.select(); }}
      onChange={(e) => setText(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
    />
  );
}

// A value typed in, kept within `min` and `max` and rounded to `step` (the airspeed and altitude
// bugs on the navigation pages).
export function NumBox({ value, onSet, label, min, max, step = 1, digits = 5 }) {
  const [text, setText] = useState(null);
  const commit = () => {
    const n = parseInt(text, 10);
    setText(null);
    if (Number.isFinite(n)) onSet(Math.max(min, Math.min(max, Math.round(n / step) * step)));
  };
  return (
    <input
      className="inav-num-input bi-course bi-numbox"
      aria-label={label}
      inputMode="numeric"
      value={text == null ? String(value) : text}
      onFocus={(e) => { setText(String(value)); e.target.select(); }}
      onChange={(e) => setText(e.target.value.replace(/[^0-9]/g, '').slice(0, digits))}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setText(String(value)); e.currentTarget.blur(); } }}
    />
  );
}

// The torque, AOB and nose rows. `next[key]`, where a pattern offers one, is { to, hold } for the
// Next (or Hold) button, `none` its text when the list is done; with no `next` there is no button.
// `locked` keys (the autopilot's) have their buttons greyed.
export function ControlRows({ aim, showSet, nudge, next, none, onNext, onToggleSet, held = {}, locked = {} }) {
  return (
    <>
      {CONTROLS.map((c) => {
        const offer = next && next[c.key];
        return (
          <div key={c.key} className="bi-control" role="group" aria-label={c.label}>
            <span className="bi-control-name">{c.label}</span>
            <button type="button" className="inav-btn bi-btn" disabled={!!locked[c.key]} title={locked[c.key] ? 'The autopilot is flying' : undefined} onClick={() => nudge(c.key, -1)}>{c.down}<span className="bi-key" aria-hidden="true">{c.keys[0]}</span></button>
            <span className="bi-control-value">{held[c.key] || (showSet ? c.show(aim[c.key]) : '–')}</span>
            <button type="button" className="inav-btn bi-btn" disabled={!!locked[c.key]} title={locked[c.key] ? 'The autopilot is flying' : undefined} onClick={() => nudge(c.key, 1)}>{c.up}<span className="bi-key" aria-hidden="true">{c.keys[1]}</span></button>
            {next && (
              <button type="button" className="inav-btn inav-btn--go bi-btn bi-btn--next" disabled={offer.to == null} onClick={() => onNext(c.key)}>
                {offer.to == null ? none : `${offer.hold ? 'Hold' : 'Next'}: ${c.show(offer.to)}`}
              </button>
            )}
          </div>
        );
      })}
      <div className="bi-control">
        <button type="button" className="inav-btn bi-set-toggle" aria-label={showSet ? 'Hide the settings' : 'Show the settings'} onClick={onToggleSet}>
          {showSet ? 'Hide' : 'Show'}
        </button>
      </div>
    </>
  );
}

// How much random drift, folded away at the foot of the page.
const DRIFTS = [
  ['most', 'Max button error'],
  ['max', 'Max bump'],
  ['wait', 'Time between bumps'],
  ['creep', 'Creep per 10 seconds'],
];
const amount = (key, name, v) => {
  if (name === 'wait') return `${v}–${2 * v} sec`;
  return key === 'torque' ? `${v}#` : `${v}°`;
};
export function DriftMenu({ tune, on, onChange }) {
  return (
    <details className="bi-drift">
      <summary>Random drift settings</summary>
      <fieldset className="bi-drift-body" disabled={!on}>
        <div className="bi-drift-row bi-drift-head" aria-hidden="true">
          <span />
          {DRIFTS.map(([name, label]) => <span key={name}>{label}</span>)}
        </div>
        {CONTROLS.map((c) => (
          <div key={c.key} className="bi-drift-row">
            <span className="bi-drift-name">{c.label}</span>
            {DRIFTS.map(([name, label]) => {
              const [lo, hi, by] = TUNING[c.key][name];
              const v = tune[c.key][name];
              return (
                <label key={name} className="bi-drift-one">
                  <input
                    type="range"
                    aria-label={`${c.label}: ${label}`}
                    min={lo}
                    max={hi}
                    step={by}
                    value={v}
                    onChange={(e) => onChange({ ...tune, [c.key]: { ...tune[c.key], [name]: Number(e.target.value) } })}
                    onPointerUp={(e) => e.target.blur()}
                  />
                  <span>{amount(c.key, name, v)}</span>
                </label>
              );
            })}
          </div>
        ))}
        <div className="bi-drift-btns">
          <button type="button" className="inav-btn inav-btn--small" onClick={() => onChange(tuneFrom(null))}>Default</button>
          <button type="button" className="inav-btn inav-btn--small" onClick={() => onChange(WORST)}>Max</button>
        </div>
      </fieldset>
    </details>
  );
}
