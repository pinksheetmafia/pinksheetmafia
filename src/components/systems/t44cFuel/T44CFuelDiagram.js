import { useState, useEffect, useRef, useCallback } from 'react';
import { THEME, DIAGRAM_FONT } from '../diagramTheme';
import {
  T44C_FUEL_VERBATIM, T44C_FUEL_NUMBERS, T44C_FUEL_ANNUNCIATORS, T44C_FUEL_EPS, T44C_FUEL_INFO,
} from './T44CFuelModalData';
import DiagramShell from '../DiagramShell';
import { InfoModal } from '../InfoModal';
import { Hot } from '../Hot';
import { T, Lbl, Ldr, El } from '../Notation';
import * as M from './t44cFuelModel';

// The T-44C's fuel system, after NATOPS Figure 2.9-1 (Fuel System). The figure draws the left
// side and notes what differs on the right; this draws one side at a time, the left as the
// figure has it and the right with those differences. Over it the fuel management panel
// (Figure 2.9-2, drawn as the cockpit poster draws it), which works both sides; under it that side's fuel bus and the hot battery
// bus with what each feeds, after Figure 2.10-1 (DC Electrical System) Sheet 1.

// ── Keyframes (dash cycles: 8+4=12, 6+5=11, 5+5=10; offsets are one full cycle ×2) ──
const KEYFRAMES = `
  @keyframes t44FuelA { to { stroke-dashoffset: -24; } }
  @keyframes t44FuelB { to { stroke-dashoffset: -22; } }
  @keyframes t44FuelC { to { stroke-dashoffset: -20; } }
  .t44fuel-paused * { animation-play-state: paused !important; }
`;

// ── Colors: the shared THEME plus the figure's line functions ──
const LOCAL = {
  boostLine:     '#c0392b', // UNDER BOOST PRESS
  supplyLine:    '#d98a2b', // FUEL SUPPLY
  transferLine:  '#2e8b57', // FUEL TRANSFER
  crossfeedLine: '#3f7fbf', // CROSSFEED
  returnLine:    '#8e6bbf', // FUEL RETURN
  ventLine:      '#8b9cad', // VENT
  tankFill: 'var(--sys-fuel-tank)', tankStroke: 'var(--sys-fuel-tank-stroke)',
  frame: 'var(--sys-fuel-frame)', pumpOn: 'var(--sys-fuel-pump-on)',
  annWarning: '#f2453d', annCaution: '#e0b830',
  fuel: 'rgba(217, 164, 65, 0.62)',           // fuel standing in a tank
};
const C = { ...THEME, ...LOCAL };
const FONT = DIAGRAM_FONT;

// ── Fuel line: a colored pipe with white dashes riding on it while it flows ──
// `on` is whether its fluid is in it: an empty or idle run is a plain pipe.
const F_CFG = {
  boost:     { color: C.boostLine,     width: 4,   dash: '8 4', dur: 1.30, kf: 't44FuelA' },
  supply:    { color: C.supplyLine,    width: 3.4, dash: '6 5', dur: 1.60, kf: 't44FuelB' },
  transfer:  { color: C.transferLine,  width: 3.4, dash: '6 5', dur: 1.19, kf: 't44FuelB' },
  crossfeed: { color: C.crossfeedLine, width: 4.4, dash: '8 4', dur: 1.30, kf: 't44FuelA' },
  ret:       { color: C.returnLine,    width: 2.4, dash: '5 5', dur: 1.40, kf: 't44FuelC' },
  vent:      { color: C.ventLine,      width: 2,   dash: '5 5', dur: 1.60, kf: 't44FuelC' },
};

function F({ d, v, on = true, anim = false }) {
  const cfg = F_CFG[v];
  return (
    <g>
      <path d={d} fill="none" stroke={on ? cfg.color : C.stroke} strokeWidth={cfg.width} strokeLinejoin="round" />
      {on && anim && (
        <path d={d} fill="none" stroke={C.wireDash} strokeWidth={1.4}
          style={{ strokeDasharray: cfg.dash, animation: `${cfg.kf} ${cfg.dur}s linear infinite` }} />
      )}
    </g>
  );
}

// A part the figure draws and no publication describes: its name on hover, no modal.
const Named = ({ name, children }) => <g><title>{name}</title>{children}</g>;

// ── Symbols ──
// Check valve: a box with an arrow in the flow direction (default +x; use rot).
const CheckValve = ({ x, y, rot = 0 }) => (
  <g transform={rot ? `rotate(${rot} ${x} ${y})` : undefined} stroke={C.text} fill="none">
    <rect x={x - 6} y={y - 4.5} width={12} height={9} fill={C.box} strokeWidth={0.9} />
    <line x1={x - 3.5} y1={y} x2={x + 3} y2={y} strokeWidth={0.9} />
    <path d={`M ${x + 0.5},${y - 2} L ${x + 3.5},${y} L ${x + 0.5},${y + 2}`} strokeWidth={0.9} strokeLinejoin="round" strokeLinecap="round" />
  </g>
);

// A submerged electric pump: lit while it runs, crossed while it cannot.
const Pump = ({ x, y, on = false, dead = false }) => (
  <g stroke={on ? C.accentInk : C.text} strokeWidth={1.1}>
    <circle cx={x} cy={y} r={9} fill={on ? C.pumpOn : C.box} />
    {[30, 150, 270].map(a => (
      <path key={a} d={`M ${x},${y} L ${x + 6.5 * Math.cos((a * Math.PI) / 180)},${y + 6.5 * Math.sin((a * Math.PI) / 180)}`} />
    ))}
    <circle cx={x} cy={y} r={2} fill={on ? C.accentInk : C.text} stroke="none" />
    {dead && (
      <path d={`M ${x - 10},${y - 10} L ${x + 10},${y + 10} M ${x + 10},${y - 10} L ${x - 10},${y + 10}`}
        stroke={C.warningText} strokeWidth={2.4} strokeLinecap="round" />
    )}
  </g>
);

const EngPump = ({ x, y, r = 8 }) => (
  <g stroke={C.text} strokeWidth={1.1} fill="none">
    <circle cx={x} cy={y} r={r} fill={C.box} />
    <path d={`M ${x - r * 0.6},${y - r * 0.6} L ${x + r * 0.6},${y + r * 0.6} M ${x + r * 0.6},${y - r * 0.6} L ${x - r * 0.6},${y + r * 0.6}`} />
  </g>
);

const Filter = ({ x, y }) => (
  <g stroke={C.text} strokeWidth={1.1}>
    <circle cx={x} cy={y} r={9} fill={C.box} />
    <path d={`M ${x - 6},${y + 3} l 3,-6 l 3,6 l 3,-6 l 3,6`} fill="none" strokeWidth={1} />
  </g>
);

const Box = ({ x, y, w = 26, h = 14, text }) => (
  <g>
    <rect x={x - w / 2} y={y - h / 2} width={w} height={h} fill={C.box} stroke={C.text} strokeWidth={1} />
    {text && <text x={x} y={y + 0.5} style={T.sym}>{text}</text>}
  </g>
);

// A lettered circle, as the figure's F (fuel filler cap) and T (fuel quantity transmitter).
const CL = ({ x, y, l }) => (
  <g>
    <circle cx={x} cy={y} r={6} fill={C.box} stroke={C.text} strokeWidth={1} />
    <text x={x} y={y + 0.5} style={T.sym}>{l}</text>
  </g>
);

// A shutoff valve in a line running along x: a bowtie, filled and barred when closed.
const Valve = ({ x, y, open }) => (
  <g stroke={open ? C.accentInk : C.text} strokeWidth={1.1}>
    <path d={`M ${x - 8},${y - 6} L ${x + 8},${y + 6} L ${x + 8},${y - 6} L ${x - 8},${y + 6} Z`}
      fill={open ? C.pumpOn : C.boxAlt} />
    {!open && <path d={`M ${x},${y - 8} V ${y + 8}`} strokeWidth={1.8} />}
  </g>
);

// The firewall shutoff valve: a circle with its lever along the line (open).
const Sov = ({ x, y }) => (
  <g stroke={C.text} strokeWidth={1.1}>
    <circle cx={x} cy={y} r={7} fill={C.box} />
    <path d={`M ${x},${y - 5} V ${y + 5}`} />
  </g>
);

// ── Annunciator light: after the cockpit poster's: a cell about 3.2 to 1, two lines of
// condensed capitals set close, the words in the light's own color on a
// black face, dim when out and bright when lit ──
const ANN_LIT = { warn: C.annWarning, caution: C.annCaution };
const ANN_OUT = 0.5;                     // a light that is out still shows its color, dimmed
const ANN_W = 84;
const ANN_H = 26;
const ANN_FONT = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';

const Ann = ({ x, y, lines, kind, on = false }) => (
  <g>
    <rect x={x} y={y} width={ANN_W} height={ANN_H} rx={2.5} fill="#0b0b0d" stroke="#2a2a2e" strokeWidth={1} />
    {lines.map((line, i) => (
      <text key={line} x={x + ANN_W / 2} y={y + ANN_H / 2 + (i - (lines.length - 1) / 2) * 10.6} style={{
        fontFamily: ANN_FONT, fontSize: 11.4, fontWeight: 700, fontStretch: 'condensed', letterSpacing: '-0.01em',
        fill: ANN_LIT[kind], opacity: on ? 1 : ANN_OUT, textAnchor: 'middle', dominantBaseline: 'central',
      }}>{line}</text>
    ))}
  </g>
);

// ── Fuel management panel ──
// Laid out and styled after the cockpit poster's fuel control panel (the upper, black face):
// positions below are the poster's own pixels, scaled by PX and PY.
const PANEL = { x: 170, y: 10, w: 560 };
const PK = PANEL.w / 1325;
const PX = (x) => PANEL.x + (x - 140) * PK;
const PY = (y) => PANEL.y + (y - 170) * PK;
PANEL.h = 460 * PK;
const PANEL_FONT = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';
const PANEL_INK = '#ecebf2';
const PANEL_TEXT = { fontFamily: PANEL_FONT, fontSize: 8.6, fill: PANEL_INK, textAnchor: 'middle', dominantBaseline: 'central' };

// A toggle switch at poster pixel (px, py): its placard and first position over it, the
// middle position beside it, the last under it. The lever lies toward the position it is
// in; a position's name sets it, the switch itself steps to the next.
function Toggle({ px, py, title, opts, value, onSet, onInfo, side = 1, red = false }) {
  const x = PX(px), y = PY(py);
  const i = opts.findIndex(o => o.v === value);
  const three = opts.length === 3;
  const at = three ? [[0, -21], [side * 28, 0], [0, 20]] : [[0, -20], [0, 20.5]];
  const dy = (three ? [-8, 0, 8] : [-8, 8])[i];
  return (
    <g>
      {onInfo ? (
        <Hot x={x - 34} y={y - 37} w={68} h={11} r={2} onClick={onInfo}>
          <text x={x} y={y - 30.5} style={PANEL_TEXT}>{title}</text>
        </Hot>
      ) : <text x={x} y={y - 30.5} style={PANEL_TEXT}>{title}</text>}
      {opts.map((o, j) => (
        <g key={o.label} style={{ cursor: 'pointer' }} onClick={() => onSet(o.v)}>
          <rect x={x + at[j][0] - 17} y={y + at[j][1] - 5.5} width={34} height={11} fill="transparent" />
          <text x={x + at[j][0]} y={y + at[j][1]} style={PANEL_TEXT}>{o.label}</text>
        </g>
      ))}
      <g style={{ cursor: 'pointer' }} onClick={() => onSet(opts[(i + 1) % opts.length].v)}>
        <circle cx={x} cy={y} r={12} fill="#17181d" stroke={red ? '#b3202a' : '#5b5d66'} strokeWidth={red ? 3 : 1.6} />
        <path d={`M ${x},${y} L ${x},${y + dy}`} stroke="#b9bcc3" strokeWidth={8} strokeLinecap="round" />
        <circle cx={x} cy={y + dy} r={dy === 0 ? 6 : 5} fill="#f1f2f4" stroke="#8d9098" strokeWidth={0.6} />
      </g>
    </g>
  );
}

// Fuel quantity indicator: 0 to 14, pounds × 100. The poster's face: a dome cut flat under
// the scale, 0 at the lower left and 14 at the lower right.
const GR = 158 * PK;
const G_FLAT = 115 * PK;                       // the flat edge, below the hub
const GAUGES = { L: { cx: PX(490), cy: PY(443) }, R: { cx: PX(1108), cy: PY(443) } };
const gAngle = (lb) => 150 + (Math.max(0, Math.min(1400, lb)) / 1400) * 240;
const gPt = (g, lb, r) => {
  const a = (gAngle(lb) * Math.PI) / 180;
  return [g.cx + r * Math.cos(a), g.cy + r * Math.sin(a)];
};
const gArc = (g, from, to, r) => {
  const [x1, y1] = gPt(g, from, r);
  const [x2, y2] = gPt(g, to, r);
  return `M ${x1.toFixed(1)},${y1.toFixed(1)} A ${r} ${r} 0 ${gAngle(to) - gAngle(from) > 180 ? 1 : 0} 1 ${x2.toFixed(1)},${y2.toFixed(1)}`;
};
// The yellow arc, to 265 pounds (NATOPS §4.2.4).
const YELLOW_ARC_LB = 265;
const FACE_TEXT = { fontFamily: PANEL_FONT, fill: PANEL_INK, textAnchor: 'middle', dominantBaseline: 'central' };

const gaugeFace = (g) => {
  const half = Math.sqrt(GR * GR - G_FLAT * G_FLAT);
  return (
    <g>
      <path d={`M ${g.cx - half},${g.cy + G_FLAT} A ${GR} ${GR} 0 1 1 ${g.cx + half},${g.cy + G_FLAT} Z`}
        fill="#07080c" stroke="#6f6aa8" strokeWidth={1.2} />
      <path d={gArc(g, 0, YELLOW_ARC_LB, GR - 15)} fill="none" stroke="#f2c81e" strokeWidth={8} />
      {Array.from({ length: 29 }, (_, i) => {
        const lb = i * 50;
        const long = i % 4 === 0;
        const [x1, y1] = gPt(g, lb, GR - 5);
        const [x2, y2] = gPt(g, lb, GR - (long ? 17 : 13));
        return <path key={i} d={`M ${x1.toFixed(1)},${y1.toFixed(1)} L ${x2.toFixed(1)},${y2.toFixed(1)}`} stroke={PANEL_INK} strokeWidth={long ? 1.5 : 1} />;
      })}
      {[0, 2, 4, 6, 8, 10, 12, 14].map((n) => {
        const [x, y] = gPt(g, n * 100, GR - 27);
        return <text key={n} x={x} y={y} style={{ ...FACE_TEXT, fontSize: 11 }}>{n}</text>;
      })}
      <text x={g.cx - 31} y={g.cy + 7} style={{ ...FACE_TEXT, fontSize: 3.2, fill: '#f2c81e' }}>MAIN TANK</text>
      <text x={g.cx - 31} y={g.cy + 10.6} style={{ ...FACE_TEXT, fontSize: 3.2, fill: '#f2c81e' }}>ONLY</text>
      <text x={g.cx} y={g.cy - 21} style={{ ...FACE_TEXT, fontSize: 11 }}>FUEL</text>
      <text x={g.cx} y={g.cy + 28} style={{ ...FACE_TEXT, fontSize: 11 }}>QTY</text>
      <text x={g.cx} y={g.cy + 42} style={{ ...FACE_TEXT, fontSize: 7 }}>LBS X 100</text>
    </g>
  );
};
const GAUGE_FACES = { L: gaugeFace(GAUGES.L), R: gaugeFace(GAUGES.R) };

const XFER_OPTS = [{ v: 'override', label: 'OVERRIDE' }, { v: 'auto', label: 'AUTO' }, { v: 'off', label: 'OFF' }];
const BOOST_OPTS = [{ v: true, label: 'ON' }, { v: false, label: 'OFF' }];
const XFEED_OPTS = [{ v: 'open', label: 'OPEN' }, { v: 'auto', label: 'AUTO' }, { v: 'closed', label: 'CLOSED' }];
const QTY_OPTS = [{ v: 'total', label: 'TOTAL' }, { v: 'nacelle', label: 'NACELLE' }];

// The panel is drawn at the size above and set, shrunk, in the schematic's top left corner.
const PANEL_AT = { x: 16, y: 144, k: 370 / PANEL.w };
const PANEL_SET = `translate(${PANEL_AT.x - PANEL.x * PANEL_AT.k} ${PANEL_AT.y - PANEL.y * PANEL_AT.k}) scale(${PANEL_AT.k})`;

// The fuel flow bar's ends, pounds an hour each engine. The top is kept below the transfer
// pump's 500 PPH (M.TRANSFER_PPH), so the pump always gains on the engine.
const PPH_MIN = 100;
const PPH_MAX = 450;

// How fast a quantity needle moves, in pounds a second: about 5 seconds from a full TOTAL to
// its NACELLE reading. A needle never jumps.
const NEEDLE_LB_S = 180;

// ── Geometry ──
// The engine's fuel run, up the column at EX from the nacelle tank.
const EX = 560;
const NAC = { x: 522, y: 352, w: 86, h: 130 };                     // 61 gal
const CTR = { x: 670, y: 565, w: 120, h: 95 };                     // 44 gal
const nacY = (gal) => NAC.y + NAC.h - (gal / M.NACELLE_GAL) * NAC.h;
const OUTBOARD_GAL = M.WING_GAL - M.WING_TANKS_GAL[3];             // the three outboard tanks
const CENTER_GAL = M.WING_TANKS_GAL[3];
// Gravity flow view: the height of the 28-gallon level in its inboard tank.
const GRAV_OUT_Y = 656 + 36 * (1 - M.TRAPPED_GAL / CENTER_GAL);

// The three outboard tanks, each with the box its fuel level is measured in.
const WING_TANKS = [
  { id: 't44cw40', d: 'M 60,440 L 440,412 L 440,478 L 60,478', x: 60, y: 412, w: 380, h: 66, label: '40 GAL', lx: 250, ly: 452 },
  { id: 't44cw25', d: 'M 100,486 H 300 V 548 L 100,528',        x: 100, y: 486, w: 200, h: 62, label: '25 GAL', lx: 200, ly: 508 },
  { id: 't44cw23', d: 'M 310,486 H 440 V 575 L 310,552',        x: 310, y: 486, w: 130, h: 89, label: '23 GAL', lx: 375, ly: 522 },
];

const LEGEND = (
  <g>
    {[
      ['boost', 'UNDER BOOST PRESS', 0, 0], ['supply', 'FUEL SUPPLY', 1, 0], ['transfer', 'FUEL TRANSFER', 2, 0],
      ['crossfeed', 'CROSSFEED', 0, 1], ['ret', 'FUEL RETURN', 1, 1], ['vent', 'VENT', 2, 1],
    ].map(([v, label, col, row]) => (
      <g key={v}>
        <path d={`M ${16 + col * 124},${98 + row * 13} h 18`} stroke={F_CFG[v].color} strokeWidth={F_CFG[v].width} />
        <text x={39 + col * 124} y={98 + row * 13} style={{ ...T.mini, textAnchor: 'start' }}>{label}</text>
      </g>
    ))}
  </g>
);

// What each fuel bus feeds, as Figure 2.10-1 Sheet 1 draws them, each with its breaker on
// the fuel bus. `hot` items are also fed from the hot battery bus. The crossfeed valve is
// on the No. 1 fuel bus.
const LOADS = {
  L: [
    { id: 'crossfeedvalve', lines: ['X-FEED', 'VALVE'],      bus: true,  hot: true,  amps: '5A' },
    { id: 'pressureswitch', lines: ['FUEL PRESS', 'LIGHT'],  bus: true,  hot: false, amps: '5A' },
    { id: 'firewallvalve',  lines: ['L FIREWALL', 'VALVE'],  bus: true,  hot: true,  amps: '5A' },
    { id: 'transferpump',   lines: ['L TRANSFER', 'PUMP'],   bus: true,  hot: false, amps: '5A' },
    { id: 'boostpump',      lines: ['L BOOST', 'PUMP'],      bus: true,  hot: true,  amps: '10A' },
    { id: 'gauge',          lines: ['L FUEL', 'QTY'],        bus: true,  hot: false, amps: '5A' },
    { id: 'anncrossfeed',   lines: ['CROSSFEED', 'LIGHT'],   bus: false, hot: true },
  ],
  R: [
    { id: 'gauge',          lines: ['R FUEL', 'QTY'],        bus: true,  hot: false, amps: '5A' },
    { id: 'boostpump',      lines: ['R BOOST', 'PUMP'],      bus: true,  hot: true,  amps: '10A' },
    { id: 'transferpump',   lines: ['R TRANSFER', 'PUMP'],   bus: true,  hot: false, amps: '5A' },
    { id: 'firewallvalve',  lines: ['R FIREWALL', 'VALVE'],  bus: true,  hot: true,  amps: '5A' },
    { id: 'pressureswitch', lines: ['FUEL PRESS', 'LIGHT'],  bus: true,  hot: false, amps: '5A' },
  ],
};
const LOAD_X = (i) => 438 + i * 69;
const BUS_Y = 730;
const HOT_Y = 796;

const NAMES = {
  L: { lh: 'LH', word: 'LEFT', far: 'RIGHT', bus: 'NO. 1 FUEL BUS', main: 'FROM LEFT MAIN BUS', busInfo: 'fuelbus', sim: 'No. 1 Fuel Bus Loss' },
  R: { lh: 'RH', word: 'RIGHT', far: 'LEFT', bus: 'NO. 2 FUEL BUS', main: 'FROM RIGHT MAIN BUS', busInfo: 'fuelbus2', sim: 'No. 2 Fuel Bus Loss' },
};

function T44CFuelDiagram() {
  const [s, setS] = useState(M.initial);
  const [v, setV] = useState('L');            // the side drawn
  const [qtySel, setQtySel] = useState('total');
  const [infoKey, setInfoKey] = useState(null);
  const closeInfo = useCallback(() => setInfoKey(null), []);
  const change = (c, k = v) => setS(p => M.set(p, c, k));
  const [needle, setNeedle] = useState(() => ({ L: M.gauge(s, 'total', 'L'), R: M.gauge(s, 'total', 'R') }));
  // Each engine's fuel flow, set by the bar under the panel, and the page's pause.
  const [pph, setPph] = useState(M.ENGINE_PPH);
  const [paused, setPaused] = useState(false);
  const now_ = useRef(null);
  now_.current = { s, qtySel, pph, paused };

  // The model is stepped on every frame and committed at 20 Hz: a commit redraws the whole
  // schematic.
  const acc = useRef(0);
  useEffect(() => {
    const STEP = 1 / 20;
    let raf, last = performance.now();
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      acc.current += Math.min(0.1, (now - last) / 1000); last = now;
      if (acc.current < STEP) return;
      const dt = acc.current; acc.current = 0;
      if (now_.current.paused) return;                    // frozen: no time passes
      setS(p => M.step(p, dt, now_.current.pph));
      // Each needle goes toward what its indicator reads, at its own pace.
      setNeedle((n) => {
        const next = {};
        for (const k of M.SIDES) {
          const to = M.gauge(now_.current.s, now_.current.qtySel, k);
          const d = to - n[k];
          next[k] = Math.abs(d) <= NEEDLE_LB_S * dt ? to : n[k] + Math.sign(d) * NEEDLE_LB_S * dt;
        }
        return next.L === n.L && next.R === n.R ? n : next;
      });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const o = M.other(v);
  const N = NAMES[v];
  const me = s[v];
  const bus = M.fuelBus(s, v);
  const boostOn = M.boostRunning(s, v);
  const pumping = M.transferring(s, v);
  const gravity = M.gravityFeeding(s, v);
  const xfeed = M.crossfeedOpen(s);
  const feed = M.feed(s, v);
  const receiving = feed === 'crossfeed';              // this engine is fed from the other side
  const supplying = M.feed(s, o) === 'crossfeed';      // this side's pump feeds the other engine
  const out = M.flameout(s, v);
  const run = !out;                                    // the engine is drawing fuel
  const pressed = M.linePsi(s, v) > M.LOW_PSI;
  const delay = M.delayLeft(s, v);
  const overfill = pumping && me.nacelle >= M.NACELLE_GAL - 0.01;
  const centerGal = Math.min(CENTER_GAL, me.wing);
  const outboard = Math.max(0, me.wing - CENTER_GAL) / OUTBOARD_GAL;
  const centerMoving = (pumping || gravity) && me.wing > CENTER_GAL;

  // A sim button is lit only by its own press: wing tanks that run dry by themselves leave it
  // out. Pressed while lit, or with a refuel, it goes out and that side is filled.
  const [emptied, setEmptied] = useState({ L: false, R: false });
  const refuel = () => { setEmptied({ L: false, R: false }); setS(p => M.refuel(M.refuel(p, 'L'), 'R')); };
  const emptyWing = () => {
    if (emptied[v]) setS(p => M.refuel(p, v));
    else change({ wing: M.UNUSABLE_GAL, nacelle: Math.min(me.nacelle, M.FLOAT_ON_GAL + 2) });
    setEmptied(e => ({ ...e, [v]: !e[v] }));
  };

  // Where the crossfeed line is broken for the valve: in the left system only.
  const NEAR = v === 'L' ? 522 : 600;
  const FAR = v === 'L' ? 538 : 600;

  const info = infoKey && T44C_FUEL_INFO[infoKey];
  const sel = (k) => () => setInfoKey(k);

  const sideBtn = (k) => (
    <button key={k} onClick={() => setV(k)} aria-pressed={v === k} style={{
      fontFamily: FONT, fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', padding: '6px 18px', cursor: 'pointer',
      color: v === k ? '#ffffff' : C.text, background: v === k ? C.accent : C.boxAlt,
      border: `1px solid ${v === k ? C.accentDeep : C.stroke}`,
      borderRadius: k === 'L' ? '4px 0 0 4px' : '0 4px 4px 0', marginLeft: k === 'R' ? -1 : 0,
    }}>{NAMES[k].word}</button>
  );

  return (
    <DiagramShell
      keyframes={KEYFRAMES}
      attribution={null}
      tabLabels={{ eicas: 'Annunciators' }}
      briefing={{
        verbatim: T44C_FUEL_VERBATIM, numbers: T44C_FUEL_NUMBERS, eicas: T44C_FUEL_ANNUNCIATORS, eps: T44C_FUEL_EPS,
        sortMemoryFirst: true, conditionalSteps: true, valueMinWidth: 110,
      }}
      sims={[
        { active: me.boostFail, onClick: () => change({ boostFail: !me.boostFail }), label: `${N.lh} Boost Pump Fail`,    kind: 'warn',    col: 1, row: 1 },
        { active: me.xferFail,  onClick: () => change({ xferFail: !me.xferFail }),   label: `${N.lh} Transfer Pump Fail`, kind: 'warn',    col: 2, row: 1 },
        { active: emptied[v],   onClick: emptyWing,                                  label: `${N.lh} Wing Fuel Empty`,    kind: 'caution', col: 1, row: 2 },
        { active: !bus,         onClick: () => change({ bus: !bus }),                label: N.sim,                        kind: 'caution', col: 2, row: 2 },
      ]}
    >
      {({ openBriefing }) => (<>
        {info && <InfoModal {...info} onClose={closeInfo} theme={C} />}

        <div style={{ display: 'flex', justifyContent: 'center' }}>
          {M.SIDES.map(sideBtn)}
        </div>
        {/* The right side is the left's drawing with the figure's differences: said under the switch. */}
        <div style={{ height: 14, margin: '2px 0 0', textAlign: 'center', fontFamily: FONT, fontSize: 9, letterSpacing: '0.06em', color: C.muted }}>
          {v === 'R' ? '(FLIPPED)' : ''}
        </div>

        <svg viewBox="0 52 900 763" width="100%" style={{ display: 'block' }} className={paused ? 't44fuel-paused' : undefined}>
          <defs>
            {WING_TANKS.map(t => <clipPath key={t.id} id={t.id}><path d={`${t.d} Z`} /></clipPath>)}
          </defs>

          {/* ═══ FUEL MANAGEMENT PANEL ═══ */}
          <g transform={PANEL_SET}>
          <rect x={PANEL.x} y={PANEL.y} width={PANEL.w} height={PANEL.h} rx={9} fill="#0e1016" stroke="#2c2e38" strokeWidth={2} />
          {[[393, 207], [1199, 207], [801, 607]].map(([x, y]) => (
            <circle key={x} cx={PX(x)} cy={PY(y)} r={2.6} fill="#2a2c33" stroke="#55575f" strokeWidth={0.6} />
          ))}
          {M.SIDES.map((k) => {
            const g = GAUGES[k];
            // The needle: a bar from the hub to just short of the numerals, then a pointed tip.
            const a = (gAngle(needle[k]) * Math.PI) / 180;
            const ux = Math.cos(a), uy = Math.sin(a);
            const at = (r, w) => [g.cx + ux * r - uy * w, g.cy + uy * r + ux * w];
            const pts = [at(4, 3.2), at(GR - 44, 3.2), at(GR - 31, 0), at(GR - 44, -3.2), at(4, -3.2)].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
            return (
              <g key={k}>
                <text x={g.cx} y={PY(262)} style={{ ...PANEL_TEXT, fontSize: 11.5, fill: '#cfc8f5' }}>{k === 'L' ? 'L.H.' : 'R.H.'}</text>
                <Hot cx={g.cx} cy={g.cy} rc={GR} out={2} onClick={sel('gauge')}>
                  {GAUGE_FACES[k]}
                  <polygon points={pts} fill="#ffffff" />
                  <circle cx={g.cx} cy={g.cy} r={8.5} fill="#050506" stroke="#2c2e38" strokeWidth={1} />
                </Hot>
              </g>
            );
          })}

          <Toggle px={250} py={262} title="TRANSFER PUMP" opts={XFER_OPTS} value={s.L.xfer} side={-1}
            onSet={(x) => change({ xfer: x }, 'L')} />
          <Toggle px={250} py={408} title="BOOST PUMP" opts={BOOST_OPTS} value={s.L.boost}
            onSet={(x) => change({ boost: x }, 'L')} />
          <Toggle px={1355} py={262} title="TRANSFER PUMP" opts={XFER_OPTS} value={s.R.xfer}
            onSet={(x) => change({ xfer: x }, 'R')} />
          <Toggle px={1355} py={408} title="BOOST PUMP" opts={BOOST_OPTS} value={s.R.boost}
            onSet={(x) => change({ boost: x }, 'R')} />
          <Toggle px={1355} py={552} title="CROSSFEED" opts={XFEED_OPTS} value={s.crossfeed}
            onSet={(x) => change({ crossfeed: x })} />
          <Toggle px={801} py={445} title="FUEL QUANTITY" opts={QTY_OPTS} value={qtySel} red
            onSet={setQtySel} onInfo={sel('qtysw')} />

          {/* TRANSFER TEST: spring loaded to OFF, so it rests there. */}
          <Hot x={PX(801) - 36} y={PY(178)} w={72} h={62} r={2} onClick={sel('transfertest')}>
            <text x={PX(801)} y={PY(190)} style={PANEL_TEXT}>TRANSFER TEST</text>
            <text x={PX(801)} y={PY(212)} style={PANEL_TEXT}>OFF</text>
            <text x={PX(752)} y={PY(270)} style={PANEL_TEXT}>L</text>
            <text x={PX(848)} y={PY(270)} style={PANEL_TEXT}>R</text>
            <circle cx={PX(801)} cy={PY(270)} r={12} fill="#17181d" stroke="#b3202a" strokeWidth={3} />
            <circle cx={PX(801)} cy={PY(270)} r={6} fill="#f1f2f4" stroke="#8d9098" strokeWidth={0.6} />
          </Hot>
          <rect x={PX(696)} y={PY(528)} width={PX(910) - PX(696)} height={PY(588) - PY(528)} fill="none" stroke="#b9b2e6" strokeWidth={0.8} />
          <text x={PX(803)} y={PY(548)} style={PANEL_TEXT}>SEE MANUAL FOR</text>
          <text x={PX(803)} y={PY(570)} style={PANEL_TEXT}>FUEL CAPACITY</text>

          </g>

          {LEGEND}

          {/* Refuel: the page's own, to fill both sides again. */}
          <foreignObject x={16} y={280} width={64} height={20}>
            <button onClick={refuel} style={{
              width: '100%', fontFamily: FONT, fontSize: 7, fontWeight: 700, letterSpacing: '0.04em',
              padding: '3px 0', cursor: 'pointer', color: C.text, background: C.boxAlt,
              border: `1px solid ${C.accentInk}`, borderRadius: 3,
            }}>REFUEL</button>
          </foreignObject>

          {/* Pause / play, and each engine's fuel flow: the page's own, as the T-6B fuel
              diagram has them. The glyph is drawn: the characters render as hairlines. */}
          <foreignObject x={86} y={280} width={22} height={20}>
            <button onClick={() => setPaused(x => !x)} aria-label={paused ? 'Play' : 'Pause'}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3.5,
                width: '100%', height: '100%', boxSizing: 'border-box', padding: 0,
                cursor: 'pointer', background: paused ? C.accent : C.boxAlt,
                border: `1px solid ${C.accentInk}`, borderRadius: 3,
              }}>
              {paused
                ? <span style={{
                    width: 0, height: 0, marginLeft: 2,
                    borderLeft: '10px solid #ffffff',
                    borderTop: '6px solid transparent', borderBottom: '6px solid transparent',
                  }} />
                : [0, 1].map(i => (
                    <span key={i} style={{ width: 2.5, height: 12, background: C.text, borderRadius: 1 }} />
                  ))}
            </button>
          </foreignObject>
          <foreignObject x={114} y={280} width={206} height={20}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, height: '100%', fontFamily: FONT }}>
              <input type="range" min={PPH_MIN} max={PPH_MAX} step={10} value={pph} aria-label="Fuel flow, each engine"
                onChange={e => setPph(Number(e.target.value))}
                style={{ width: 104, accentColor: C.accent, margin: 0 }} />
              <div style={{ fontSize: 7.5, fontWeight: 700, color: C.text, whiteSpace: 'nowrap' }}>{`${pph} PPH (${M.TIME_SCALE}x)`}</div>
            </div>
          </foreignObject>

          {/* ═══ TANKS (drawn first, so what is inside each keeps its own click) ═══ */}
          {WING_TANKS.map((t) => (
            <Hot key={t.id} d={t.d} onClick={sel('wingtanks')}>
              <path d={`${t.d} Z`} fill={C.box} />
              <rect clipPath={`url(#${t.id})`} x={t.x} y={t.y + t.h * (1 - outboard)} width={t.w} height={t.h * outboard} fill={C.fuel} />
              <path d={`${t.d} Z`} fill="none" stroke={C.tankStroke} strokeWidth={1.4} />
            </Hot>
          ))}
          {WING_TANKS.map((t) => <text key={t.id} x={t.lx} y={t.ly} style={T.h}>{t.label}</text>)}
          {/* The tanks are interconnected twice over, as the figure draws them: a vent line
              between each pair at the outboard or upper end, and a fuel line further along.
              The 40-gallon tank has a second fuel line to the 23-gallon tank at its inboard
              end, by the drain. */}
          <path d="M 118,478 V 486 M 324,478 V 486 M 300,500 H 310" fill="none" stroke={C.ventLine} strokeWidth={5} />
          <path d="M 250,478 V 486 M 385,478 V 486 M 430,478 V 486 M 300,536 H 310" fill="none"
            stroke={outboard > 0 ? C.supplyLine : C.tankStroke} strokeWidth={5} />

          <Hot x={CTR.x} y={CTR.y} w={CTR.w} h={CTR.h} r={2} onClick={sel('centertank')}>
            <rect x={CTR.x} y={CTR.y} width={CTR.w} height={CTR.h} fill={C.box} />
            <rect x={CTR.x} y={CTR.y + CTR.h * (1 - centerGal / CENTER_GAL)} width={CTR.w} height={CTR.h * (centerGal / CENTER_GAL)} fill={C.fuel} />
            <rect x={CTR.x} y={CTR.y} width={CTR.w} height={CTR.h} fill="none" stroke={C.tankStroke} strokeWidth={1.4} />
            {/* The 28 gallons that will not gravity feed. */}
            <path d={`M ${CTR.x},${CTR.y + CTR.h * (1 - M.TRAPPED_GAL / CENTER_GAL)} h ${CTR.w}`} stroke={C.text} strokeWidth={0.8} strokeDasharray="3 3" />
          </Hot>
          <text x={CTR.x + 34} y={CTR.y + 12} style={T.h}>44 GAL</text>
          <text x={CTR.x + 5} y={CTR.y + CTR.h * (1 - M.TRAPPED_GAL / CENTER_GAL) + 9} style={{ ...T.mini, textAnchor: 'start', fill: C.text }}>28 GAL</text>

          <Hot x={NAC.x} y={NAC.y} w={NAC.w} h={NAC.h} r={2} onClick={sel('nacelle')}>
            <rect x={NAC.x} y={NAC.y} width={NAC.w} height={NAC.h} fill={C.box} />
            <rect x={NAC.x} y={nacY(me.nacelle)} width={NAC.w} height={NAC.y + NAC.h - nacY(me.nacelle)} fill={C.fuel} />
            <rect x={NAC.x} y={NAC.y} width={NAC.w} height={NAC.h} fill="none" stroke={C.tankStroke} strokeWidth={1.4} />
          </Hot>
          <text x={537} y={412} style={T.h}>61</text>
          <text x={537} y={423} style={T.h}>GAL</text>
          {/* Float switch levels, and where the gravity feed port opens. */}
          <Hot x={NAC.x + NAC.w - 26} y={NAC.y} w={26} h={90} r={2} onClick={sel('floats')}>
            {[[M.FLOAT_UPPER_GAL, '59'], [M.FLOAT_OFF_GAL, '51'], [M.FLOAT_ON_GAL, '42']].map(([gal, l]) => (
              <g key={l}>
                <path d={`M ${NAC.x + NAC.w - 7},${nacY(gal)} h 7`} stroke={C.text} strokeWidth={1.2} />
                <text x={NAC.x + NAC.w - 9} y={nacY(gal) + 0.5} style={{ ...T.mini, textAnchor: 'end', fill: C.text }}>{l}</text>
              </g>
            ))}
          </Hot>
          <Hot x={NAC.x + NAC.w - 26} y={nacY(M.GRAVITY_GAL) - 7} w={26} h={14} r={2} onClick={sel('gravityport')}>
            <path d={`M ${NAC.x + NAC.w - 7},${nacY(M.GRAVITY_GAL)} h 7`} stroke={C.text} strokeWidth={1.2} />
            <text x={NAC.x + NAC.w - 9} y={nacY(M.GRAVITY_GAL) + 0.5} style={{ ...T.mini, textAnchor: 'end', fill: C.text }}>3/8</text>
          </Hot>

          {/* ═══ VENTS ═══ */}
          {/* The wing's vent line, as the figure runs it: from the 25-gallon tank up the
              outboard end, along over the 40-gallon tank and down the inboard end to the
              flame arrestor and the vents under the wing. */}
          <F v="vent" d="M 100,500 H 50 V 431 L 452,401 V 598 M 452,612 V 626" />
          {/* The siphon break line, into the vent line at the outboard end, and the line
              from there to the filler. */}
          <F v="vent" d="M 18,462 H 50 M 50,468 H 79" />
          {/* The vent line between the 23-gallon tank and the center section tank: the upper of
              the figure's two lines there, hatched as VENT. The lower is the fuel supply. */}
          <F v="vent" d="M 440,566 H 640 V 580 H 670" />
          {/* Overflow from the nacelle tank back to the wing tanks. */}
          <F v="vent" on anim={overfill} d="M 522,360 H 461 V 566" />
          <Hot x={461} y={354} w={56} h={12} r={2} onClick={sel('vents')} />
          <Named name="Flame Arrestor">
            <rect x={444} y={598} width={16} height={14} fill={C.box} stroke={C.text} strokeWidth={1} />
            <path d="M 446,602 h 12 M 446,605 h 12 M 446,608 h 12" stroke={C.text} strokeWidth={0.7} />
          </Named>
          <Hot x={436} y={624} w={32} h={12} r={2} onClick={sel('vents')}>
            <path d="M 440,626 h 24 l -4,8 h -16 Z" fill={C.box} stroke={C.text} strokeWidth={1} />
          </Hot>
          <Hot x={22} y={454} w={20} h={16} r={2} onClick={sel('siphonbreak')}><CheckValve x={32} y={462} /></Hot>

          {/* ═══ FUEL LINES ═══ */}
          {/* Outboard tanks to the center section tank: two lines, the lower through the
              check valve the figure stars. */}
          <F v="supply" on={me.wing > CENTER_GAL} anim={centerMoving} d="M 430,573 V 590 H 620 V 640 H 670" />

          {/* Gravity feed, up from the wing lines to the nacelle tank through its own check
              valve. */}
          <F v="supply" on={gravity} anim={gravity && run} d="M 690,565 V 545 H 632 V 490 H 600 V 482" />

          {/* The transfer pump's line: out of the center section tank, along under it and up
              to the nacelle tank. */}
          <F v="transfer" on={pumping} anim={pumping} d="M 765,639 V 676 H 590 V 482" />

          {/* Crossfeed, between the tee over the boost pump and the other system. The valve
              is in the left system; the right has the line alone. Fuel comes in to this
              engine, or goes out from this side's boost pump to the other. */}
          <F v={xfeed ? 'crossfeed' : 'boost'} on={xfeed || boostOn} anim={receiving || supplying}
            d={supplying ? `M 560,338 H 505 V 520 H ${NEAR}` : `M ${NEAR},520 H 505 V 338 H 560`} />
          <F v="crossfeed" on anim={receiving || supplying}
            d={supplying ? `M ${FAR},520 H 800` : `M 800,520 H ${FAR}`} />
          {!receiving && <path d="M 800,520 l -9,-5 v 10 Z" fill={C.crossfeedLine} />}

          {/* Boost pump to the tee, and the tee to the engine fuel nozzles. */}
          <F v={boostOn ? 'boost' : 'supply'} on={!receiving && me.nacelle > 0} anim={(run && !receiving) || supplying}
            d="M 560,446 V 338" />
          <F v={pressed ? (receiving ? 'crossfeed' : 'boost') : 'supply'} on={run} anim={run}
            d="M 560,338 V 100" />
          <path d="M 560,92 l -5,10 h 10 Z" fill={run ? (pressed ? (receiving ? C.crossfeedLine : C.boostLine) : C.supplyLine) : C.stroke} />

          {/* Fuel control unit purge and the drain collector: one return line down beside the
              nacelle tank into the gravity feed line, and so into the tank by its port. */}
          <F v="ret" on={false} d="M 575,150 H 614 V 520 H 632" />
          <F v="ret" on={false} d="M 640,304 V 380 H 614" />
          {/* The drain line from the start control unit down to the collector tank, and the
              tank's vent through its flame arrestor to the nacelle tank. */}
          <path d="M 574,124 H 634 V 288" fill="none" stroke={C.text} strokeWidth={1.8} strokeDasharray="5 3" />
          <F v="vent" d="M 653,292 H 660 V 344 M 660,356 V 366" />

          {/* ═══ COMPONENTS ═══ */}
          <Hot x={546} y={117} w={28} h={14} r={2} onClick={sel('startcontrol')}><Box x={EX} y={124} /></Hot>
          <Hot x={544} y={142} w={32} h={16} r={2} onClick={sel('fcu')}><Box x={EX} y={150} w={32} h={16} /></Hot>
          <Hot cx={EX} cy={180} rc={8} out={2} onClick={sel('enginepump')}><EngPump x={EX} y={180} /></Hot>
          <Hot x={547} y={201} w={26} h={14} r={2} onClick={sel('heater')}><Box x={EX} y={208} /></Hot>
          <Hot cx={EX} cy={234} rc={6} out={2} onClick={sel('flowtransmitter')}><CL x={EX} y={234} l="" /></Hot>
          <Hot cx={EX} cy={262} rc={9} out={2} onClick={sel('filter')}><Filter x={EX} y={262} /></Hot>
          <Hot cx={EX} cy={316} rc={7} out={2} onClick={sel('firewallvalve')}><Sov x={EX} y={316} /></Hot>
          <Hot x={540} y={84} w={40} h={20} r={2} onClick={sel('nozzles')} />

          {/* Fuel pressure switch, tapped off the line above the firewall valve. */}
          <path d="M 560,290 H 537" stroke={C.text} strokeWidth={1} />
          <Hot x={523} y={284} w={14} h={12} r={2} onClick={sel('pressureswitch')}><Box x={530} y={290} w={14} h={12} /></Hot>

          <Hot cx={EX} cy={455} rc={9} out={2} onClick={sel('boostpump')}>
            <Pump x={EX} y={455} on={boostOn && me.nacelle > 0} dead={me.boostFail} />
          </Hot>

          <Hot x={627} y={288} w={26} h={16} r={2} onClick={sel('collector')}><Box x={640} y={296} h={16} /></Hot>
          <Hot cx={640} cy={326} rc={9} out={2} onClick={sel('collector')}><Pump x={640} y={326} /></Hot>
          <Hot x={604} y={143} w={20} h={14} r={2} onClick={sel('purge')} />
          {/* The figure draws two flame arrestors: this one over the collector tank. */}
          <Named name="Flame Arrestor">
            <rect x={653} y={344} width={14} height={12} fill={C.box} stroke={C.text} strokeWidth={1} />
            <path d="M 655,348 h 10 M 655,352 h 10" stroke={C.text} strokeWidth={0.7} />
          </Named>

          {v === 'L' ? (<>
            {/* Crossfeed valve, with the thermal relief bypass round it. */}
            <path d="M 516,520 V 536 H 544 V 520" fill="none" stroke={C.text} strokeWidth={0.9} />
            <Hot x={523} y={531} w={14} h={10} r={2} onClick={sel('thermalrelief')}>
              <rect x={524} y={532} width={12} height={8} fill={C.box} stroke={C.text} strokeWidth={0.9} />
            </Hot>
            <Hot x={520} y={512} w={20} h={16} r={2} onClick={sel('crossfeedvalve')}><Valve x={530} y={520} open={xfeed} /></Hot>
          </>) : (<>
            {/* The right system's thermal relief valve, on a line from the crossfeed line. */}
            <path d="M 530,520 V 532" fill="none" stroke={C.text} strokeWidth={0.9} />
            <Hot x={523} y={531} w={14} h={10} r={2} onClick={sel('thermalrelief')}>
              <rect x={524} y={532} width={12} height={8} fill={C.box} stroke={C.text} strokeWidth={0.9} />
            </Hot>
            {/* The crossfeed valve itself, in the left system. */}
            <Hot x={730} y={512} w={20} h={16} r={2} onClick={sel('crossfeedvalve')}><Valve x={740} y={520} open={xfeed} /></Hot>
          </>)}
          <Hot x={610} y={514} w={110} h={12} r={2} onClick={sel('crossfeedline')} />

          {/* Transfer pump, its restrictor and check valve, and the transfer warning light
              switch. */}
          <Hot cx={765} cy={630} rc={9} out={2} onClick={sel('transferpump')}>
            <Pump x={765} y={630} on={pumping} dead={me.xferFail} />
          </Hot>
          <Hot x={642} y={633} w={16} h={14} r={2} onClick={sel('gravityport')}><CheckValve x={650} y={640} /></Hot>
          <text x={650} y={653} style={{ ...T.sym, fontSize: 11 }}>✱</text>
          <Hot x={682} y={547} w={16} h={16} r={2} onClick={sel('gravityport')}><CheckValve x={690} y={555} rot={-90} /></Hot>
          <Named name="Fuel Transfer Pump Restrictor">
            <rect x={585} y={595} width={10} height={12} fill={C.box} stroke={C.text} strokeWidth={0.9} />
          </Named>
          {/* The drain the figure marks in the inboard end of the 40-gallon tank. */}
          <Hot cx={428} cy={470} rc={4} out={2} onClick={sel('drain')}>
            <circle cx={428} cy={470} r={3.5} fill={C.box} stroke={C.text} strokeWidth={1} />
          </Hot>
          <path d="M 590,500 H 597" stroke={C.text} strokeWidth={1} />
          <Hot x={597} y={494} w={14} h={12} r={2} onClick={sel('transferswitch')}><Box x={604} y={500} w={14} h={12} /></Hot>

          {/* Fuel filler caps and fuel quantity transmitters: one record each, drawn where
              the figure puts them. */}
          {[[85, 460], [535, 366]].map(([x, y]) => (
            <Hot key={x} cx={x} cy={y} rc={6} out={2} onClick={sel(x < 500 ? 'wingtanks' : 'nacelle')}><CL x={x} y={y} l="F" /></Hot>
          ))}
          {[[125, 462], [405, 452], [405, 545], [772, 582], [535, 386]].map(([x, y]) => (
            <Hot key={`${x}-${y}`} cx={x} cy={y} rc={6} out={2} onClick={sel('transmitters')}><CL x={x} y={y} l="T" /></Hot>
          ))}

          {/* ═══ ANNUNCIATORS (each wire enters level with its light) ═══ */}
          <El live={M.fuelPressureLight(s, v)} d="M 523,290 H 412" />
          <El live={M.noTransferLight(s, v)} d="M 611,497 H 620 V 490 H 470 V 344.5 H 412" />
          {v === 'L' && <El live={M.crossfeedLight(s)} d="M 530,512 V 506 H 480 V 372.5 H 412" />}
          <Hot x={328} y={277.5} w={ANN_W} h={ANN_H} r={2} onClick={() => openBriefing('eicas')}>
            <Ann x={328} y={277.5} lines={[`${N.lh} FUEL`, 'PRESSURE']} kind="warn" on={M.fuelPressureLight(s, v)} />
          </Hot>
          <Hot x={328} y={331.5} w={ANN_W} h={ANN_H} r={2} onClick={() => openBriefing('eicas')}>
            <Ann x={328} y={331.5} lines={[`${N.lh} NO FUEL`, 'TRANSFER']} kind="warn" on={M.noTransferLight(s, v)} />
          </Hot>
          <Hot x={328} y={359.5} w={ANN_W} h={ANN_H} r={2} onClick={() => openBriefing('eicas')}>
            <Ann x={328} y={359.5} lines={['FUEL', 'CROSSFEED']} kind="caution" on={M.crossfeedLight(s)} />
          </Hot>
          {delay != null && (
            <text x={322} y={345} style={{ ...T.h, textAnchor: 'end', fill: C.warningText }}>{`${Math.ceil(delay)} s`}</text>
          )}

          {/* ═══ LABELS ═══ */}
          <text x={EX} y={78} style={T.mini}>TO ENGINE FUEL NOZZLES</text>
          {out && <text x={EX} y={62} style={{ ...T.h, fill: C.warningText }}>FLAMEOUT</text>}
          <Lbl x={498} y={127} lines="START CONTROL UNIT" anchor="end" size={8} />
          <Ldr d="M 501,124 H 546" />
          <Lbl x={498} y={153} lines="FUEL CONTROL UNIT" anchor="end" size={8} />
          <Ldr d="M 501,150 H 544" />
          <Lbl x={498} y={183} lines="ENGINE DRIVEN PUMP" anchor="end" size={8} />
          <Ldr d="M 501,180 H 552" />
          {feed === 'suction' && run && (
            <text x={498} y={193} style={{ ...T.mini, textAnchor: 'end', fill: C.cautionText }}>SUCTION LIFT</text>
          )}
          <Lbl x={498} y={211} lines="FUEL HEATER" anchor="end" size={8} />
          <Ldr d="M 501,208 H 547" />
          <Lbl x={498} y={262} lines="FUEL PRESSURE SWITCH" anchor="end" size={8} />
          <Ldr d="M 501,262 L 526,284" />
          {/* With the fuel bus lost, say so at the parts that are on it alone. */}
          {!bus && <text x={498} y={272} style={{ ...T.mini, textAnchor: 'end', fill: C.warningText }}>NO POWER</text>}
          {!bus && <text x={798} y={652} style={{ ...T.mini, textAnchor: 'start', fill: C.warningText }}>NO POWER</text>}
          <Lbl x={546} y={319} lines="FIREWALL SHUTOFF VALVE" anchor="end" size={8} />
          {v === 'L' ? (<>
            <Lbl x={497} y={529} lines={['CROSSFEED', 'VALVE']} anchor="end" size={7} lh={8} />
            <text x={497} y={546} style={{ ...T.mini, textAnchor: 'end', fill: xfeed ? C.cautionText : C.muted }}>{xfeed ? 'OPEN' : 'CLOSED'}</text>
            <Lbl x={500} y={551} lines="THERMAL RELIEF BYPASS" anchor="start" size={6.5} />
          </>) : (<>
            <Lbl x={500} y={551} lines="THERMAL RELIEF VALVE" anchor="start" size={6.5} />
            <Lbl x={740} y={546} lines={['CROSSFEED VALVE', '(LEFT SYSTEM)']} size={7} lh={8} />
            <text x={740} y={534} style={{ ...T.mini, fill: xfeed ? C.cautionText : C.muted }}>{xfeed ? 'OPEN' : 'CLOSED'}</text>
          </>)}

          <Lbl x={668} y={153} lines="FUEL CONTROL UNIT PURGE" anchor="start" size={8} />
          <Ldr d="M 665,150 H 616" />
          <Lbl x={668} y={237} lines="FUEL FLOW TRANSMITTER" anchor="start" size={8} />
          <Ldr d="M 665,234 H 566" />
          <Lbl x={668} y={265} lines="FUEL FILTER" anchor="start" size={8} />
          <Ldr d="M 665,262 H 569" />
          <Lbl x={678} y={299} lines="COLLECTOR TANK" anchor="start" size={8} />
          <Ldr d="M 675,300 H 653" />
          <Lbl x={678} y={329} lines="COLLECTOR PUMP" anchor="start" size={8} />
          <Ldr d="M 675,326 H 649" />
          <Lbl x={678} y={353} lines="FLAME ARRESTOR" anchor="start" size={8} />
          <Ldr d="M 675,350 H 667" />
          <Lbl x={640} y={116} lines="DRAIN LINE" anchor="start" size={7} fill={C.muted} />
          <Lbl x={668} y={458} lines="BOOST PUMP" anchor="start" size={8} />
          <Ldr d="M 665,455 H 569" />
          <Lbl x={668} y={496} lines={['TRANSFER WARNING', 'LIGHT SWITCH']} anchor="start" size={8} lh={9} />
          <Ldr d="M 665,500 H 611" />
          <Lbl x={421} y={473} lines="DRAIN" anchor="end" size={7} />
          <Lbl x={806} y={518} lines={[`TO ${N.far}`, 'ENGINE']} anchor="start" size={8} lh={9} />
          <Lbl x={798} y={633} lines={['TRANSFER', 'PUMP']} anchor="start" size={8} lh={9} />
          <Ldr d="M 796,630 H 775" />
          <Lbl x={580} y={600} lines={['FUEL TRANSFER', 'PUMP RESTRICTOR']} anchor="end" size={7} lh={8} />
          <Lbl x={418} y={609} lines={['FLAME', 'ARRESTOR']} anchor="end" size={7} lh={8} />
          <Ldr d="M 421,606 H 443" />
          <Lbl x={452} y={648} lines={['RAM SCOOP VENT', 'HEATED VENT']} size={7} lh={8} />
          <Lbl x={14} y={500} lines={['SIPHON', 'BREAK LINE']} anchor="start" size={7} lh={8} />
          <Ldr d="M 30,493 V 470" />
          <Lbl x={487} y={352} lines="VENT" size={7} fill={C.muted} />

          {/* ═══ GRAVITY FLOW VIEW ═══ */}
          <Hot x={20} y={596} w={290} h={104} r={3} onClick={sel('gravityport')}>
            <rect x={20} y={596} width={290} height={104} rx={3} fill="none" stroke={C.frame} strokeWidth={1} />
            <text x={30} y={608} style={{ ...T.sym, textAnchor: 'start' }}>GRAVITY FLOW VIEW</text>
            {/* Outboard tanks, inboard tank, nacelle tank, seen from behind. */}
            <rect x={36} y={640} width={70} height={30} fill={C.box} />
            <rect x={36} y={640 + 30 * (1 - outboard)} width={70} height={30 * outboard} fill={C.fuel} />
            <rect x={36} y={640} width={70} height={30} fill="none" stroke={C.tankStroke} strokeWidth={1} />
            <rect x={126} y={656} width={70} height={36} fill={C.box} />
            <rect x={126} y={656 + 36 * (1 - centerGal / CENTER_GAL)} width={70} height={36 * (centerGal / CENTER_GAL)} fill={C.fuel} />
            <rect x={126} y={656 + 36 * (1 - Math.min(centerGal, M.TRAPPED_GAL) / CENTER_GAL)} width={70}
              height={36 * (Math.min(centerGal, M.TRAPPED_GAL) / CENTER_GAL)}
              fill={gravity || (me.wing <= M.TRAPPED_GAL && me.wing > 0 && !pumping) ? C.cautionTint : 'none'} />
            <rect x={126} y={656} width={70} height={36} fill="none" stroke={C.tankStroke} strokeWidth={1} />
            <path d={`M 126,${656 + 36 * (1 - M.TRAPPED_GAL / CENTER_GAL)} h 70`} stroke={C.text} strokeWidth={0.7} strokeDasharray="3 3" />
            <rect x={232} y={622} width={44} height={70} fill={C.box} />
            <rect x={232} y={622 + 70 * (1 - me.nacelle / M.NACELLE_GAL)} width={44} height={70 * (me.nacelle / M.NACELLE_GAL)} fill={C.fuel} />
            <rect x={232} y={622} width={44} height={70} fill="none" stroke={C.tankStroke} strokeWidth={1} />
            <path d={`M 232,${622 + 70 * (1 - M.GRAVITY_AT)} h 44`} stroke={C.text} strokeWidth={0.7} strokeDasharray="3 3" />
            {/* As the figure draws it: the line to the nacelle tank leaves the foot of the inboard
                tank, rises just over the 28-gallon level (what is below the rise cannot gravity
                flow) and comes down to a check valve at the nacelle tank's foot. */}
            <path d={`M 106,664 H 126 M 196,686 H 203 V ${GRAV_OUT_Y - 1.5} H 211 V 686 H 232`} fill="none" stroke={C.supplyLine} strokeWidth={2.4} />
            <CheckValve x={116} y={664} />
            <CheckValve x={222} y={686} />
            <path d="M 60,640 V 626 H 232" fill="none" stroke={C.ventLine} strokeWidth={1.6} />
            <text x={71} y={682} style={T.mini}>OUTBD TANKS</text>
            <text x={161} y={648} style={T.mini}>INBD TANK</text>
            <text x={254} y={613} style={T.mini}>NACELLE TANK</text>
            <text x={146} y={620} style={T.mini}>OVERFLOW VENT LINE</text>
            <text x={282} y={626} style={{ ...T.mini, textAnchor: 'start' }}>61</text>
            <text x={282} y={634} style={{ ...T.mini, textAnchor: 'start' }}>GAL</text>
            <text x={282} y={622 + 70 * (1 - M.GRAVITY_AT)} style={{ ...T.mini, textAnchor: 'start' }}>3/8</text>
            <text x={120} y={686} style={{ ...T.mini, textAnchor: 'end' }}>28 GAL</text>
          </Hot>

          {/* ═══ POWER (after Figure 2.10-1 Sheet 1) ═══ */}
          <Hot x={320} y={BUS_Y - 9} w={565} h={18} r={2} onClick={sel(N.busInfo)}>
            <path d={`M 412,${BUS_Y} H 880`} stroke={bus ? C.accentInk : C.wireDead} strokeWidth={5} strokeLinecap="round" />
            <text x={322} y={BUS_Y - 3} style={{ ...T.sym, textAnchor: 'start' }}>{N.bus}</text>
            <text x={322} y={BUS_Y + 6} style={{ ...T.mini, textAnchor: 'start', fill: bus ? C.muted : C.warningText }}>
              {bus ? N.main : 'NO POWER'}
            </text>
          </Hot>
          <Hot x={320} y={HOT_Y - 9} w={565} h={18} r={2} onClick={sel('hotbus')}>
            <path d={`M 412,${HOT_Y} H 880`} stroke={C.accentInk} strokeWidth={5} strokeLinecap="round" />
            <text x={322} y={HOT_Y + 1} style={{ ...T.sym, textAnchor: 'start' }}>HOT BATTERY BUS</text>
          </Hot>
          {LOADS[v].map((l, i) => {
            const x = LOAD_X(i);
            const powered = (l.bus && bus) || l.hot;
            return (
              <g key={l.id}>
                {l.bus && <El live={bus} d={`M ${x},${BUS_Y + 3} V ${BUS_Y + 21}`} />}
                {l.hot && <El live rev d={`M ${x},${HOT_Y - 21} V ${HOT_Y - 3}`} />}
                {l.amps && <text x={x + 5} y={BUS_Y + 12} style={{ ...T.mini, textAnchor: 'start', fontSize: 5.5 }}>{l.amps}</text>}
                <Hot x={x - 31} y={BUS_Y + 21} w={62} h={24} r={3} onClick={sel(l.id)}>
                  <rect x={x - 31} y={BUS_Y + 21} width={62} height={24} rx={3}
                    fill={powered ? C.box : C.boxAlt} stroke={powered ? C.text : C.warningText} strokeWidth={1} />
                  {l.lines.map((t, j) => (
                    <text key={t} x={x} y={BUS_Y + 29 + j * 9} style={{ ...T.mini, fill: powered ? C.text : C.warningText }}>{t}</text>
                  ))}
                </Hot>
              </g>
            );
          })}
        </svg>
      </>)}
    </DiagramShell>
  );
}

export default T44CFuelDiagram;
