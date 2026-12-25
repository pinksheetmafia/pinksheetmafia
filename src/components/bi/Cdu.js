import React, { useRef } from 'react';

// The FMS's control display unit (NATOPS Fig. 20.3-14), drawn whole to the cockpit poster's
// proportions and in its coordinates (1275 by 1440): the screen between its line select keys;
// MSG and EXEC at the screen's foot, left and right; a row of DIR, FPLN, LEGS, DEP ARR, PERF,
// MFD MENU, MFD ADV, MFD DATA, PREV and NEXT; then IDX and TUN down the left, CLR DEL and BRT DIM
// down the right, and between them the keypad in its frame: round digits in three columns, square
// letters in seven, SP and the slash after Z. BRT DIM does nothing here. `view` is fms.js's
// fmsRead; `onKey` takes a key's name (L1 to R6, a function key, or a character).
//
// The screen is 24 characters across: a title line, six pairs of a small label line over a data
// line (a line select key beside each data line), the scratchpad in its brackets, and under it
// the message line with EXEC boxed at its right while a modification waits to be executed.
// Clicked, the unit takes the real keyboard too: letters, digits, the point, slash, space and
// minus (the +/- key), Backspace or Delete for CLR DEL, Page Up and Page Down. EXEC is only its key.

const W = 1275;
const H = 1440;
const GLASS = { x: 148, y: 75, w: 972, h: 777 };
const X = { l: 250, c: 637.5, r: 1025 };
const ANCHOR = { l: 'start', c: 'middle', r: 'end' };
const ROW = 96.5;
const KEY_Y = 177; // the first line select key's centre
const TITLE_Y = 130;
const dataY = (r) => 212 + ROW * r;
const labelY = (r) => dataY(r) - 41;
const SCRATCH_Y = 749;
const MSG_Y = 808;

function Cell({ runs, at, y, small }) {
  if (!runs || !runs.length) return null;
  return (
    <text x={X[at]} y={y} textAnchor={ANCHOR[at]} className={small ? 'bi-cdu-text bi-cdu-text--label' : 'bi-cdu-text'} xmlSpace="preserve">
      {runs.map((r, n) => <tspan key={n} className={`bi-cdu-${r.c}`}>{r.t}</tspan>)}
    </text>
  );
}

// A key: its shape, its legend, and one press. A click leaves the typing with the unit.
function Key({ id, label, onKey, x, y, w = 80, h = 72, round, className = '', inert }) {
  const lines = (label || id).split('\n');
  const press = () => { if (!inert) onKey(id); };
  return (
    <g
      className={`bi-cdu-key ${className}${inert ? ' bi-cdu-key--inert' : ''}`}
      role="button"
      tabIndex={inert ? -1 : 0}
      aria-label={inert ? `${lines.join(' ')} (not working here)` : lines.join(' ')}
      aria-disabled={inert || undefined}
      onMouseDown={(e) => e.preventDefault()}
      onClick={press}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); press(); } }}
    >
      {round ? <circle cx={x} cy={y} r={35} /> : <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={5} />}
      {lines.map((l, n) => (
        <text key={n} x={x} y={y + (n - (lines.length - 1) / 2) * (lines.length > 1 ? 28 : 0)} textAnchor="middle" dominantBaseline="central">{l}</text>
      ))}
    </g>
  );
}

function Lsk({ side, row, onKey }) {
  const id = `${side}${row + 1}`;
  const y = KEY_Y + ROW * row;
  const x = side === 'L' ? 48 : 1225;
  const press = () => onKey(id);
  return (
    <g
      className="bi-cdu-key bi-cdu-key--lsk"
      role="button"
      tabIndex={0}
      aria-label={`Line select key ${id}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={press}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); press(); } }}
    >
      {/* The whole strip from the bezel's edge to the glass takes the click. */}
      <rect x={side === 'L' ? 4 : 1126} y={y - 40} width={142} height={80} className="bi-cdu-hit" />
      <rect x={x - 35} y={y - 23} width={70} height={46} rx={4} />
      <circle cx={x} cy={y} r={8} className="bi-cdu-lsk-dot" />
      <path d={side === 'L' ? `M110 ${y}h34` : `M1128 ${y}h34`} className="bi-cdu-lsk-mark" />
    </g>
  );
}

const FN = [
  ['DIR', 'DIR'], ['FPLN', 'FPLN'], ['LEGS', 'LEGS'], ['DEPARR', 'DEP\nARR'], ['PERF', 'PERF'],
  ['MFDMENU', 'MFD\nMENU'], ['MFDADV', 'MFD\nADV'], ['MFDDATA', 'MFD\nDATA'], ['PREV', 'PREV'], ['NEXT', 'NEXT'],
];
const FN_X = [57, 185, 314, 443, 571, 700, 830, 958, 1086, 1215];
const FN_Y = 945;
// The keypad's four rows: three digits, then seven letters.
const PAD = [
  ['1', '2', '3', ...'ABCDEFG'],
  ['4', '5', '6', ...'HIJKLMN'],
  ['7', '8', '9', ...'OPQRSTU'],
  ['.', '0', '+/-', ...'VWXYZ', 'SP', '/'],
];
const PAD_X = [156, 251, 346, 443, 554, 664, 775, 886, 997, 1108];
const PAD_Y = [1052, 1157, 1261, 1365];
const SCREWS = [[26, 80], [1244, 80], [26, 1355], [1244, 1355]];

const NAMED = { Backspace: 'CLR', Delete: 'CLR', PageDown: 'NEXT', PageUp: 'PREV', ' ': 'SP', '-': '+/-' };
const typed = (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return null;
  if (NAMED[e.key]) return NAMED[e.key];
  return /^[a-zA-Z0-9./]$/.test(e.key) ? e.key.toUpperCase() : null;
};

export default function Cdu({ view, onKey }) {
  const box = useRef(null);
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
    <div className="bi-cdu" role="group" aria-label="FMS control display unit" tabIndex={0} ref={box} onKeyDown={onDown} onClick={() => box.current && box.current.focus()}>
      <svg viewBox={`0 0 ${W} ${H}`} className="bi-cdu-unit">
        <rect width={W} height={H} rx={18} className="bi-cdu-bezel" />
        {SCREWS.map(([x, y]) => (
          <g key={`${x}${y}`} className="bi-cdu-screw">
            <circle cx={x} cy={y} r={30} />
            <path d={`M${x - 24} ${y + 6}L${x + 24} ${y - 6}`} />
          </g>
        ))}
        <g role="img" aria-label={`CDU page ${view.title.map((r) => r.t).join('')} ${view.pageNo}`}>
          <rect x={GLASS.x} y={GLASS.y} width={GLASS.w} height={GLASS.h} rx={14} className="bi-cdu-glass" />
          <Cell runs={view.title} at="l" y={TITLE_Y} />
          {view.pageNo && <text x={X.r} y={TITLE_Y} textAnchor="end" className="bi-cdu-text bi-cdu-w">{view.pageNo}</text>}
          {rows.map((r, n) => (
            <g key={n}>
              <Cell runs={r.L} at="l" y={labelY(n)} small />
              <Cell runs={r.C} at="c" y={labelY(n)} small />
              <Cell runs={r.R} at="r" y={labelY(n)} small />
              <Cell runs={r.l} at="l" y={dataY(n)} />
              <Cell runs={r.c} at="c" y={dataY(n)} />
              <Cell runs={r.r} at="r" y={dataY(n)} />
            </g>
          ))}
          <text x={X.l} y={SCRATCH_Y} className="bi-cdu-text bi-cdu-c" xmlSpace="preserve">{'['}<tspan className="bi-cdu-w">{view.scratch}</tspan></text>
          <text x={X.r} y={SCRATCH_Y} textAnchor="end" className="bi-cdu-text bi-cdu-c">]</text>
          {view.msg && view.msgHint && <rect x={X.l - 10} y={MSG_Y - 36} width={view.msg.length * 27 + 20} height={46} className="bi-cdu-hint" />}
          {view.msg && <text x={X.l} y={MSG_Y} className={`bi-cdu-text bi-cdu-text--label ${view.msgHint ? 'bi-cdu-k' : 'bi-cdu-y'}`}>{view.msg}</text>}
          {view.exec && (
            <g>
              <rect x={X.r - 124} y={MSG_Y - 36} width={124} height={46} className="bi-cdu-exec" />
              <text x={X.r - 62} y={MSG_Y} textAnchor="middle" className="bi-cdu-text bi-cdu-text--label bi-cdu-w">EXEC</text>
            </g>
          )}
        </g>
        {[0, 1, 2, 3, 4, 5].map((r) => <Lsk key={`L${r}`} side="L" row={r} onKey={onKey} />)}
        {[0, 1, 2, 3, 4, 5].map((r) => <Lsk key={`R${r}`} side="R" row={r} onKey={onKey} />)}
        <Key id="MSG" onKey={onKey} x={57} y={847} />
        <Key id="EXEC" onKey={onKey} x={1215} y={847} />
        {FN.map(([id, label], n) => <Key key={id} id={id} label={label} onKey={onKey} x={FN_X[n]} y={FN_Y} />)}
        <Key id="IDX" onKey={onKey} x={57} y={PAD_Y[0]} />
        <Key id="TUN" onKey={onKey} x={57} y={PAD_Y[1]} />
        <Key id="CLR" label={'CLR\nDEL'} onKey={onKey} x={1215} y={PAD_Y[0]} />
        <Key id="BRT" label={'BRT\nDIM'} onKey={onKey} x={1215} y={1176} h={120} inert />
        <path d="M108 1260V1008Q108 996 120 996H1156Q1168 996 1168 1008V1240" className="bi-cdu-frame" />
        {PAD.map((line, r) => line.map((d, c) => (
          <Key key={d} id={d} onKey={onKey} x={PAD_X[c]} y={PAD_Y[r]} round={c < 3} className={c < 3 || d.length === 1 ? 'bi-cdu-key--char' : ''} />
        )))}
      </svg>
    </div>
  );
}
