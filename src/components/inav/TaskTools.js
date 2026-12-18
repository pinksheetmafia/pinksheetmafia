import React, { useState } from 'react';
import { KINDS, customTask } from './inavModel';

// The navigation trainers' shared tools: the hints, listed by the task each serves, and the
// Custom task form. Used by Instrument Navigation (/primary/inav) and the T-44C's BI page
// (bi/BiNav.js).

export const KIND_LABELS = { intercepts: 'Radial intercepts', point: 'Point to point', arcing: 'Arcing', holding: 'Holding' };

// Every hint, always listed, grouped by the task it serves; each is greyed while the task in
// hand has no use for it, and all are off again with each new task.
export const HINT_GROUPS = [
  { label: 'Point to point', hints: [['ruler', 'Ruler on needles'], ['pencil', 'Pencil to the fix'], ['arc', '20° arc holding the heading']] },
  { label: 'Radial intercepts', hints: [['leadRadial', 'Lead radial off arc']] },
  { label: 'Arcing', hints: [['leadDme', 'Lead DME off radial']] },
  { label: 'Holding', hints: [['pattern', 'Holding pattern'], ['entry', 'Entry']] },
];
// Whether a hint serves this task, and if not why.
export function hintUse(k, task) {
  if (k === 'ruler' || k === 'pencil' || k === 'arc') return task.fix ? null : 'Only with a fix to fly to';
  if (k === 'leadRadial') return task.kind === 'intercepts' && task.arc ? null : 'Only intercepting a radial off an arc';
  if (k === 'leadDme') return task.kind === 'arcing' && !task.fix ? null : 'Only turning onto an arc off a radial';
  return task.hold ? null : 'Only holding';
}
export function Check({ label, checked, onChange, disabled, locked, title }) {
  return (
    <label className={disabled ? 'inav-check inav-check--off' : 'inav-check'} title={title}>
      <input type="checkbox" checked={checked && !disabled} disabled={disabled || locked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

// The hints, all of them, under the task each serves.
export function Hints({ task, hints, setHints }) {
  return (
    <section className="inav-side-group">
      <h3 className="inav-side-title">Hints</h3>
      {HINT_GROUPS.map((g) => (
        <div key={g.label} className="inav-hint-group">
          <span className="inav-hint-group-label">{g.label}</span>
          {g.hints.map(([k, label]) => {
            const why = hintUse(k, task);
            return (
              <Check key={k} label={label} checked={!!hints[k]} onChange={(v) => setHints({ ...hints, [k]: v })} disabled={!!why} title={why || undefined} />
            );
          })}
        </div>
      ))}
    </section>
  );
}

// Custom task: the start and the task's own figures, typed, then flown. Figures are whole
// degrees and miles; a blank or a bad one is named rather than guessed.
const CUSTOM_DEFAULTS = {
  kind: 'point', startRadial: '270', startDme: '12', hdg: '090',
  radial: '045', inbound: 'in', fixRadial: '180', fixDme: '10', dme: '10', clockwise: 'cw', arcStart: 'radial',
  toward: 'toward', right: 'right',
};

function Field({ label, value, onChange, width = 3 }) {
  return (
    <label className="inav-num">
      <span>{label}</span>
      <input className={`inav-num-input inav-num-input--${width}`} inputMode="numeric" size={width} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Pick2({ label, value, onChange, options }) {
  return (
    <label className="inav-field">
      {label && <span>{label}</span>}
      <select className="inav-select" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}

export function CustomTask({ onStart, onClose }) {
  const [f, setF] = useState(CUSTOM_DEFAULTS);
  const [error, setError] = useState(null);
  const put = (k) => (v) => setF((old) => ({ ...old, [k]: v }));
  const go = (e) => {
    e.preventDefault();
    const num = (k, lo, hi, name) => {
      const n = Number(f[k]);
      if (f[k] === '' || !Number.isFinite(n) || n < lo || n > hi) throw new Error(`${name}: ${lo} to ${hi}.`);
      return n;
    };
    try {
      const spec = {
        kind: f.kind,
        startRadial: num('startRadial', 0, 360, 'Start radial'),
        startDme: num('startDme', 1, 60, 'Start DME'),
        hdg: num('hdg', 0, 360, 'Heading'),
      };
      if (f.kind === 'intercepts') Object.assign(spec, { radial: num('radial', 0, 360, 'Radial'), inbound: f.inbound === 'in' });
      if (f.kind === 'point') Object.assign(spec, { fixRadial: num('fixRadial', 0, 360, 'Fix radial'), fixDme: num('fixDme', 1, 60, 'Fix DME') });
      if (f.kind === 'arcing') {
        Object.assign(spec, { dme: num('dme', 2, 60, 'Arc DME'), clockwise: f.clockwise === 'cw' });
        if (f.arcStart === 'fix') spec.fixRadial = num('fixRadial', 0, 360, 'Fix radial');
      }
      if (f.kind === 'holding') {
        Object.assign(spec, {
          fixRadial: num('fixRadial', 0, 360, 'Fix radial'), fixDme: num('fixDme', 0, 60, 'Fix DME'),
          toward: f.toward === 'toward', right: f.right === 'right',
        });
      }
      const t = customTask(spec);
      if (t.error) throw new Error(t.error);
      onStart(t);
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <form className="inav-custom" onSubmit={go}>
      <div className="inav-custom-row">
        <Pick2 label="Task" value={f.kind} onChange={put('kind')} options={KINDS.map((k) => [k, KIND_LABELS[k]])} />
        <span className="inav-custom-sep">Start</span>
        <Field label="Radial" value={f.startRadial} onChange={put('startRadial')} />
        <Field label="DME" value={f.startDme} onChange={put('startDme')} width={2} />
        <Field label="Heading" value={f.hdg} onChange={put('hdg')} />
      </div>
      <div className="inav-custom-row">
        {f.kind === 'intercepts' && (
          <>
            <Field label="Intercept the" value={f.radial} onChange={put('radial')} />
            <Pick2 label="radial" value={f.inbound} onChange={put('inbound')} options={[['in', 'inbound'], ['out', 'outbound']]} />
          </>
        )}
        {f.kind === 'point' && (
          <>
            <span className="inav-unit">Proceed direct to the</span>
            <Field label="" value={f.fixRadial} onChange={put('fixRadial')} />
            <span className="inav-unit">/</span>
            <Field label="" value={f.fixDme} onChange={put('fixDme')} width={2} />
          </>
        )}
        {f.kind === 'arcing' && (
          <>
            <Pick2 label="Arc" value={f.clockwise} onChange={put('clockwise')} options={[['cw', 'clockwise'], ['ccw', 'counterclockwise']]} />
            <Field label="at" value={f.dme} onChange={put('dme')} width={2} />
            <span className="inav-unit">DME, from</span>
            <Pick2 label="" value={f.arcStart} onChange={put('arcStart')} options={[['radial', 'the start radial'], ['fix', 'a fix on the arc']]} />
            {f.arcStart === 'fix' && <Field label="on the" value={f.fixRadial} onChange={put('fixRadial')} />}
            {f.arcStart === 'fix' && <span className="inav-unit">radial</span>}
          </>
        )}
        {f.kind === 'holding' && (
          <>
            <span className="inav-unit">Hold at the</span>
            <Field label="" value={f.fixRadial} onChange={put('fixRadial')} />
            <span className="inav-unit">/</span>
            <Field label="" value={f.fixDme} onChange={put('fixDme')} width={2} />
            <span className="inav-unit">(DME 0 is the VOR), inbound</span>
            <Pick2 label="" value={f.toward} onChange={put('toward')} options={[['toward', 'toward the VOR'], ['away', 'away from it']]} />
            <Pick2 label="" value={f.right} onChange={put('right')} options={[['right', 'right turns'], ['left', 'left turns']]} />
          </>
        )}
        <span className="inav-custom-go">
          <button type="submit" className="inav-btn inav-btn--go">Fly</button>
          <button type="button" className="inav-btn" onClick={onClose}>Cancel</button>
        </span>
      </div>
      {error && <p className="inav-custom-error" role="alert">{error}</p>}
    </form>
  );
}
