import React from 'react';

// The FMS's control display unit (NATOPS Fig. 20.3-14), its keys where the cockpit poster has
// them: the screen between its line select keys; MSG and EXEC at the screen's foot, left and
// right; a row of DIR, FPLN, LEGS, DEP ARR, PERF, MFD MENU, MFD ADV, MFD DATA, PREV and NEXT; then
// IDX and TUN down the left, CLR DEL and BRT DIM down the right, and between them the keypad:
// round digits in three columns, square letters in seven, SP and the slash after Z. BRT DIM does
// nothing here. `view` is
// fms.js's fmsRead; `onKey` takes a key's name (L1 to R6, a function key, or a character).
//
// The screen is 24 characters across: a title line, six pairs of a small label line over a data
// line (a line select key beside each data line), the scratchpad in its brackets, and under it
// the message line with EXEC boxed at its right while a modification waits to be executed.
// Clicked, the unit takes the real keyboard too: letters, digits, the point, slash, space and
// minus (the +/- key), Backspace or Delete for CLR DEL, Enter for EXEC, Page Up and Page Down.

const LINE = 19;
const TOP = 20;
const X = { l: 44, c: 170, r: 296 };
const ANCHOR = { l: 'start', c: 'middle', r: 'end' };
const rowY = (r, data) => TOP + LINE * (1 + 2 * r + (data ? 1 : 0));

function Cell({ runs, at, y, small }) {
  if (!runs || !runs.length) return null;
  return (
    <text x={X[at]} y={y} textAnchor={ANCHOR[at]} className={small ? 'bi-cdu-text bi-cdu-text--label' : 'bi-cdu-text'} xmlSpace="preserve">
      {runs.map((r, n) => <tspan key={n} className={`bi-cdu-${r.c}`}>{r.t}</tspan>)}
    </text>
  );
}

function Lsk({ side, row, onKey }) {
  const id = `${side}${row + 1}`;
  const x = side === 'L' ? 6 : 308;
  const y = rowY(row, true) - 13;
  const press = () => onKey(id);
  return (
    <g
      className="bi-pfd-key"
      role="button"
      tabIndex={0}
      aria-label={`Line select key ${id}`}
      onClick={press}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); press(); } }}
    >
      <rect x={side === 'L' ? x : x + 8} y={y} width={18} height={17} rx={2} />
      <circle cx={side === 'L' ? x + 9 : x + 17} cy={y + 8.5} r={2.2} className="bi-cdu-lsk-dot" />
      <path d={side === 'L' ? `M${x + 22} ${y + 8.5}h8` : `M${x - 4} ${y + 8.5}h8`} className="bi-cdu-lsk-mark" />
    </g>
  );
}

const FN = [
  ['DIR', 'DIR'], ['FPLN', 'FPLN'], ['LEGS', 'LEGS'], ['DEPARR', 'DEP\nARR'], ['PERF', 'PERF'],
  ['MFDMENU', 'MFD\nMENU'], ['MFDADV', 'MFD\nADV'], ['MFDDATA', 'MFD\nDATA'], ['PREV', 'PREV'], ['NEXT', 'NEXT'],
];
// The keypad's four rows: three digits, then seven letters.
const PAD = [
  ['1', '2', '3', ...'ABCDEFG'],
  ['4', '5', '6', ...'HIJKLMN'],
  ['7', '8', '9', ...'OPQRSTU'],
  ['.', '0', '+/-', ...'VWXYZ', 'SP', '/'],
];
const NAMED = { Backspace: 'CLR', Delete: 'CLR', Enter: 'EXEC', PageDown: 'NEXT', PageUp: 'PREV', ' ': 'SP', '-': '+/-' };
const typed = (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return null;
  if (NAMED[e.key]) return NAMED[e.key];
  return /^[a-zA-Z0-9./]$/.test(e.key) ? e.key.toUpperCase() : null;
};

function Key({ id, label, onKey, className = '' }) {
  const lines = (label || id).split('\n');
  return (
    <button type="button" className={`bi-cdu-key ${className}`} aria-label={lines.join(' ')} onClick={() => onKey(id)}>
      {lines.map((l, n) => <span key={n}>{l}</span>)}
    </button>
  );
}

export default function Cdu({ view, onKey }) {
  const onDown = (e) => {
    const k = typed(e);
    if (!k) return;
    // The key is the unit's: it neither flies the aircraft nor presses the button in focus.
    e.preventDefault();
    e.stopPropagation();
    onKey(k);
  };
  const { rows } = view;
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="bi-cdu" role="group" aria-label="FMS control display unit" tabIndex={0} onKeyDown={onDown}>
      <svg viewBox="0 0 340 300" className="bi-cdu-screen" role="img" aria-label={`CDU page ${view.title.map((r) => r.t).join('')} ${view.pageNo}`}>
        <rect x={38} y={2} width={264} height={296} rx={8} className="bi-cdu-glass" />
        <Cell runs={view.title} at="l" y={TOP} />
        {view.pageNo && <text x={X.r} y={TOP} textAnchor="end" className="bi-cdu-text bi-cdu-w">{view.pageNo}</text>}
        {rows.map((r, n) => (
          <g key={n}>
            <Cell runs={r.L} at="l" y={rowY(n, false)} small />
            <Cell runs={r.C} at="c" y={rowY(n, false)} small />
            <Cell runs={r.R} at="r" y={rowY(n, false)} small />
            <Cell runs={r.l} at="l" y={rowY(n, true)} />
            <Cell runs={r.c} at="c" y={rowY(n, true)} />
            <Cell runs={r.r} at="r" y={rowY(n, true)} />
          </g>
        ))}
        <text x={X.l} y={TOP + LINE * 13} className="bi-cdu-text bi-cdu-c" xmlSpace="preserve">{'['}<tspan className="bi-cdu-w">{view.scratch}</tspan></text>
        <text x={X.r} y={TOP + LINE * 13} textAnchor="end" className="bi-cdu-text bi-cdu-c">]</text>
        {view.msg && <text x={X.l} y={TOP + LINE * 14 - 2} className="bi-cdu-text bi-cdu-text--label bi-cdu-y">{view.msg}</text>}
        {view.exec && (
          <g>
            <rect x={X.r - 40} y={TOP + LINE * 13 + 5} width={40} height={15} className="bi-cdu-exec" />
            <text x={X.r - 20} y={TOP + LINE * 14 - 2} textAnchor="middle" className="bi-cdu-text bi-cdu-text--label bi-cdu-w">EXEC</text>
          </g>
        )}
        {[0, 1, 2, 3, 4, 5].map((r) => <Lsk key={`L${r}`} side="L" row={r} onKey={onKey} />)}
        {[0, 1, 2, 3, 4, 5].map((r) => <Lsk key={`R${r}`} side="R" row={r} onKey={onKey} />)}
      </svg>
      <div className="bi-cdu-ends">
        <Key id="MSG" onKey={onKey} />
        <Key id="EXEC" onKey={onKey} />
      </div>
      <div className="bi-cdu-fn">
        {FN.map(([id, label]) => <Key key={id} id={id} label={label} onKey={onKey} />)}
      </div>
      <div className="bi-cdu-board">
        <div className="bi-cdu-col">
          <Key id="IDX" onKey={onKey} />
          <Key id="TUN" onKey={onKey} />
        </div>
        <div className="bi-cdu-pad">
          {PAD.flat().map((d, n) => <Key key={d} id={d} onKey={onKey} className={n % 10 < 3 ? 'bi-cdu-key--round' : 'bi-cdu-key--letter'} />)}
        </div>
        <div className="bi-cdu-col">
          <Key id="CLR" label={'CLR\nDEL'} onKey={onKey} />
          <button type="button" className="bi-cdu-key bi-cdu-key--tall" aria-label="BRT DIM (not working here)" disabled><span>BRT</span><span>DIM</span></button>
        </div>
      </div>
      <p className="bi-cdu-tip">Click the unit to type on your keyboard: Enter is EXEC, Backspace CLR DEL.</p>
    </div>
  );
}
