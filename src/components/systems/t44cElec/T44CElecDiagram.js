import { useState, useEffect, useRef, useCallback } from 'react';
import {
  T44C_ELEC_VERBATIM, T44C_ELEC_NUMBERS, T44C_ELEC_ANNUNCIATORS, T44C_ELEC_EPS, T44C_ELEC_INFO,
} from './T44CElecModalData';
import { busState, genEvent, onLine, GEN_START } from './t44cElecModel';
import { InfoModal } from '../InfoModal';
import { Hot } from '../Hot';
import DiagramShell from '../DiagramShell';
import { THEME, DIAGRAM_FONT } from '../diagramTheme';
import { El, Lbl } from '../Notation';
import { ELEC_COLORS, Wire, Hop, HopLayerContext, CB, RedX } from '../elecSymbols';

// ─────────────────────────────────────────────────────────────────────────────
//  T-44C DC electrical system, after NATOPS Figure 2.10-1 Sheet 1: the same parts in the
//  same places. Added from Sheet 2: the avionics master switch and the avionics bus power
//  relays it controls. What each bus powers (Sheets 3 to 5) is in the bus's own modal.
//
//  The page opens as in flight: battery on, both generators on line, avionics master on,
//  AUX BATT armed. Which buses are powered is t44cElecModel.js (pure, tested); this file
//  draws it.
// ─────────────────────────────────────────────────────────────────────────────

const KEYFRAMES = `
  @keyframes t44cElecFlash { 0%,49% { opacity: 1; } 50%,100% { opacity: 0.25; } }
`;

// Bus colours. Subpanel and fuel buses are this diagram's own.
const LOCAL = { ...ELEC_COLORS, sub: '#3f6f8f', fuel: '#7a5c3a' };
const C = { ...THEME, ...LOCAL };
const FONT = DIAGRAM_FONT;

const W_TOTAL = 760;
// The main bus row and everything under it are laid out from these, then drawn UP higher
// (the LOW group), closing the space the upper half does not need.
const MAIN_Y = 515;   // the main bus row
const FUEL_Y = 790;   // the fuel buses and the fuel quantity gauges
const HOT_Y = 902;    // the hot battery bus
const UP = 123;
const GEN_Y = 200;  // the starter-generators' centres, their grounds just under the control panel
const LOW = `translate(0 ${-UP})`;
// Left to right along the main row: left main bus, limiter, battery bus, limiter, right main.
const ROW = { lm: [34, 258], bb: [330, 451], rm: [523, 747] };

// How long a spring-loaded control is held, seconds. The generator switch is released
// "slowly" from reset (NATOPS §15.13.1); the load voltmeter button is held in the aircraft,
// here a click holds it. Both are the site's timings.
const RESET_HELD = 0.9;
const VOLTS_HELD = 3;
const AUX_TEST_HELD = 1;

// ── Small text ───────────────────────────────────────────────────────
function Tx({ x, y, children, size = 6, anchor = 'middle', fill = C.muted, bold = false }) {
  return (
    <text x={x} y={y} style={{
      fontFamily: FONT, fontSize: size, fontWeight: bold ? 700 : 400, fill,
      textAnchor: anchor, dominantBaseline: 'central', letterSpacing: '0.03em',
    }}>
      {children}
    </text>
  );
}

// ── Bus bar: its colour when powered, pale when not ──────────────────
function PBus({ x1, x2, y, label, color, live, onClick }) {
  const bar = (
    <>
      <rect x={x1} y={y - 5} width={x2 - x1} height={10} rx={2} fill={color} opacity={live ? 0.92 : 0.28} />
      <text x={(x1 + x2) / 2} y={y} style={{
        fontFamily: FONT, fontSize: 6.5, fontWeight: 700, fill: live ? '#ffffff' : C.text,
        textAnchor: 'middle', dominantBaseline: 'central', letterSpacing: '0.06em',
      }}>
        {label}
      </text>
    </>
  );
  return <Hot x={x1} y={y - 5} w={x2 - x1} h={10} r={3} out={1.5} onClick={onClick}>{bar}</Hot>;
}

// ── Relay or switch contact, on a wire that stops at its two terminals ──
// v: on a vertical wire (terminals 7 above and below); else horizontal (12 either side).
function Contact({ x, y, v = false, closed = false, live = false }) {
  const color = closed && live ? C.wire : C.wireDead;
  const a = v ? [x, y + 7] : [x - 12, y];
  const b = v ? [x, y - 7] : [x + 12, y];
  const open = v ? [x - 8, y - 4] : [x + 9, y - 9];
  const to = closed ? b : open;
  return (
    <g>
      <line x1={a[0]} y1={a[1]} x2={to[0]} y2={to[1]} stroke={color} strokeWidth={1.4} />
      <circle cx={a[0]} cy={a[1]} r={1.9} fill={color} />
      <circle cx={b[0]} cy={b[1]} r={1.9} fill={color} />
    </g>
  );
}

// ── Circuit breaker ──────────────────────────────────────────────────
// The wire is cut between the breaker's terminals, so current is drawn through the
// breaker alone.
function Brk({ x, y, ...rest }) {
  return (
    <g>
      <line x1={x - 3.4} y1={y} x2={x + 3.4} y2={y} stroke={C.bg} strokeWidth={4.4} />
      <CB x={x} y={y} {...rest} />
    </g>
  );
}

// ── Circuit breaker on a vertical wire, its rating beside it ─────────
function VB({ x, y, live = false, amps, right = false, rev = false }) {
  return (
    <g>
      <g transform={`rotate(90 ${x} ${y})`}><Brk x={x} y={y} live={live} rev={rev} /></g>
      {amps && <Tx x={right ? x + 13 : x - 6} y={y} size={5.5} anchor={right ? 'start' : 'end'}>{amps}</Tx>}
    </g>
  );
}

// ── Diode: the triangle points the way current may pass ──────────────
function Diode({ x, y, dir = 'r' }) {
  const rot = { r: 0, d: 90, l: 180, u: 270 }[dir];
  return (
    <g transform={`rotate(${rot} ${x} ${y})`}>
      <polygon points={`${x - 4},${y - 4} ${x - 4},${y + 4} ${x + 3},${y}`} fill={C.muted} />
      <line x1={x + 3.5} y1={y - 4.5} x2={x + 3.5} y2={y + 4.5} stroke={C.muted} strokeWidth={1.2} />
    </g>
  );
}

// ── Ground, drawn above its stem ─────────────────────────────────────
function GroundUp({ x, y }) {
  return (
    <g stroke={C.stroke} strokeWidth={1}>
      <line x1={x} y1={y} x2={x} y2={y - 7} />
      <line x1={x - 7} y1={y - 7} x2={x + 7} y2={y - 7} />
      <line x1={x - 4.5} y1={y - 10.5} x2={x + 4.5} y2={y - 10.5} />
      <line x1={x - 2} y1={y - 14} x2={x + 2} y2={y - 14} />
    </g>
  );
}
function GroundDown({ x, y }) {
  return (
    <g stroke={C.stroke} strokeWidth={1}>
      <line x1={x - 7} y1={y} x2={x + 7} y2={y} />
      <line x1={x - 4.5} y1={y + 3.5} x2={x + 4.5} y2={y + 3.5} />
      <line x1={x - 2} y1={y + 7} x2={x + 2} y2={y + 7} />
    </g>
  );
}

// ── Current limiter between two buses on the main row ────────────────
// `flow`: null, or which way it passes current along the row ('r' or 'l').
function Fuse({ x1, x2, y, failed, flow, onClick }) {
  const a = x1 + 20, b = x2 - 20, m = (x1 + x2) / 2;
  const live = !failed && !!flow;
  return (
    <Hot x={x1 + 10} y={y - 9} w={x2 - x1 - 20} h={18} r={4} onClick={onClick}>
      <Wire d={`M ${x1} ${y} L ${a - 2} ${y}`} live={live} reverse={flow === 'l'} />
      <Wire d={`M ${b + 2} ${y} L ${x2} ${y}`} live={live} reverse={flow === 'l'} />
      <path d={`M ${a} ${y} C ${a + 6} ${y - 11}, ${m - 3} ${y - 11}, ${m} ${y} S ${b - 6} ${y + 11}, ${b} ${y}`}
        fill="none" stroke={C.muted} strokeWidth={1.2} />
      <circle cx={a} cy={y} r={2.2} fill={C.bg} stroke={C.muted} strokeWidth={0.9} />
      <circle cx={b} cy={y} r={2.2} fill={C.bg} stroke={C.muted} strokeWidth={0.9} />
      {failed && <RedX cx={m} cy={y} size={16} />}
    </Hot>
  );
}

// ── Annunciator light, as the cockpit poster draws them ──────────────
// A black lens whose legend lights in its colour; `solid` (FAULT WARNING) lights the whole
// lens and leaves the legend dark.
const LAMP_LIT = { warning: '#ff4d3d', caution: '#f2c230', white: '#f4f4f4' };
function Lamp({ x, y, w, h = 13, lines, on, kind = 'warning', solid = false, flash = false, size = 4.6, onClick }) {
  const colour = LAMP_LIT[kind];
  const lh = size + 1;
  return (
    <g className={onClick ? 'dgm-hot' : undefined} onClick={onClick}
      style={on && flash ? { animation: 't44cElecFlash 0.7s linear infinite' } : undefined}>
      <rect x={x} y={y} width={w} height={h} rx={1.5} fill={on && solid ? '#c22a22' : '#0b0b0b'}
        stroke="#3a3a3a" strokeWidth={0.8} />
      {lines.map((l, i) => (
        <text key={l} x={x + w / 2} y={y + h / 2 + (i - (lines.length - 1) / 2) * lh} style={{
          fontFamily: FONT, fontSize: size, fontWeight: 700, textAnchor: 'middle', dominantBaseline: 'central',
          fill: on ? (solid ? '#1c0606' : colour) : '#565656', letterSpacing: '0.02em',
        }}>
          {l}
        </text>
      ))}
    </g>
  );
}

// A needle's reading, moved to its new value at a steady rate: a gauge never jumps.
function useEased(target, perSec) {
  const [value, setValue] = useState(target);
  const at = useRef(target);
  useEffect(() => {
    let raf;
    let last = performance.now();
    const tick = now => {
      const step = perSec * (now - last) / 1000;
      last = now;
      const left = target - at.current;
      at.current = Math.abs(left) <= step ? target : at.current + Math.sign(left) * step;
      setValue(at.current);
      if (at.current !== target) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, perSec]);
  return value;
}

// A tapered needle from a hub.
function Needle({ cx, cy, deg, len }) {
  const t = deg * Math.PI / 180;
  const at = (a, R) => `${cx + Math.cos(a) * R},${cy + Math.sin(a) * R}`;
  return <polygon points={`${at(t, len)} ${at(t + Math.PI / 2, 2)} ${at(t - Math.PI / 2, 2)}`} fill="#ffffff" />;
}

// ── Generator volt / loadmeter, as the cockpit poster draws it ────────
// One needle: load on the outer scale (0 to 1.0), bus volts on the inner (0 to 30) while
// the pushbutton under it is held.
function Loadmeter({ cx, cy, load, volts, onPress }) {
  const r = 34, py = cy - 3;
  const deg = f => 210 + Math.min(Math.max(f, 0), 1) * 120;
  const pt = (f, R) => {
    const t = deg(f) * Math.PI / 180;
    return [cx + Math.cos(t) * R, py + Math.sin(t) * R];
  };
  const tick = (f, r1, r2, wd, key) => {
    const [x1, y1] = pt(f, r1), [x2, y2] = pt(f, r2);
    return <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#e8e8e8" strokeWidth={wd} />;
  };
  const txt = (f, R, t, size) => {
    const [x, y] = pt(f, R);
    return <text key={`${t}${R}`} x={x} y={y} style={{ fontFamily: FONT, fontSize: size, fill: '#e8e8e8', textAnchor: 'middle', dominantBaseline: 'central' }}>{t}</text>;
  };
  const [ax, ay] = pt(0, 21), [bx, by] = pt(1, 21);
  const shown = useEased(volts != null ? Number(volts) / 30 : load, 1.4);
  return (
    <g className="dgm-hot" onClick={onPress}>
      <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy} Z`} fill={C.gaugeFace} stroke={C.gaugeBezel} strokeWidth={1} />
      <path d={`M ${ax} ${ay} A 21 21 0 0 1 ${bx} ${by}`} fill="none" stroke="#e8e8e8" strokeWidth={0.9} />
      {Array.from({ length: 11 }, (_, i) => tick(i / 10, 21, i % 5 ? 23.5 : 25.5, i % 5 ? 0.7 : 1.2, `l${i}`))}
      {[[0, '0'], [0.5, '.5'], [1, '1.0']].map(([f, t]) => txt(f, 28.5, t, 4.4))}
      {Array.from({ length: 13 }, (_, i) => tick(i / 12, 18.5, 21, 0.6, `v${i}`))}
      {[[0, '0'], [1 / 3, '10'], [2 / 3, '20'], [1, '30']].map(([f, t]) => txt(f, 15.5, t, 3.2))}
      <text x={cx} y={py - 9.5} style={{ fontFamily: FONT, fontSize: 3.6, fill: '#e8e8e8', textAnchor: 'middle', dominantBaseline: 'central' }}>VOLTS</text>
      <Needle cx={cx} cy={py} deg={deg(shown)} len={24} />
      <path d={`M ${cx - 9} ${cy} A 9 6.5 0 0 1 ${cx + 9} ${cy} Z`} fill="#3d3d3d" />
      <circle cx={cx - 24} cy={cy + 10} r={4.4} fill={C.gaugeFace} stroke={C.gaugeBezel} strokeWidth={0.9} />
      <circle cx={cx - 24} cy={cy + 10} r={volts != null ? 1.8 : 2.6} fill="#4a4a4a" />
      <Tx x={cx - 16} y={cy + 10} size={4.8} anchor="start" fill={volts != null ? C.text : C.muted} bold={volts != null}>
        {volts != null ? `${volts} V` : 'PUSH FOR VOLTS'}
      </Tx>
      <rect className="dgm-hot-ring" x={cx - r - 2} y={cy - r - 2} width={r * 2 + 4} height={r + 19} rx={5}
        fill="none" stroke={C.accentInk} strokeWidth={1} />
    </g>
  );
}

// ESTIMATE: how far the amps needle moves. No publication gives the battery's charge or
// discharge current; only the direction is meant. A battery that is not being charged
// still feeds the hot battery bus, a small discharge.
const BATT_AMPS_SHOWN = { charging: 10, discharging: -30, idle: -3, off: -3 };

// ── Battery volt / ammeter, as the cockpit poster draws it ───────────
// Two needles off one hub: volts on the left scale (10 to 40), amps on the right (60 charge
// at the top, 0, 60 discharge at the bottom).
function BattMeter({ cx, cy, state, volts, onClick }) {
  const r = 31;
  const vDeg = v => 135 + (v - 10) * 3;
  const aDeg = a => -a * 55 / 60;
  const pt = (d, R) => [cx + Math.cos(d * Math.PI / 180) * R, cy + Math.sin(d * Math.PI / 180) * R];
  const tick = (d, major, key) => {
    const [x1, y1] = pt(d, major ? 24.5 : 26.5), [x2, y2] = pt(d, 29);
    return <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#e8e8e8" strokeWidth={major ? 1.2 : 0.6} />;
  };
  const shownVolts = useEased(Number(volts), 6);
  const shownAmps = useEased(BATT_AMPS_SHOWN[state] ?? 0, 45);
  const txt = (d, R, t, size = 4.4) => {
    const [x, y] = pt(d, R);
    return <text key={`${t}${d}`} x={x} y={y} style={{ fontFamily: FONT, fontSize: size, fill: '#e8e8e8', textAnchor: 'middle', dominantBaseline: 'central' }}>{t}</text>;
  };
  return (
    <Hot cx={cx} cy={cy} rc={r} out={2} onClick={onClick}>
      <circle cx={cx} cy={cy} r={r} fill={C.gaugeFace} stroke={C.gaugeBezel} strokeWidth={1.2} />
      {Array.from({ length: 16 }, (_, i) => tick(vDeg(10 + i * 2), i % 5 === 0, `v${i}`))}
      {Array.from({ length: 13 }, (_, i) => tick(aDeg(-60 + i * 10), i % 6 === 0, `a${i}`))}
      {[10, 20, 30, 40].map(v => txt(vDeg(v), 19.5, v))}
      {txt(aDeg(60), 19.5, '60')}{txt(0, 21.5, '0')}{txt(aDeg(-60), 19.5, '60')}
      {txt(-27, 15, '+', 5.5)}{txt(27, 15, '−', 5.5)}
      {txt(270, 23, 'DC', 3.8)}
      {txt(180, 12, 'VOLT', 3.2)}{txt(0, 12, 'AMP', 3.2)}
      <Needle cx={cx} cy={cy} deg={vDeg(shownVolts)} len={23} />
      <Needle cx={cx} cy={cy} deg={aDeg(shownAmps)} len={23} />
      <circle cx={cx} cy={cy} r={5.5} fill="#3d3d3d" />
    </Hot>
  );
}

// ── A primary flight display in miniature: black when it has no power ──
function MiniPfd({ x, y, w = 34, h = 36, on }) {
  const a = 20, mx = x + w / 2, hy = y + a + (h - a) / 2 + 0.5;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={2} fill="#050505" stroke={C.gaugeBezel} strokeWidth={1} />
      {on && (
        <>
          <rect x={x + 1.5} y={y + 1.5} width={w - 3} height={a / 2} fill="#2f77c2" />
          <rect x={x + 1.5} y={y + 1.5 + a / 2} width={w - 3} height={a / 2} fill="#8a5a2a" />
          <line x1={x + 1.5} y1={y + 1.5 + a / 2} x2={x + w - 1.5} y2={y + 1.5 + a / 2} stroke="#ffffff" strokeWidth={0.5} />
          <rect x={x + 2.5} y={y + 3} width={5} height={a - 3} fill="#0a0a0a" opacity={0.6} />
          <rect x={x + w - 7.5} y={y + 3} width={5} height={a - 3} fill="#0a0a0a" opacity={0.6} />
          <path d={`M ${mx - 5} ${y + 3.5 + a / 2} L ${mx} ${y + 1.5 + a / 2} L ${mx + 5} ${y + 3.5 + a / 2}`}
            fill="none" stroke="#f2c230" strokeWidth={1} />
          <circle cx={mx} cy={hy} r={5.6} fill="none" stroke="#e8e8e8" strokeWidth={0.6} />
          <line x1={mx} y1={hy - 5.6} x2={mx} y2={hy + 5.6} stroke="#d14fd1" strokeWidth={0.8} />
        </>
      )}
    </g>
  );
}

// ── Fuel quantity indicator: the fuel diagram's face in miniature ─────
// 0 to 14, pounds x 100, a dome cut flat under the hub, with the yellow arc to 265 pounds
// (NATOPS §4.2.4). It reads only while its fuel bus is powered. The quantity shown is for
// illustration.
const FQ = { r: 66.8, flat: 48.6, k: 34 / 66.8, shownLb: 1000, yellowLb: 265, ink: '#ecebf2' };
const fqDeg = lb => 150 + (Math.max(0, Math.min(1400, lb)) / 1400) * 240;
const fqPt = (lb, R) => {
  const t = fqDeg(lb) * Math.PI / 180;
  return [Math.cos(t) * R, Math.sin(t) * R];
};
const FQ_TEXT = { fontFamily: '"Arial Narrow", "Helvetica Neue", Arial, sans-serif', fill: FQ.ink, textAnchor: 'middle', dominantBaseline: 'central' };
const FQ_FACE = (() => {
  const half = Math.sqrt(FQ.r * FQ.r - FQ.flat * FQ.flat);
  const [yx1, yy1] = fqPt(0, FQ.r - 15), [yx2, yy2] = fqPt(FQ.yellowLb, FQ.r - 15);
  return (
    <g>
      <path d={`M ${-half},${FQ.flat} A ${FQ.r} ${FQ.r} 0 1 1 ${half},${FQ.flat} Z`} fill="#07080c" stroke="#6f6aa8" strokeWidth={1.6} />
      <path d={`M ${yx1},${yy1} A ${FQ.r - 15} ${FQ.r - 15} 0 0 1 ${yx2},${yy2}`} fill="none" stroke="#f2c81e" strokeWidth={8} />
      {Array.from({ length: 29 }, (_, i) => {
        const long = i % 4 === 0;
        const [x1, y1] = fqPt(i * 50, FQ.r - 5), [x2, y2] = fqPt(i * 50, FQ.r - (long ? 17 : 13));
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={FQ.ink} strokeWidth={long ? 1.8 : 1.1} />;
      })}
      {[0, 2, 4, 6, 8, 10, 12, 14].map(n => {
        const [x, y] = fqPt(n * 100, FQ.r - 27);
        return <text key={n} x={x} y={y} style={{ ...FQ_TEXT, fontSize: 12 }}>{n}</text>;
      })}
      <text x={0} y={-21} style={{ ...FQ_TEXT, fontSize: 11 }}>FUEL</text>
      <text x={0} y={28} style={{ ...FQ_TEXT, fontSize: 11 }}>QTY</text>
      <text x={0} y={41} style={{ ...FQ_TEXT, fontSize: 7 }}>LBS X 100</text>
    </g>
  );
})();
function FuelQty({ cx, cy, on, onClick }) {
  const lb = useEased(on ? FQ.shownLb : 0, 700);
  const t = fqDeg(lb) * Math.PI / 180;
  const ux = Math.cos(t), uy = Math.sin(t);
  const base = w => `${ux * 6 - uy * w},${uy * 6 + ux * w}`;
  return (
    <Hot cx={cx} cy={cy} rc={34} out={2} onClick={onClick}>
      <g transform={`translate(${cx} ${cy}) scale(${FQ.k})`}>
        {FQ_FACE}
        <polygon points={`${base(4)} ${ux * FQ.r * 0.66},${uy * FQ.r * 0.66} ${base(-4)}`} fill="#ffffff" />
        <circle cx={0} cy={0} r={8.5} fill="#050506" stroke="#2c2e38" strokeWidth={1} />
      </g>
    </Hot>
  );
}

// ── A labelled box ───────────────────────────────────────────────────
function Part({ x, y, w, h, lines, onClick, size = 6, fill }) {
  const arr = Array.isArray(lines) ? lines : [lines];
  const lh = size + 1.5;
  const body = (
    <>
      <rect x={x} y={y} width={w} height={h} rx={2.5} fill={fill ?? C.box} stroke={C.stroke} strokeWidth={0.7} />
      {arr.map((l, i) => (
        <Tx key={i} x={x + w / 2} y={y + h / 2 + (i - (arr.length - 1) / 2) * lh} size={size} fill={C.text} bold>{l}</Tx>
      ))}
    </>
  );
  return onClick ? <Hot x={x} y={y} w={w} h={h} r={4} out={2} onClick={onClick}>{body}</Hot> : <g>{body}</g>;
}

// ── A load hanging under a fuel bus, with its second feed from the hot battery bus ──
function FuelLoad({ x, amps, lines, live, dual }) {
  return (
    <g>
      <Wire d={`M ${x} ${FUEL_Y + 5} L ${x} ${FUEL_Y + 38}`} live={live} />
      <VB x={x} y={FUEL_Y + 18} live={live} amps={amps} />
      <Diode x={x} y={FUEL_Y + 32} dir="d" />
      <Lbl x={x} y={FUEL_Y + 48} lines={lines} size={5.2} lh={6.3} fill={C.text} />
      {dual && (
        <>
          <Wire d={`M ${x} ${HOT_Y} L ${x} ${HOT_Y - 42}`} live />
          <VB x={x} y={HOT_Y - 16} live rev amps="5A" />
          <Diode x={x} y={HOT_Y - 32} dir="u" />
        </>
      )}
    </g>
  );
}

// ── A toggle switch on the control panel: lever up, centred or down ──
function Toggle({ x, y, pos, onClick }) {
  const dy = pos === 'up' ? -7 : pos === 'down' ? 7 : 0;
  return (
    <Hot cx={x} cy={y} rc={8} out={1} onClick={onClick}>
      <circle cx={x} cy={y} r={4.4} fill={C.bg} stroke={C.stroke} strokeWidth={0.8} />
      <line x1={x} y1={y} x2={x} y2={y + dy} stroke={C.text} strokeWidth={3.2} strokeLinecap="round" />
      <circle cx={x} cy={y + dy} r={1.6} fill={C.text} />
    </Hot>
  );
}

// The control panel's frame and lettering, placed as on the pedestal's start and
// electrical panel (the engine auto ignition and inverter switches, which this diagram
// does not draw, left out).
const PANEL = (
  <g>
    <rect x={616} y={12} width={134} height={142} rx={4} fill={C.box} stroke={C.stroke} strokeWidth={0.8} />
    <Tx x={682.5} y={21} size={5} fill={C.text} bold>IGN &amp; ENG START</Tx>
    <Tx x={682.5} y={51} size={5} fill={C.text} bold>STARTER ONLY</Tx>
    <Lbl x={638} y={64} lines={['AVIONICS', 'MASTER PWR']} size={4.8} lh={5.8} fill={C.text} />
    <Tx x={638} y={99} size={4.8} fill={C.text} bold>OFF</Tx>
    <Lbl x={722} y={64} lines={['AUX BATT', 'ON/ARMED']} size={4.8} lh={5.8} fill={C.text} />
    <Tx x={733} y={85} size={4.8} anchor="start" fill={C.text} bold>OFF</Tx>
    <Tx x={722} y={99} size={4.8} fill={C.text} bold>TEST</Tx>
    <line x1={628} y1={111} x2={654} y2={111} stroke={C.muted} strokeWidth={0.6} />
    <line x1={711} y1={111} x2={737} y2={111} stroke={C.muted} strokeWidth={0.6} />
    <Tx x={682.5} y={111} size={4.6} fill={C.text} bold>MASTER SWITCHES</Tx>
    <Tx x={682.5} y={140} size={4.2} fill={C.muted}>OFF</Tx>
    <path d="M 647 140 L 676 140 M 689 140 L 718 140" stroke={C.muted} strokeWidth={0.6} fill="none" />
    <Tx x={655.7} y={147} size={4.6} fill={C.text} bold>BATT</Tx>
    <Tx x={682.5} y={147} size={4.6} fill={C.text} bold>GEN NO 1</Tx>
    <Tx x={709.3} y={147} size={4.6} fill={C.text} bold>GEN NO 2</Tx>
  </g>
);

// Static captions, built once.
const CAPTIONS = (
  <g>
    <Lbl x={90} y={34} lines={['EXT PWR', 'RECEPTACLE']} size={6} lh={7} fill={C.muted} bold={false} />
    <Tx x={78} y={142} size={5} anchor="end">(SMALL PIN)</Tx>
    <Lbl x={226} y={40} lines={['EXT PWR', 'RELAY']} size={6} lh={7} fill={C.muted} bold={false} />
    <Lbl x={166} y={111} lines={['EXT PWR', 'MONITOR']} size={5.5} lh={6.5} fill={C.muted} bold={false} />
    <Lbl x={182} y={150} lines={['EXT PWR', 'CONT']} size={5.5} lh={6.5} anchor="end" fill={C.muted} bold={false} />
    <Tx x={397} y={33} size={6}>BATT VOLT / AMMETER</Tx>
    <Lbl x={300} y={266} lines={['BATT', 'RELAY']} size={6} lh={7} anchor="end" fill={C.muted} bold={false} />
    <Tx x={602} y={62} size={5.5} anchor="start">ON</Tx>
    <Tx x={602} y={86} size={5.5} anchor="start">OFF</Tx>
    <Lbl x={255} y={302} lines={['LEFT', 'STARTER', 'RELAY']} size={6} lh={7} fill={C.muted} bold={false} />
    <Lbl x={526} y={302} lines={['RIGHT', 'STARTER', 'RELAY']} size={6} lh={7} fill={C.muted} bold={false} />
    <Tx x={368} y={196} size={5}>5A</Tx>
    <Tx x={414} y={316} size={5}>5A</Tx>
    <Tx x={124} y={145} size={5}>5A</Tx>
  </g>
);

// Captions of the main bus row and below, inside the LOW group.
const CAPTIONS_LOW = (
  <g>
    <Lbl x={294} y={485} lines={['LEFT CURRENT', 'LIMITER']} size={5.6} lh={6.6} fill={C.muted} bold={false} />
    <Lbl x={487} y={485} lines={['RIGHT CURRENT', 'LIMITER']} size={5.6} lh={6.6} fill={C.muted} bold={false} />
    <Tx x={294} y={531} size={5.5}>325A</Tx>
    <Tx x={487} y={531} size={5.5}>325A</Tx>
    <Tx x={335} y={FUEL_Y - 43} size={6}>L. FUEL QTY</Tx>
    <Tx x={446} y={FUEL_Y - 43} size={6}>R. FUEL QTY</Tx>
    <Tx x={238} y={762} size={5.5} anchor="start" fill={C.text} bold>AHRS1</Tx>
    <Tx x={543} y={762} size={5.5} anchor="end" fill={C.text} bold>AHRS2</Tx>
    <Tx x={222} y={747.5} size={5}>10A</Tx>
    <Tx x={222} y={771} size={5}>2A</Tx>
    <Tx x={559} y={747.5} size={5}>10A</Tx>
    <Tx x={559} y={771} size={5}>2A</Tx>
    <Tx x={270} y={FUEL_Y + 12} size={5}>5A</Tx>
    <Tx x={511} y={FUEL_Y + 12} size={5}>5A</Tx>
    <Tx x={478} y={668} size={5}>10A(R)</Tx>
  </g>
);

// The avionics essential bus's five loads ("CRANE"), with their breakers.
const ESS_LOADS = [
  [300, '10A', 'ESIS'], [345, '7.5A', 'COM1'], [390, '2A', 'RTU'], [435, '3A', 'NAV1'], [480, '2A', 'PLT AUDIO'],
];

export default function T44CElecDiagram({ fullPage } = {}) {
  const [sel, setSel] = useState(null);
  const closeInfo = useCallback(() => setSel(null), []);
  const [hopLayer, setHopLayer] = useState(null);
  // A part opens its modal only if its record has something to say.
  const info = id => (T44C_ELEC_INFO[id]?.items ? () => setSel(id) : undefined);

  // Controls. As in flight: everything on.
  const [batt, setBatt] = useState(true);
  const [extPwr, setExtPwr] = useState(false);
  const [gens, setGens] = useState({ l: GEN_START, r: GEN_START });
  const [starter, setStarter] = useState({ l: false, r: false });
  const [avMaster, setAvMaster] = useState(true);
  const [aux, setAux] = useState('on');
  // Sim faults.
  const [fail, setFail] = useState({ genL: false, genR: false, limL: false, limR: false });
  const togFail = k => setFail(f => ({ ...f, [k]: !f[k] }));

  // A generator that fails is taken off by its control box and stays off until reset.
  useEffect(() => { if (fail.genL) setGens(g => ({ ...g, l: genEvent(g.l, 'fault', true) })); }, [fail.genL]);
  useEffect(() => { if (fail.genR) setGens(g => ({ ...g, r: genEvent(g.r, 'fault', true) })); }, [fail.genR]);

  // The generator switch: ON to OFF, or OFF through reset (held a moment) to ON.
  const clickGen = side => setGens(g => {
    const cur = g[side];
    if (cur.sw === 'reset') return g;
    const failed = side === 'l' ? fail.genL : fail.genR;
    return { ...g, [side]: genEvent(cur, cur.sw === 'on' ? 'off' : 'reset', failed) };
  });
  const resetting = `${gens.l.sw}|${gens.r.sw}`;
  useEffect(() => {
    if (!resetting.includes('reset')) return undefined;
    const id = setTimeout(() => setGens(g => ({
      l: g.l.sw === 'reset' ? genEvent(g.l, 'release') : g.l,
      r: g.r.sw === 'reset' ? genEvent(g.r, 'release') : g.r,
    })), RESET_HELD * 1000);
    return () => clearTimeout(id);
  }, [resetting]);

  // AUX BATT switch: OFF, through TEST (held a moment), to ON/ARMED; ON/ARMED back to OFF.
  const clickAux = () => setAux(a => (a === 'on' ? 'off' : a === 'off' ? 'test' : a));
  useEffect(() => {
    if (aux !== 'test') return undefined;
    const id = setTimeout(() => setAux('on'), AUX_TEST_HELD * 1000);
    return () => clearTimeout(id);
  }, [aux]);

  // The gangbar forces the battery and generator switches off.
  const gangbar = () => {
    setBatt(false);
    setGens(g => ({ l: genEvent(g.l, 'off'), r: genEvent(g.r, 'off') }));
  };

  // Load voltmeter pushbuttons.
  const [held, setHeld] = useState({ l: false, r: false });
  const holdRef = useRef({});
  const pressVolts = side => {
    setHeld(h => ({ ...h, [side]: true }));
    clearTimeout(holdRef.current[side]);
    holdRef.current[side] = setTimeout(() => setHeld(h => ({ ...h, [side]: false })), VOLTS_HELD * 1000);
  };
  useEffect(() => () => Object.values(holdRef.current).forEach(clearTimeout), []);

  const genL = onLine(gens.l, fail.genL, starter.l);
  const genR = onLine(gens.r, fail.genR, starter.r);
  const s = busState({ batt, extPwr, genL, genR, limL: !fail.limL, limR: !fail.limR, avMaster, aux });
  const L = s.live;

  // FAULT WARNING flashes when a red light comes on, until its face is pressed.
  const [faultWarning, setFaultWarning] = useState(false);
  const wasOut = useRef({ l: false, r: false });
  useEffect(() => {
    const was = wasOut.current;
    if ((s.lights.lhGenOut && !was.l) || (s.lights.rhGenOut && !was.r)) setFaultWarning(true);
    wasOut.current = { l: s.lights.lhGenOut, r: s.lights.rhGenOut };
  }, [s.lights.lhGenOut, s.lights.rhGenOut]);

  // Current in the battery's leads: down to the bus when it or external power is the
  // source, up from the bus while a generator charges it.
  const battFlows = batt && (s.battery === 'charging' || s.battery === 'discharging');
  const charging = s.battery === 'charging';
  const downToBus = extPwr || s.battery === 'discharging';
  const busLead = extPwr || battFlows;
  const startL = starter.l && L.bb;
  const startR = starter.r && L.bb;
  // The auxiliary power supply's lead: charging off the bus, or feeding the essential bus.
  const apsLead = s.auxFeeding || (s.essNormal && aux === 'on');

  const genSwitch = (side, x) => {
    const g = gens[side];
    const on = side === 'l' ? genL : genR;
    const m = side === 'l' ? 1 : -1;
    const to = g.sw === 'on' ? [x, 476] : g.sw === 'off' ? [x - 19 * m, 472] : [x + 19 * m, 472];
    const color = on ? C.wire : C.wireDead;
    return (
      <g transform={`translate(0 ${GEN_Y - 320})`}>
      <Hot x={x - 33} y={446} w={66} h={36} r={4} onClick={info('genSw')}>
        <line x1={x} y1={452} x2={to[0]} y2={to[1]} stroke={color} strokeWidth={1.4} />
        <circle cx={x} cy={452} r={1.9} fill={color} />
        <circle cx={x} cy={476} r={1.9} fill={color} />
        <circle cx={x - 19 * m} cy={472} r={1.9} fill={C.wireDead} />
        <circle cx={x + 19 * m} cy={472} r={1.9} fill={C.wireDead} />
        <Tx x={x - 23 * m} y={464} size={5} anchor={side === 'l' ? 'end' : 'start'}>OFF</Tx>
        <Tx x={x + 23 * m} y={464} size={5} anchor={side === 'l' ? 'start' : 'end'}>RESET</Tx>
      </Hot>
      </g>
    );
  };

  return (
    <DiagramShell
      fullPage={fullPage}
      keyframes={KEYFRAMES}
      tabLabels={{ eicas: 'Annunciators' }}
      attribution={null}
      briefing={{
        verbatim: T44C_ELEC_VERBATIM, numbers: T44C_ELEC_NUMBERS,
        eicas: T44C_ELEC_ANNUNCIATORS, eps: T44C_ELEC_EPS, conditionalSteps: true,
      }}
      sims={[
        { active: fail.genL, onClick: () => togFail('genL'), label: 'LH Gen Out', kind: 'warn', col: 1, row: 1 },
        { active: fail.genR, onClick: () => togFail('genR'), label: 'RH Gen Out', kind: 'warn', col: 2, row: 1 },
        { active: fail.limL, onClick: () => togFail('limL'), label: 'LH Limiter', kind: 'caution', col: 1, row: 2 },
        { active: fail.limR, onClick: () => togFail('limR'), label: 'RH Limiter', kind: 'caution', col: 2, row: 2 },
      ]}
    >
      {sel && T44C_ELEC_INFO[sel] && (
        <InfoModal key={sel} title={T44C_ELEC_INFO[sel].title} items={T44C_ELEC_INFO[sel].items}
          photos={T44C_ELEC_INFO[sel].photos} onClose={closeInfo} theme={C} />
      )}
      <HopLayerContext.Provider value={hopLayer}>
        <svg viewBox={`0 0 ${W_TOTAL} ${HOT_Y + 60 - UP}`} width="100%" style={{ display: 'block' }}>
          {CAPTIONS}

          {/* ═══ Hot battery bus feed: off the battery, round the left edge ═══ */}
          <Wire d={`M 329 184 L 288 184 L 288 12 L 9 12 L 9 ${HOT_Y - UP} L 34 ${HOT_Y - UP}`} live />

          {/* ═══ External power ═══ */}
          <g className="dgm-hot" onClick={() => setExtPwr(v => !v)}>
            <rect x={16} y={104} width={52} height={20} rx={2}
              fill={extPwr ? C.boxAlt : 'transparent'} stroke={extPwr ? C.wire : C.stroke} strokeWidth={0.7} />
            <Tx x={42} y={110} size={5.5} bold fill={extPwr ? C.wire : C.muted}>{extPwr ? 'UNPLUG' : 'PLUG IN'}</Tx>
            <Tx x={42} y={118} size={5.5} bold fill={extPwr ? C.wire : C.muted}>EXT PWR</Tx>
          </g>
          <Wire d="M 86 62 L 66 62 L 66 72" />
          <GroundDown x={66} y={72} />
          <Wire d="M 94 93 L 214 93 L 214 66" live={extPwr} />
          <Wire d="M 238 66 L 238 93 L 257 93 L 257 290 L 329 290" live={extPwr} />
          <Wire d="M 94 133 L 220 133" live={extPwr} dim />
          <Brk x={124} y={133} live={extPwr} dim />
          <Wire d="M 220 142 L 190 142 L 190 164" live={extPwr} dim />
          <Diode x={190} y={155} dir="d" />
          <GroundDown x={190} y={164} />
          <Hot x={82} y={50} w={16} h={96} r={3} out={2} onClick={info('extPwr')}>
            <rect x={82} y={50} width={16} height={96} rx={2} fill={C.box} stroke={C.stroke} strokeWidth={0.7} />
            {[62, 93, 133].map(y => <circle key={y} cx={90} cy={y} r={2.6} fill={C.bg} stroke={C.muted} strokeWidth={0.9} />)}
          </Hot>
          <rect x={160} y={127} width={12} height={12} fill={C.box} stroke={C.stroke} strokeWidth={0.7} />
          <rect x={220} y={126} width={12} height={22} fill={C.box} stroke={C.stroke} strokeWidth={0.7} />
          <line x1={226} y1={126} x2={226} y2={70} stroke={C.muted} strokeWidth={0.8} strokeDasharray="3 2" />
          <Hot x={210} y={54} w={32} h={18} r={4} onClick={info('extRelay')}>
            <Contact x={226} y={66} closed={extPwr} live={extPwr} />
          </Hot>

          {/* ═══ Battery, shunt, meter ═══ */}
          <GroundUp x={329} y={44} />
          <rect x={323} y={44} width={12} height={56} fill={C.box} stroke={C.stroke} strokeWidth={0.7} />
          {'SHUNT'.split('').map((ch, i) => <Tx key={i} x={329} y={52 + i * 10} size={5.5}>{ch}</Tx>)}
          <path d="M 335 58 L 368 58 M 335 86 L 368 86" stroke={C.stroke} strokeWidth={0.8} fill="none" />
          <Wire d="M 329 100 L 329 130" live reverse={charging} />
          <BattMeter cx={397} cy={72} state={s.battery} volts={s.battVolts} onClick={info('battMeter')} />
          <Part x={300} y={130} w={58} h={26} lines="BATTERY" onClick={info('battery')} />
          <Wire d="M 329 156 L 329 184" live reverse={charging} />
          <Wire d="M 329 184 L 329 263" live={battFlows} reverse={charging} />
          <Hot x={317} y={258} w={24} h={24} r={4} onClick={info('battRelay')}>
            <Contact x={329} y={270} v closed={batt} live={battFlows} />
          </Hot>
          <Wire d="M 329 277 L 329 290" live={battFlows} reverse={charging} />
          <Wire d={`M 329 290 L 329 326 L 385 326 L 385 ${MAIN_Y - UP}`} live={busLead} reverse={!downToBus} />

          {/* Battery relay coil: fed from the battery and from the bus side, through the BATT switch */}
          <Wire d="M 329 184 L 374 184" live dim />
          <Wire d="M 374 184 L 450 184 L 450 28 L 594 28 L 594 62" live={batt} dim />
          <Brk x={368} y={184} live dim />
          {/* The meter's own lead, off that breaker */}
          <Wire d="M 374 183 L 397 165 L 397 104" live dim />
          <Diode x={417} y={184} />
          <Wire d="M 329 304 L 502 304 L 502 184 L 483 184" live={batt && L.bb} dim />
          <Wire d="M 473 184 L 450 184" live={batt && L.bb} dim />
          <Hop x={478} y={184} live={batt && L.bb} dim rev />
          <Brk x={414} y={304} live={batt && L.bb} dim />
          <Diode x={470} y={304} />
          <Wire d="M 560 74 L 478 74 L 478 245 L 376 245 L 376 264" live={batt} dim />
          <rect x={370} y={264} width={34} height={12} fill={C.box} stroke={C.stroke} strokeWidth={0.7} />
          <path d="M 398 264 L 398 254 L 455 254 L 455 263" stroke={C.stroke} strokeWidth={1} fill="none" />
          <GroundDown x={455} y={263} />
          <line x1={370} y1={270} x2={337} y2={270} stroke={C.muted} strokeWidth={0.8} strokeDasharray="3 2" />
          <Hot x={516} y={50} w={28} h={18} r={3} onClick={info('battSw')}>
            <Lbl x={530} y={58} lines={['BATT', 'SW']} size={6} lh={7} fill={C.muted} bold={false} />
          </Hot>
          <Hot x={552} y={54} w={48} h={40} r={4} onClick={info('battSw')}>
            <line x1={560} y1={74} x2={594} y2={batt ? 62 : 86} stroke={batt ? C.wire : C.wireDead} strokeWidth={1.4} />
            <circle cx={560} cy={74} r={1.9} fill={batt ? C.wire : C.wireDead} />
            <circle cx={594} cy={62} r={1.9} fill={batt ? C.wire : C.wireDead} />
            <circle cx={594} cy={86} r={1.9} fill={C.wireDead} />
          </Hot>

          {/* ═══ The FAULT WARNING flasher and the GEN OUT annunciators, top centre ═══ */}
          <Lamp x={316} y={3} w={28} h={18} lines={['FAULT', 'WARNING']} on={faultWarning && L.sub} solid flash
            size={4.2} onClick={() => setFaultWarning(false)} />
          <Lamp x={352} y={4} w={42} h={16} lines={['LH GEN', 'OUT']} on={s.lights.lhGenOut} />
          <Lamp x={402} y={4} w={42} h={16} lines={['RH GEN', 'OUT']} on={s.lights.rhGenOut} />

          {/* ═══ Control panel: every switch, where the pedestal has it ═══ */}
          {PANEL}
          <Toggle x={667.2} y={36} pos={starter.l ? 'up' : 'mid'} onClick={() => setStarter(v => ({ ...v, l: !v.l }))} />
          <Toggle x={697.8} y={36} pos={starter.r ? 'up' : 'mid'} onClick={() => setStarter(v => ({ ...v, r: !v.r }))} />
          <Hot x={711} y={26.5} w={36} h={19} r={3} out={1.5} onClick={info('aps')}>
            <Lamp x={712} y={27.5} w={34} h={8.5} kind="caution" lines={['AUX ON']} on={s.lights.auxOn} />
            <Lamp x={712} y={36} w={34} h={8.5} kind="white" lines={['AUX TEST']} on={s.lights.auxTest} />
          </Hot>
          <Toggle x={638} y={85} pos={avMaster ? 'up' : 'down'} onClick={() => setAvMaster(v => !v)} />
          <Toggle x={722} y={85} pos={aux === 'on' ? 'up' : aux === 'test' ? 'down' : 'mid'} onClick={clickAux} />
          {/* The gang bar: pushed, it takes the three master switches to OFF */}
          <Hot x={641} y={115} w={83} h={7} r={3} out={1} onClick={gangbar}>
            <path d="M 644 135 L 644 120 Q 644 118 646 118 L 719 118 Q 721 118 721 120 L 721 135"
              fill="none" stroke={C.muted} strokeWidth={2.2} strokeLinecap="round" />
          </Hot>
          <Toggle x={655.7} y={129} pos={batt ? 'up' : 'down'} onClick={() => setBatt(v => !v)} />
          {[['l', 682.5], ['r', 709.3]].map(([side, x]) => (
            <Toggle key={side} x={x} y={129} onClick={() => clickGen(side)}
              pos={gens[side].sw === 'reset' ? 'up' : gens[side].sw === 'on' ? 'mid' : 'down'} />
          ))}

          {/* ═══ Starter-generators ═══ */}
          {[['l', 99, genL, fail.genL, startL], ['r', 682, genR, fail.genR, startR]].map(([side, x, on, bad, cranking]) => {
            const m = side === 'l' ? 1 : -1;
            const mx = x + 71 * m;             // loadmeter
            const G = GEN_Y;
            return (
              <g key={side}>
                <GroundUp x={x} y={G - 30} />
                <Wire d={`M ${x} ${G + 30} L ${x} ${G + 96}`} live={on} />
                <Wire d={`M ${x} ${G + 122} L ${x} ${G + 132}`} live={on} />
                <Wire d={`M ${x} ${G + 156} L ${x} ${MAIN_Y - UP}`} live={on} />
                <rect x={x - 6} y={G + 48} width={12} height={30} fill={C.box} stroke={C.stroke} strokeWidth={0.7} />
                <path d={`M ${x + 6 * m} ${G + 56} L ${mx - 32 * m} ${G + 72} M ${x + 6 * m} ${G + 70} L ${mx - 34 * m} ${G + 82}`}
                  stroke={C.stroke} strokeWidth={0.8} fill="none" />
                <Hot cx={x} cy={G} rc={30} out={2} onClick={info('gen')}>
                  <circle cx={x} cy={G} r={30} fill={C.box} stroke={on || cranking ? C.wire : C.stroke} strokeWidth={on || cranking ? 1.4 : 0.8} />
                  <Lbl x={x} y={G - 7} lines={[side === 'l' ? 'LEFT' : 'RIGHT', 'STARTER', 'GENERATOR']} size={5.6} lh={7} fill={C.text} />
                </Hot>
                {bad && <RedX cx={x} cy={G} size={34} />}
                <Loadmeter cx={mx} cy={G + 82} load={side === 'l' ? s.load.l : s.load.r}
                  volts={held[side] ? (s.volts[side] ?? '0') : null} onPress={() => pressVolts(side)} />
                <Part x={x - 36} y={G + 96} w={72} h={26} lines={[side === 'l' ? 'L. GEN.' : 'R. GEN.', 'CONT. BOX']} onClick={info('gcb')} />
                {genSwitch(side, x)}
                <Hot x={side === 'l' ? x + 9 : x - 37} y={G + 162} w={28} h={16} r={3} onClick={info('genSw')}>
                  <Lbl x={x + 12 * m} y={G + 168} lines={[side === 'l' ? 'L. GEN' : 'R. GEN', 'SWITCH']} size={5.4} lh={6.4}
                    anchor={side === 'l' ? 'start' : 'end'} fill={C.muted} bold={false} />
                </Hot>
                <Hot x={mx - 26} y={G + 27} w={52} h={18} r={3} onClick={info('loadmeter')}>
                  <Lbl x={mx} y={G + 34} lines={[side === 'l' ? 'LEFT VOLT /' : 'RIGHT VOLT /', 'LOAD METER']} size={6} lh={7} fill={C.muted} bold={false} />
                </Hot>
              </g>
            );
          })}

          {/* Starters: off the battery bus, through each starter relay */}
          <Wire d={`M 345 ${MAIN_Y - UP} L 345 352 L 267 352 L 267 334`} live={startL} />
          <Wire d={`M 243 334 L 243 358 L 210 358 L 210 ${GEN_Y} L 129 ${GEN_Y}`} live={startL} />
          <Wire d={`M 436 ${MAIN_Y - UP} L 436 352 L 514 352 L 514 334`} live={startR} />
          <Wire d={`M 538 334 L 538 358 L 571 358 L 571 ${GEN_Y} L 652 ${GEN_Y}`} live={startR} />
          {[['l', 255], ['r', 526]].map(([side, x]) => (
            <g key={side}>
              <Hot x={x - 16} y={322} w={32} h={18} r={4} onClick={info('starterRelay')}>
                <Contact x={x} y={334} closed={starter[side]} live={side === 'l' ? startL : startR} />
              </Hot>
              <line x1={x} y1={340} x2={x} y2={358} stroke={C.muted} strokeWidth={0.8} strokeDasharray="3 2" />
              <rect x={x - 6} y={358} width={12} height={20} rx={1.5}
                fill={starter[side] ? C.boxAlt : C.box} stroke={starter[side] ? C.wire : C.stroke} strokeWidth={0.8} />
              <Tx x={x} y={368} size={4.6} fill={starter[side] ? C.wire : C.muted} bold>{starter[side] ? 'ON' : 'OFF'}</Tx>
              <Lbl x={side === 'l' ? x - 12 : x + 12} y={362} lines={[side === 'l' ? 'LEFT' : 'RIGHT', 'STARTER', 'SWITCH']}
                size={5.6} lh={6.8} anchor={side === 'l' ? 'end' : 'start'} fill={C.muted} bold={false} />
            </g>
          ))}

          <g transform={LOW}>
          {CAPTIONS_LOW}
          {/* ═══ Feeds off the main buses ═══ */}
          {/* Subpanel buses: either main bus, through isolation diodes */}
          <Wire d={`M 236 ${MAIN_Y} L 236 567 L 262 567`} live={L.lm} />
          <Wire d={`M 200 ${MAIN_Y} L 200 603 L 262 603`} live={L.lm} />
          <Wire d={`M 545 ${MAIN_Y} L 545 567 L 519 567`} live={L.rm} />
          <Wire d={`M 581 ${MAIN_Y} L 581 603 L 519 603`} live={L.rm} />
          <VB x={236} y={536} live={L.lm} amps="50A" right />
          <VB x={200} y={536} live={L.lm} amps="50A" />
          <VB x={545} y={536} live={L.rm} amps="50A" />
          <VB x={581} y={536} live={L.rm} amps="50A" />
          <Diode x={250} y={567} /><Diode x={250} y={603} />
          <Diode x={531} y={567} dir="l" /><Diode x={531} y={603} dir="l" />

          {/* Avionics buses, each through its power relay */}
          <Wire d={`M 120 ${MAIN_Y} L 120 633`} live={L.lm && avMaster} />
          <Wire d="M 120 647 L 120 696 L 130 696" live={L.av1} />
          <VB x={120} y={536} live={L.lm && avMaster} amps="30A" />
          <Hot x={110} y={630} w={20} h={20} r={4} onClick={info('avMaster')}>
            <Contact x={120} y={640} v closed={avMaster} live={L.av1} />
          </Hot>
          <Wire d={`M 661 ${MAIN_Y} L 661 633`} live={L.rm && avMaster} />
          <Wire d="M 661 647 L 661 696 L 651 696" live={L.av2} />
          <VB x={661} y={536} live={L.rm && avMaster} amps="30A" />
          <Hot x={651} y={630} w={20} h={20} r={4} onClick={info('avMaster')}>
            <Contact x={661} y={640} v closed={avMaster} live={L.av2} />
          </Hot>
          <Wire d={`M 617 ${MAIN_Y} L 617 583`} live={L.rm && avMaster} />
          <Wire d="M 617 597 L 617 639 L 600 639" live={L.av3} />
          <VB x={617} y={536} live={L.rm && avMaster} amps="30A" />
          <Hot x={607} y={580} w={20} h={20} r={4} onClick={info('avMaster')}>
            <Contact x={617} y={590} v closed={avMaster} live={L.av3} />
          </Hot>
          <line x1={140} y1={643} x2={128} y2={641} stroke={C.muted} strokeWidth={0.8} strokeDasharray="3 2" />
          <Hot x={140} y={632} w={62} h={22} r={4} out={2} onClick={info('avMaster')}>
            <rect x={140} y={632} width={62} height={22} rx={2.5} fill={avMaster ? C.boxAlt : C.box}
              stroke={avMaster ? C.wire : C.stroke} strokeWidth={0.8} />
            <Tx x={171} y={639} size={5.2} fill={C.text} bold>AVIONICS MASTER</Tx>
            <Tx x={171} y={647} size={5.2} fill={avMaster ? C.wire : C.muted} bold>{avMaster ? 'ON' : 'OFF'}</Tx>
          </Hot>

          {/* Fuel buses */}
          <Wire d={`M 40 ${MAIN_Y} L 40 ${FUEL_Y}`} live={L.lm} />
          <VB x={40} y={536} live={L.lm} amps="20A" right />
          <Wire d={`M 741 ${MAIN_Y} L 741 ${FUEL_Y}`} live={L.rm} />
          <VB x={741} y={536} live={L.rm} amps="20A" />

          {/* ═══ Avionics essential bus and the auxiliary power supply ═══ */}
          <Wire d="M 290 603 L 290 633" live={s.essNormal} />
          <VB x={290} y={618} live={s.essNormal} amps="30A" />
          <Hot x={280} y={630} w={20} h={20} r={4} onClick={info('avMaster')}>
            <Contact x={290} y={640} v closed={avMaster} live={s.essNormal} />
          </Hot>
          <Wire d="M 290 647 L 290 656 L 300 656" live={s.essNormal} />
          <Wire d="M 358 656 L 372 656 L 372 678 L 268 678 L 268 691" live={L.ess} />
          <Wire d="M 372 678 L 512 678 L 512 691" live={L.ess} />
          <Wire d="M 372 656 L 386 656" live={apsLead} reverse={s.auxFeeding} />
          <Wire d="M 446 656 L 512 656 L 512 678" live={s.auxFeeding} />
          <Brk x={478} y={656} live={s.auxFeeding} />
          <path d="M 416 645 L 416 636 M 409 636 L 423 636 M 412.5 632.5 L 419.5 632.5 M 416 632.5 L 416 626"
            stroke={C.muted} strokeWidth={1} fill="none" />
          <Hot x={300} y={645} w={58} h={22} r={4} out={2} onClick={info('aps')}>
            <rect x={300} y={645} width={58} height={22} rx={2.5} fill={aux === 'off' ? C.box : C.boxAlt}
              stroke={aux === 'off' ? C.stroke : C.wire} strokeWidth={0.8} />
            <Tx x={329} y={652} size={5.2} fill={C.text} bold>AUX BATT SWITCH</Tx>
            <Tx x={329} y={660} size={5.2} fill={aux === 'off' ? C.muted : C.wire} bold>
              {aux === 'on' ? 'ON/ARMED' : aux === 'test' ? 'TEST' : 'OFF'}
            </Tx>
          </Hot>
          <Part x={386} y={645} w={60} h={22} lines={['AUX PWR', 'SUPPLY']} size={5.4} onClick={info('aps')} />
          {ESS_LOADS.map(([x, amps, name]) => (
            <g key={name}>
              <Wire d={`M ${x} 701 L ${x} 728`} live={L.ess} />
              <VB x={x} y={714} live={L.ess} amps={amps} />
              <Tx x={x} y={736} size={5.4} fill={C.text} bold>{name}</Tx>
            </g>
          ))}

          {/* DC-DC converters, each off its avionics bus */}
          {[['l', 140, 152, L.av1, s.pfd1], ['r', 641, 573, L.av2, s.pfd2]].map(([side, x, bx, on, pfd]) => {
            const m = side === 'l' ? 1 : -1;
            const edge = side === 'l' ? bx + 56 : bx;        // the box's output side
            const far = edge + 28 * m;
            const px = side === 'l' ? far : far - 34;
            return (
              <g key={side}>
                <Wire d={`M ${x} 701 L ${x} 751 L ${side === 'l' ? bx : bx + 56} 751`} live={on} />
                <VB x={x} y={716} live={on} amps="15A" right={side === 'r'} />
                <Wire d={`M ${edge} 740 L ${far} 740`} live={on} />
                <Wire d={`M ${edge} 762 L ${far} 762`} live={on} />
                <Brk x={edge + 14 * m} y={740} live={on} rev={side === 'r'} />
                <Brk x={edge + 14 * m} y={762} live={on} rev={side === 'r'} />
                <Part x={bx} y={733} w={56} h={36} lines={[side === 'l' ? 'NO.1' : 'NO.2', 'DC-DC', 'CONV']} size={5.6} onClick={info('conv')} />
                <MiniPfd x={px} y={712} on={pfd} />
                <Tx x={px + 17} y={753.5} size={5.2} fill={C.text} bold>{side === 'l' ? 'PFD1' : 'PFD2'}</Tx>
              </g>
            );
          })}

          {/* ═══ Fuel buses, their gauges and loads; the hot battery bus's own loads ═══ */}
          <Wire d={`M 240 ${FUEL_Y} L 301 ${FUEL_Y}`} live={L.fuel1} />
          <Brk x={270} y={FUEL_Y} live={L.fuel1} />
          <Wire d={`M 541 ${FUEL_Y} L 480 ${FUEL_Y}`} live={L.fuel2} />
          <Brk x={511} y={FUEL_Y} live={L.fuel2} rev />
          <FuelQty cx={335} cy={FUEL_Y} on={L.fuel1} onClick={info('fuelQty')} />
          <FuelQty cx={446} cy={FUEL_Y} on={L.fuel2} onClick={info('fuelQty')} />
          <FuelLoad x={48} amps="5A" lines={['X FEED', 'VALVE']} live={L.fuel1} dual />
          <FuelLoad x={92} amps="5A" lines={['FUEL', 'PRESSURE', 'LIGHT']} live={L.fuel1} />
          <FuelLoad x={136} amps="5A" lines={['FIREWALL', 'VALVE']} live={L.fuel1} dual />
          <FuelLoad x={180} amps="5A" lines={['L.', 'TRANSFER', 'PUMP']} live={L.fuel1} />
          <FuelLoad x={224} amps="10A" lines={['L.', 'BOOST', 'PUMP']} live={L.fuel1} dual />
          <FuelLoad x={557} amps="10A" lines={['R.', 'BOOST', 'PUMP']} live={L.fuel2} dual />
          <FuelLoad x={601} amps="5A" lines={['R.', 'TRANSFER', 'PUMP']} live={L.fuel2} />
          <FuelLoad x={645} amps="5A" lines={['R.', 'FIREWALL', 'VALVE']} live={L.fuel2} dual />
          <FuelLoad x={733} amps="5A" lines={['FUEL', 'PRESSURE', 'LIGHT']} live={L.fuel2} />
          {[[300, ['L.', 'FIRE', 'EXT']], [335, ['R.', 'FIRE', 'EXT']], [372, ['THRESHOLD', 'LIGHTS']]].map(([x, lines]) => (
            <g key={x}>
              <Wire d={`M ${x} ${HOT_Y} L ${x} ${HOT_Y - 58}`} live />
              <VB x={x} y={HOT_Y - 24} live rev />
              <Lbl x={x} y={lines.length === 3 ? HOT_Y - 78 : HOT_Y - 72} lines={lines} size={5.2} lh={6.3} fill={C.text} />
            </g>
          ))}
          <Wire d={`M 438 ${HOT_Y} L 438 ${HOT_Y - 40}`} live />
          <VB x={438} y={HOT_Y - 22} live rev />
          <rect x={396} y={HOT_Y - 82} width={84} height={42} rx={2} fill={C.box} stroke={C.stroke} strokeWidth={0.6} />
          <Lbl x={438} y={HOT_Y - 74} lines={['WING SPAR LIGHT', 'AFT COMPARTMENT LIGHT', 'BAGGAGE DOOR OPEN LIGHT', 'CABIN DOOR OBSERVER LIGHT', 'CROSSFEED LIGHT']}
            size={4.5} lh={7.2} fill={C.text} bold={false} />

          {/* ═══ Buses, drawn over the wire ends ═══ */}
          <PBus x1={ROW.lm[0]} x2={ROW.lm[1]} y={MAIN_Y} label="LEFT MAIN BUS" color={C.gen} live={L.lm} onClick={info('lm')} />
          <PBus x1={ROW.bb[0]} x2={ROW.bb[1]} y={MAIN_Y} label="BATTERY BUS" color={C.bat} live={L.bb} onClick={info('bb')} />
          <PBus x1={ROW.rm[0]} x2={ROW.rm[1]} y={MAIN_Y} label="RIGHT MAIN BUS" color={C.gen} live={L.rm} onClick={info('rm')} />
          <Fuse x1={ROW.lm[1]} x2={ROW.bb[0]} y={MAIN_Y} failed={fail.limL} onClick={info('limiter')}
            flow={s.limiter.l && (s.limiter.l === 'in' ? 'r' : 'l')} />
          <Fuse x1={ROW.bb[1]} x2={ROW.rm[0]} y={MAIN_Y} failed={fail.limR} onClick={info('limiter')}
            flow={s.limiter.r && (s.limiter.r === 'in' ? 'l' : 'r')} />
          <PBus x1={262} x2={519} y={567} label="SUBPANEL BUS NO. 1" color={C.sub} live={L.sub} onClick={info('sub1')} />
          <PBus x1={262} x2={519} y={603} label="SUBPANEL BUS NO. 2" color={C.sub} live={L.sub} onClick={info('sub2')} />
          <PBus x1={490} x2={600} y={639} label="NO. 3 AVIONICS BUS" color={C.avi} live={L.av3} onClick={info('av3')} />
          <PBus x1={130} x2={240} y={696} label="NO. 1 AVIONICS BUS" color={C.avi} live={L.av1} onClick={info('av1')} />
          <PBus x1={262} x2={519} y={696} label="AVIONICS ESSENTIAL BUS" color={C.aux} live={L.ess} onClick={info('ess')} />
          <PBus x1={541} x2={651} y={696} label="NO. 2 AVIONICS BUS" color={C.avi} live={L.av2} onClick={info('av2')} />
          <PBus x1={34} x2={240} y={FUEL_Y} label="NO. 1 FUEL BUS" color={C.fuel} live={L.fuel1} onClick={info('fuel1')} />
          <PBus x1={541} x2={747} y={FUEL_Y} label="NO. 2 FUEL BUS" color={C.fuel} live={L.fuel2} onClick={info('fuel2')} />
          <PBus x1={34} x2={747} y={HOT_Y} label="HOT BATTERY BUS" color={C.hot} live onClick={info('hot')} />

          {/* ═══ Legend ═══ */}
          <g style={{ pointerEvents: 'none' }}>
            <line x1={150} y1={HOT_Y + 24} x2={640} y2={HOT_Y + 24} stroke={C.stroke} strokeWidth={0.4} />
            <CB x={170} y={HOT_Y + 42} legend />
            <Tx x={182} y={HOT_Y + 40} size={6} anchor="start">CIRCUIT BREAKER</Tx>
            <Contact x={282} y={HOT_Y + 42} />
            <Tx x={300} y={HOT_Y + 40} size={6} anchor="start">RELAY OR SWITCH</Tx>
            <Diode x={392} y={HOT_Y + 40} />
            <Tx x={402} y={HOT_Y + 40} size={6} anchor="start">DIODE</Tx>
            <El d={`M 446 ${HOT_Y + 40} L 482 ${HOT_Y + 40}`} live />
            <Tx x={490} y={HOT_Y + 40} size={6} anchor="start">POWERED</Tx>
            <Wire d={`M 546 ${HOT_Y + 40} L 574 ${HOT_Y + 40}`} />
            <Tx x={582} y={HOT_Y + 40} size={6} anchor="start">NOT POWERED</Tx>
          </g>

          </g>

          {/* Hop layer: painted last so a hop sits on top of the wire it crosses */}
          <g ref={setHopLayer} />
        </svg>
      </HopLayerContext.Provider>
    </DiagramShell>
  );
}
