import { useState, useEffect, useRef, useCallback } from 'react';
import { THEME } from '../diagramTheme';
import {
  T44C_PROP_VERBATIM, T44C_PROP_NUMBERS, T44C_PROP_ANNUNCIATORS, T44C_PROP_EPS, T44C_PROP_INFO,
} from './T44CPropModalData';
import DiagramShell from '../DiagramShell';
import { InfoModal } from '../InfoModal';
import { Hot } from '../Hot';
import { T, Lbl, Ldr, El, Mech } from '../Notation';
import { BLADE_AIRFOIL } from '../bladeAirfoil';
import * as M from './t44cPropModel';

// The T-44C's propeller system, after NATOPS Figure 2.8-1 (Propeller and Governors), drawn
// on the figure's own geometry. The figure omits the beta system: the beta valve, reversing
// lever and cam box are added after the P-564 Systems Course handout's Figure 4-4. One
// propeller is drawn, the left until a sim fault takes the right; over it the cockpit controls and gauges, which show both;
// under it what needs both engines: the autofeather circuit (NATOPS §2.8.1.1, handout §407)
// and the synchrophaser (handout Figure 4-5).

// ── Keyframes (dash cycles 8+4 and 6+5; offsets are one full cycle ×2) ──
const KEYFRAMES = `
  @keyframes t44PropA    { to { stroke-dashoffset: -24; } }
  @keyframes t44PropARev { to { stroke-dashoffset:  24; } }
  @keyframes t44PropB    { to { stroke-dashoffset: -22; } }
`;

// ── Colors: the shared THEME plus the oil's three states ──
const LOCAL = {
  supplyLine: '#d98a2b',   // engine oil supply
  pressLine:  '#c0392b',   // governor pump pressure
  dumpLine:   '#8e6bbf',   // oil dump
  metal: 'var(--sys-oil-metal)', frame: 'var(--sys-fuel-frame)',
  annAdvisory: '#3fd15b', annCaution: '#e0b830',
  oil: 'rgba(192, 57, 43, 0.30)',             // oil standing in the propeller
  dumpTint: 'rgba(142, 107, 191, 0.34)',      // oil on its way out of a governor
};
const C = { ...THEME, ...LOCAL };

// ── The figure's coordinates ──
// The schematic is written in the pixels of Figure 2.8-1 rendered at 300 dpi, so each part
// sits where the figure has it; these put a figure point on the drawing.
const K = 0.42;
const fx = (x) => +(20 + K * x).toFixed(1);
const fy = (y) => +(216 + K * y).toFixed(1);
// A path in figure coordinates (absolute M L H V Q C Z only).
const fp = (d) => d.replace(/([MLHVQCZ])([^MLHVQCZ]*)/g, (_, c, args) => {
  const n = args.trim().split(/[\s,]+/).filter(Boolean).map(Number);
  if (c === 'H') return `H ${n.map(fx).join(' ')} `;
  if (c === 'V') return `V ${n.map(fy).join(' ')} `;
  return `${c} ${n.map((p, i) => (i % 2 ? fy(p) : fx(p))).join(' ')} `;
});
// A rectangle from its figure corners, and the same as a click target.
const fr = (x0, y0, x1, y1) => ({ x: fx(x0), y: fy(y0), width: +(K * (x1 - x0)).toFixed(1), height: +(K * (y1 - y0)).toFixed(1) });
const hot = (x0, y0, x1, y1) => ({ x: fx(x0), y: fy(y0), w: +(K * (x1 - x0)).toFixed(1), h: +(K * (y1 - y0)).toFixed(1), r: 2 });

// ── Oil line: a colored pipe with white dashes riding on it while it flows ──
// `on` is whether its oil is in it; `rev` runs the dashes against the way `d` is written.
const F_CFG = {
  supply: { color: C.supplyLine, width: 3.4, dash: '6 5', dur: 1.6, kf: 't44PropB' },
  press:  { color: C.pressLine,  width: 3.6, dash: '8 4', dur: 1.3, kf: 't44PropA' },
  dump:   { color: C.dumpLine,   width: 3,   dash: '6 5', dur: 1.4, kf: 't44PropB' },
};

function F({ d, v, on = true, anim = false, rev = false }) {
  const cfg = F_CFG[v];
  const path = fp(d);
  return (
    <g>
      <path d={path} fill="none" stroke={on ? cfg.color : C.stroke} strokeWidth={cfg.width} strokeLinejoin="round" />
      {on && anim && (
        <path d={path} fill="none" stroke={C.wireDash} strokeWidth={1.3}
          style={{ strokeDasharray: cfg.dash, animation: `${rev ? 't44PropARev' : cfg.kf} ${cfg.dur}s linear infinite` }} />
      )}
    </g>
  );
}

// ── Symbols, in figure coordinates ──
// A coil spring standing between two heights, as wide at each end as given.
const coil = (ax, y0, w0, y1, w1, n = 5) => {
  let d = `M ${ax - w0},${y0}`;
  for (let i = 1; i <= n * 2; i += 1) {
    const f = i / (n * 2);
    d += ` L ${ax + (i % 2 ? 1 : -1) * (w0 + (w1 - w0) * f)},${y0 + (y1 - y0) * f}`;
  }
  return fp(d);
};
// A coil spring lying between two stations.
const coilH = (x0, x1, y, h, n = 8) => {
  let d = `M ${x0},${y - h}`;
  for (let i = 1; i <= n * 2; i += 1) d += ` L ${x0 + ((x1 - x0) * i) / (n * 2)},${y + (i % 2 ? h : -h)}`;
  return fp(d);
};

// A governor's flyweights on their pivots under the spring seat: in under speed, as the
// figure has them on speed, out over it. Their toes carry the pilot valve.
const FLY_MAX = 13;
const Flyweights = ({ ax, turn }) => (
  <g stroke={C.text} strokeWidth={1.3} fill="none" strokeLinejoin="round">
    {[-1, 1].map((dir) => {
      const px = ax + dir * 27;
      return (
        <g key={dir}>
          <g transform={`rotate(${(dir * turn).toFixed(1)} ${fx(px)} ${fy(470)})`}>
            <path d={fp(`M ${ax + dir * 8},474 L ${px},470 L ${ax + dir * 55},500 L ${ax + dir * 94},459`)} />
            <circle cx={fx(ax + dir * 102)} cy={fy(450)} r={6} fill={C.box} />
          </g>
          <circle cx={fx(px)} cy={fy(470)} r={3} fill={C.box} />
        </g>
      );
    })}
  </g>
);

// A governor as the figure draws both: the chamber, the body with its drive spline, the
// pilot valve on its stem and the two dump ports. The valve's upper land stands across the
// line to the propeller: level, it shuts the line; lower, the oil over it goes on to the
// propeller; higher, the propeller's oil passes under it to the dump ports.
const VALVE_TRAVEL = 17;
const Governor = ({ ax, dy, lit, pressure, dumping }) => {
  const edge = lit ? C.accentInk : C.text;
  const land = 566 + dy;
  return (
    <g strokeLinejoin="round">
      <path d={fp(`M ${ax - 50},585 V 770 Q ${ax - 50},800 ${ax - 22},800 V 840 H ${ax + 22} V 800 Q ${ax + 50},800 ${ax + 50},770 V 585 Z`)}
        fill={C.metal} stroke={edge} strokeWidth={lit ? 2.2 : 1.3} />
      <rect {...fr(ax - 50, 540, ax + 50, 585)} fill={C.metal} stroke={edge} strokeWidth={lit ? 2.2 : 1.3} />
      {pressure && <rect {...fr(ax - 48, 542, ax + 48, land)} fill={C.pressLine} opacity={0.55} />}
      {dumping && <rect {...fr(ax - 48, land + 18, ax + 48, 740 + dy)} fill={C.dumpTint} />}
      <rect {...fr(ax - 24, 524, ax + 24, 540)} fill={C.text} />
      {[-11, 0, 11].map((off) => (
        <path key={off} d={fp(`M ${ax + off},806 V 838`)} stroke={C.text} strokeWidth={0.7} />
      ))}
      {/* Pilot valve: stem, the land that shuts the line, and the land at the ports. */}
      <rect {...fr(ax - 9, 470 + dy, ax + 9, 745 + dy)} fill={C.box} stroke={C.text} strokeWidth={0.9} />
      <rect {...fr(ax - 49, land, ax + 49, land + 18)} fill={C.text} stroke={C.box} strokeWidth={0.8} />
      <rect {...fr(ax - 37, 740 + dy, ax + 37, 765 + dy)} fill={C.boxAlt} stroke={C.text} strokeWidth={0.9} />
      {[-1, 1].map((dir) => (
        <g key={dir}>
          <circle cx={fx(ax + dir * 27)} cy={fy(712)} r={2.8} fill={C.box} stroke={C.text} strokeWidth={0.9} />
          <path d={fp(`M ${ax + dir * 30},618 V 660`)} stroke={C.text} strokeWidth={0.9} />
          <path d={`M ${fx(ax + dir * 30)},${fy(668)} l -2.4,-4.4 h 4.8 Z`} fill={C.text} />
        </g>
      ))}
    </g>
  );
};

// A solenoid valve on an upright line: the coil beside the valve, whose gate lies across
// the line shut and turns along it open.
const Solenoid = ({ x, y, on, open }) => (
  <g stroke={on ? C.accentInk : C.text} strokeWidth={on ? 1.8 : 1.2}>
    <rect {...fr(x - 42, y - 22, x - 24, y + 22)} fill={on ? C.cautionTint : C.box} />
    <circle cx={fx(x)} cy={fy(y)} r={K * 22} fill={on ? C.cautionTint : C.box} />
    <path d={fp(`M ${x},${y - 17} V ${y + 17}`)} stroke={C.text} strokeWidth={2.6} strokeLinecap="round"
      transform={`rotate(${(90 * (1 - open)).toFixed(1)} ${fx(x)} ${fy(y)})`} />
  </g>
);

// Moving parts glide to where the oil and the rpm put them: the units a second each moves.
const RATE = { cam: 40, pv: 50, ov: 50, fp: 40, fo: 40, seat: 70, rs: 5, af: 5, rp: 1.6 };
const glide = (view, goal, dt) => {
  if (!view) return goal;
  const out = {};
  Object.keys(goal).forEach((key) => {
    const d = goal[key] - view[key];
    const most = RATE[key] * dt;
    out[key] = Math.abs(d) <= most ? goal[key] : view[key] + Math.sign(d) * most;
  });
  return out;
};

const Box = ({ x, y, w, h = 16, lines, on = false, size = 6.2 }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={2} fill={on ? C.cautionTint : C.box} stroke={on ? C.accentInk : C.text} strokeWidth={on ? 1.6 : 1} />
    {lines.map((l, i) => (
      <text key={l} x={x + w / 2} y={y + h / 2 + (i - (lines.length - 1) / 2) * (size + 1.2) + 0.5} style={{ ...T.mini, fontSize: size, fill: C.text }}>{l}</text>
    ))}
  </g>
);

// An arrowhead, as the figure ends its oil dumps and its supply.
const Head = ({ x, y, dir = 1, color }) => (
  <path d={`M ${fx(x)},${fy(y) + dir * 8} l -4.5,${-dir * 9} h 9 Z`} fill={color} />
);

// ── Annunciator light: after the cockpit poster's: two lines of condensed capitals set
// close, the words in the light's own colour on a black face, dim when out and bright when lit ──
const ANN_LIT = { advisory: C.annAdvisory, caution: C.annCaution };
const ANN_OUT = 0.3;                     // a light that is out still shows its colour, dimmed
const ANN_X = 456;
const ANN_W = 98;
const ANN_H = 26;
const PANEL_FONT = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';

const Ann = ({ x, y, lines, kind, on = false }) => (
  <g>
    <rect x={x} y={y} width={ANN_W} height={ANN_H} rx={2.5} fill="#0b0b0d" stroke="#2a2a2e" strokeWidth={1} />
    {lines.map((line, i) => (
      <text key={line} x={x + ANN_W / 2} y={y + ANN_H / 2 + (i - (lines.length - 1) / 2) * 10.6} style={{
        fontFamily: PANEL_FONT, fontSize: 11, fontWeight: 700, fontStretch: 'condensed', letterSpacing: '-0.01em',
        fill: ANN_LIT[kind], opacity: on ? 1 : ANN_OUT, textAnchor: 'middle', dominantBaseline: 'central',
      }}>{line}</text>
    ))}
  </g>
);

// ── Control quadrant and switches, after the cockpit poster ──
const PANEL = { x: 16, y: 8, w: 430, h: 244 };
const PANEL_INK = '#ecebf2';
const PANEL_TEXT = { fontFamily: PANEL_FONT, fontSize: 8, fill: PANEL_INK, textAnchor: 'middle', dominantBaseline: 'central' };
const PLACARD = { ...PANEL_TEXT, fontSize: 6.6, textAnchor: 'start' };
const ZONE = { ...PANEL_TEXT, fontSize: 9, fontWeight: 700 };

// Lever travel, in the drawing's y: forward is up.
const TOP = 52, BOTTOM = 190;
const PWR_IDLE = 146;                 // the IDLE gate
const PWR_BOTTOM = 226;               // the power levers' slots run on below the others', as the aircraft's
const PROP_DETENT = 158;              // the feathering detent
const PROP_1900 = (1900 - M.NP_LOW) / (M.NP_HIGH - M.NP_LOW);
const pwrY = (p) => (p >= 0 ? PWR_IDLE - p * (PWR_IDLE - TOP) : PWR_IDLE - p * (PWR_BOTTOM - PWR_IDLE));
const pwrAt = (y) => {
  const p = y <= PWR_IDLE ? (PWR_IDLE - y) / (PWR_IDLE - TOP) : -(y - PWR_IDLE) / (PWR_BOTTOM - PWR_IDLE);
  return Math.abs(p) < 0.04 ? 0 : Math.max(-1, Math.min(1, p));
};
const propY = (p) => (p === M.FEATHER ? BOTTOM : PROP_DETENT - p * (PROP_DETENT - TOP));
// The prop lever settles on its 1,900 rpm mark when brought near it.
const propAt = (y) => {
  if (y > (PROP_DETENT + BOTTOM) / 2) return M.FEATHER;
  const p = Math.max(0, Math.min(1, (PROP_DETENT - y) / (PROP_DETENT - TOP)));
  return Math.abs(p - PROP_1900) < 0.035 ? PROP_1900 : p;
};
const COND_Y = { high: TOP, low: (TOP + BOTTOM) / 2, cutoff: BOTTOM };
const condY = (c) => COND_Y[c];
const condAt = (y) => Object.keys(COND_Y).reduce((a, b) => (Math.abs(COND_Y[b] - y) < Math.abs(COND_Y[a] - y) ? b : a));
const LEVER_X = { pwr: { L: 46, R: 74 }, prop: { L: 150, R: 178 }, cond: { L: 254, R: 282 } };

// The red and white bands the quadrant paints behind REVERSE and FEATHER.
const stripes = (x0, x1, y0, y1) => Array.from({ length: Math.ceil((y1 - y0) / 4.5) }, (_, i) => (
  <rect key={i} x={x0} y={y0 + i * 4.5} width={x1 - x0} height={Math.min(4.5, y1 - y0 - i * 4.5)} fill={i % 2 ? '#f1f1f1' : '#d5242b'} />
));

const QUADRANT = (
  <g>
    {/* The reverse range marks begin below the beta range, as on the aircraft. */}
    {stripes(LEVER_X.pwr.L - 14, LEVER_X.pwr.R + 14, pwrY(M.BETA_END), PWR_BOTTOM + 8)}
    {stripes(LEVER_X.prop.L - 14, LEVER_X.prop.R + 14, PROP_DETENT + 6, BOTTOM + 8)}
    <text x={60} y={PWR_BOTTOM + 16} style={ZONE}>REVERSE</text>
    <text x={164} y={BOTTOM + 19} style={ZONE}>FEATHER</text>
    <text x={268} y={BOTTOM + 19} style={ZONE}>FUEL CUT OFF</text>
    {/* Placards, beside each pair. */}
    <path d={`M 90,${pwrY(M.AF_LEVER)} h 5 M 90,${PWR_IDLE} h 5`} stroke={PANEL_INK} strokeWidth={0.9} />
    <text x={98} y={pwrY(M.AF_LEVER)} style={PLACARD}>90% N1</text>
    <text x={98} y={PWR_IDLE} style={PLACARD}>IDLE</text>
    {/* As the aircraft's: LIFT lettered downward under IDLE, the stretch from IDLE to the
        stripes left plain, and the caution beside the stripes. */}
    {['L', 'I', 'F', 'T'].map((ch, n) => (
      <text key={ch} x={100} y={PWR_IDLE + 7 + n * 4.6} style={{ ...PANEL_TEXT, fontSize: 4.4 }}>{ch}</text>
    ))}
    <text x={112} y={pwrY(M.BETA_END) + 5} style={{ ...PANEL_TEXT, fontSize: 6, fontWeight: 700 }}>CAUTION</text>
    {['REVERSE', 'ONLY WITH', 'ENGINES', 'RUNNING'].map((line, n) => (
      <text key={line} x={112} y={pwrY(M.BETA_END) + 11.4 + n * 4.8} style={{ ...PANEL_TEXT, fontSize: 4.2, fontWeight: 700 }}>{line}</text>
    ))}
    <path d={`M 194,${TOP} h 5 M 194,${propY(PROP_1900)} h 5 M 194,${PROP_DETENT} h 5`} stroke={PANEL_INK} strokeWidth={0.9} />
    <text x={202} y={TOP} style={PLACARD}>HIGH RPM</text>
    <text x={202} y={propY(PROP_1900)} style={PLACARD}>1900 RPM</text>
    <text x={202} y={PROP_DETENT} style={{ ...PLACARD, fontSize: 5.6 }}>DETENT</text>
    <path d={`M 298,${COND_Y.high} h 5 M 298,${COND_Y.low} h 5`} stroke={PANEL_INK} strokeWidth={0.9} />
    <text x={306} y={COND_Y.high} style={PLACARD}>HIGH IDLE</text>
    <text x={306} y={COND_Y.low} style={PLACARD}>LOW IDLE</text>
  </g>
);

// A lever in its slot: dragged, or its slot clicked. `toY` and `fromY` are its travel.
function Lever({ x, value, toY, fromY, onChange, svg, bottom = BOTTOM }) {
  const y = toY(value);
  const read = (ev) => {
    const el = svg.current;
    if (!el) return;
    const pt = el.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    onChange(fromY(pt.matrixTransform(el.getScreenCTM().inverse()).y));
  };
  return (
    <g style={{ cursor: 'ns-resize', touchAction: 'none' }}
      onPointerDown={(ev) => { ev.currentTarget.setPointerCapture(ev.pointerId); read(ev); }}
      onPointerMove={(ev) => { if (ev.currentTarget.hasPointerCapture(ev.pointerId)) read(ev); }}>
      <rect x={x - 13} y={TOP - 10} width={26} height={bottom - TOP + 20} fill="transparent" />
      <path d={`M ${x},${TOP} V ${bottom}`} stroke="#000000" strokeWidth={5} strokeLinecap="round" />
      <path d={`M ${x},${y} V ${bottom}`} stroke="#2a2c33" strokeWidth={3} strokeLinecap="round" />
      <rect x={x - 11} y={y - 7.5} width={22} height={15} rx={3.5} fill="#24262c" stroke="#c9ccd4" strokeWidth={1} />
      <path d={`M ${x - 7},${y - 3} h 14 M ${x - 7},${y} h 14 M ${x - 7},${y + 3} h 14`} stroke="#6d7079" strokeWidth={0.8} />
    </g>
  );
}

// A toggle switch: its placard over it, its positions beside the lever's throw. A position's
// name sets it; the switch itself steps to the next.
function Toggle({ x, y, title, opts, value, onSet, onInfo }) {
  const i = Math.max(0, opts.findIndex((opt) => opt.v === value));
  const three = opts.length === 3;
  const at = three ? [-21, 0, 21] : [-20, 20];
  const dy = (three ? [-8, 0, 8] : [-8, 8])[i];
  return (
    <g>
      <Hot x={x - 34} y={y - 39} w={68} h={11} r={2} {...onInfo}>
        <text x={x} y={y - 33} style={PANEL_TEXT}>{title}</text>
      </Hot>
      {opts.map((opt, j) => (
        <g key={opt.label} style={{ cursor: 'pointer' }} onClick={() => onSet(opt.v)}>
          <rect x={x + (three && j === 1 ? 13 : -17)} y={y + at[j] - 5.5} width={three && j === 1 ? 26 : 34} height={11} fill="transparent" />
          <text x={x + (three && j === 1 ? 25 : 0)} y={y + at[j]} style={PANEL_TEXT}>{opt.label}</text>
        </g>
      ))}
      <g style={{ cursor: 'pointer' }} onClick={() => onSet(opts[(i + 1) % opts.length].v)}>
        <circle cx={x} cy={y} r={11} fill="#17181d" stroke="#5b5d66" strokeWidth={1.6} />
        <path d={`M ${x},${y} L ${x},${y + dy}`} stroke="#b9bcc3" strokeWidth={7} strokeLinecap="round" />
        <circle cx={x} cy={y + dy} r={dy === 0 ? 5.5 : 4.6} fill="#f1f2f4" stroke="#8d9098" strokeWidth={0.6} />
      </g>
    </g>
  );
}

// The landing gear handle, as a plain slide: UP at the top of its slot, DN at the foot. A
// click on the slot moves it to the other end; a position's name sets it.
function GearSlide({ x, y, value, onSet, onInfo }) {
  const up = value === 'up';
  const at = y + (up ? -13 : 13);
  return (
    <g>
      <Hot x={x - 34} y={y - 39} w={68} h={11} r={2} {...onInfo}>
        <text x={x} y={y - 33} style={PANEL_TEXT}>LDG GEAR</text>
      </Hot>
      {[['up', 'UP', -13], ['down', 'DN', 13]].map(([v, label, dy]) => (
        <g key={v} style={{ cursor: 'pointer' }} onClick={() => onSet(v)}>
          <rect x={x + 10} y={y + dy - 6} width={22} height={12} fill="transparent" />
          <text x={x + 20} y={y + dy} style={{ ...PANEL_TEXT, fontWeight: value === v ? 700 : 400 }}>{label}</text>
        </g>
      ))}
      <g style={{ cursor: 'pointer' }} onClick={() => onSet(up ? 'down' : 'up')}>
        <rect x={x - 8} y={y - 22} width={16} height={44} rx={8} fill="#000000" stroke="#5b5d66" strokeWidth={1.2} />
        <rect x={x - 6.5} y={at - 7} width={13} height={14} rx={4} fill="#e9eaee" stroke="#8d9098" strokeWidth={0.8}
          style={{ transition: 'y 0.18s ease-out' }} />
      </g>
    </g>
  );
}

// TEST is spring loaded to OFF in the aircraft; the page holds it until OFF is picked.
const AF_OPTS = [{ v: 'arm', label: 'ARM' }, { v: 'off', label: 'OFF' }, { v: 'test', label: 'TEST' }];
const TEST_OPTS = [{ v: true, label: 'TEST' }, { v: false, label: 'OFF' }];
const SYNC_OPTS = [{ v: true, label: 'ON' }, { v: false, label: 'OFF' }];
const SW_X = [352, 418];

// ── Engine gauges, drawn as the cockpit poster draws the aircraft's and as the engine
// diagram does: a darker bowl in the middle of the face, ticks standing out from its rim
// with the figures outside them, a short white wedge of a needle from the hub, and the
// reading in a digit window. Arcs and red marks are NATOPS Figure 4.2-1 (Instrument
// Markings): torque green 400 to 1,315 lb-ft, red at 1,315 and, dotted, 1,520; propeller
// green 1,800 to 2,200 rpm; NG green 51 to 101.5 percent ──
const GR = 31;
const GAUGE_X = { L: 606, R: 690 };
const PLATE = { x: 562, y: 6, w: 172, h: 244 };
const DW = '#f4f4f4', DR = '#e8141c', DG = '#3fe06a', LCD = '#b9d840';
const FACE_FONT = "'Trebuchet MS', Arial, Helvetica, sans-serif";
const range = (a, b, st) => Array.from({ length: Math.floor((b - a) / st) + 1 }, (_, i) => a + i * st);
const GAUGES = {
  trq: { y: 48, max: 2100, div: 100, ticks: range(0, 2100, 100), major: 200, labels: range(0, 2000, 200),
    green: [400, M.TRQ_2200], red: [M.TRQ_2200], dotted: [1520], unit: 'LB-FT X 100', name: 'TRQ', digits: 0 },
  np: { y: 126, max: 2300, div: 100, ticks: range(0, 2300, 100), major: 400, labels: range(0, 2000, 400),
    green: [M.NP_LOW, M.NP_HIGH], red: [M.NP_HIGH], unit: 'RPM X 100', name: 'N', sub: 'P', digits: 0 },
  n1: { y: 204, max: 110, div: 10, ticks: range(0, 110, 5), major: 10, labels: range(0, 110, 10),
    green: [51, M.N1_MAX], red: [M.N1_MAX], unit: '% X 10', name: 'N', sub: 'G', digits: 1 },
};
const gAng = (g, v) => -120 + (Math.max(0, Math.min(g.max, v)) / g.max) * 240;
const gPt = (cx, cy, r, a) => `${(cx + r * Math.sin((a * Math.PI) / 180)).toFixed(2)},${(cy - r * Math.cos((a * Math.PI) / 180)).toFixed(2)}`;
const gArc = (cx, cy, r, a0, a1) => `M ${gPt(cx, cy, r, a0)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${gPt(cx, cy, r, a1)}`;
const R_RIM = GR * 0.6, R_MINOR = GR * 0.69, R_MAJOR = GR * 0.76, R_LABEL = GR * 0.87, R_GREEN = GR * 0.65;
const LCD_W = GR * 0.8, LCD_H = GR * 0.25, LCD_Y = GR * 0.43;
const faceText = (size) => ({ fontFamily: FACE_FONT, fontSize: size, fill: DW, textAnchor: 'middle', dominantBaseline: 'central' });

const gaugeFace = (cx, g) => {
  const cy = g.y;
  return (
    <g>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => (
        <circle key={`${sx}${sy}`} cx={cx + sx * (GR + 2.5)} cy={cy + sy * (GR + 2.5)} r={2.2} fill="#b9c0c7" stroke="#4d535a" strokeWidth={0.6} />
      ))}
      <circle cx={cx} cy={cy} r={GR + 4} fill="#2e3034" stroke="#101113" strokeWidth={0.8} />
      <circle cx={cx} cy={cy} r={GR + 1.6} fill="#1b1c1f" />
      <circle cx={cx} cy={cy} r={GR} fill="#494b4f" />
      {/* The darker bowl: round the scale, closed under the hub by a shallow curve. */}
      <path d={`${gArc(cx, cy, R_RIM, -122, 122)} Q ${cx},${cy + GR * 0.2} ${gPt(cx, cy, R_RIM, -122)} Z`} fill="#333538" />
      <path d={gArc(cx, cy, R_GREEN, gAng(g, g.green[0]), gAng(g, g.green[1]))} fill="none" stroke={DG} strokeWidth={GR * 0.1} />
      {g.ticks.map((v) => {
        const major = v % g.major === 0;
        return <path key={v} d={`M ${gPt(cx, cy, R_RIM, gAng(g, v))} L ${gPt(cx, cy, major ? R_MAJOR : R_MINOR, gAng(g, v))}`} stroke={DW} strokeWidth={major ? 1.1 : 0.7} />;
      })}
      {g.labels.map((v) => {
        const [x, y] = gPt(cx, cy, R_LABEL, gAng(g, v)).split(',');
        return <text key={v} x={x} y={y} style={faceText(5.2)}>{v / g.div}</text>;
      })}
      {g.red.map((v) => {
        const a = gAng(g, v);
        return <path key={v} d={`M ${gPt(cx, cy, R_RIM + 0.6, a - 1.5)} L ${gPt(cx, cy, GR * 0.77, a - 3)} L ${gPt(cx, cy, GR * 0.77, a + 3)} L ${gPt(cx, cy, R_RIM + 0.6, a + 1.5)} Z`} fill={DR} />;
      })}
      {(g.dotted || []).map((v) => (
        <path key={v} d={`M ${gPt(cx, cy, R_RIM + 0.6, gAng(g, v))} L ${gPt(cx, cy, GR * 0.8, gAng(g, v))}`} stroke={DR} strokeWidth={1.6} strokeDasharray="1.5 1" />
      ))}
      <text x={cx} y={cy + GR * 0.33} style={faceText(3)}>{g.unit}</text>
      <rect x={cx - LCD_W / 2} y={cy + LCD_Y} width={LCD_W} height={LCD_H} rx={1.2} fill="#15171a" stroke="#0b0c0d" strokeWidth={0.6} />
      <text x={cx} y={cy + GR * 0.82} style={{ ...faceText(4.9), letterSpacing: '0.04em' }}>
        {g.name}{g.sub && <tspan dy={1.5} style={{ fontSize: 3.6 }}>{g.sub}</tspan>}
      </text>
    </g>
  );
};
const FACES = Object.fromEntries(Object.entries(GAUGES).map(([id, g]) => [id, { L: gaugeFace(GAUGE_X.L, g), R: gaugeFace(GAUGE_X.R, g) }]));

const Needle = ({ cx, g, value }) => (
  <g>
    <path d={`M ${cx},${g.y - GR * 0.62} L ${cx - GR * 0.085},${g.y - GR * 0.2} L ${cx + GR * 0.085},${g.y - GR * 0.2} Z`}
      fill={DW} stroke="#1b1d20" strokeWidth={0.3} transform={`rotate(${gAng(g, value).toFixed(2)} ${cx} ${g.y})`} />
    <circle cx={cx} cy={g.y} r={GR * 0.23} fill="#56595e" stroke="#3a3c40" strokeWidth={0.6} />
    <text x={cx + LCD_W / 2 - 1.6} y={g.y + LCD_Y + LCD_H / 2 + 0.3}
      style={{ fontFamily: "'Consolas', 'Courier New', monospace", fontSize: LCD_H * 0.84, fontWeight: 700, fill: LCD, textAnchor: 'end', dominantBaseline: 'central' }}>
      {value.toFixed(g.digits)}
    </text>
  </g>
);
const GAUGE_INFO = { trq: 'torque', np: 'np', n1: 'n1' };
const gaugeValue = (e, id) => (id === 'trq' ? e.torque : e[id]);

// ── Blade angle view: the blade's section against the plane of rotation, flight to the
// right ──
const BV = { x: 816, y: 124, r: 52 };
const AIRFOIL_K = 72 / 12594.8;
const bvPt = (deg, r) => {
  const a = (deg * Math.PI) / 180;
  return [BV.x + r * Math.sin(a), BV.y - r * Math.cos(a)];
};
// Each mark's angle, its label, and where the label sits from the view's centre.
const BLADE_MARKS = [
  [M.BLADE.feather, 'FEATHER 87°', 66, 12, 'end'], [M.BLADE.lowStop, '15°', 24, -56, 'middle'],
  [M.BLADE.zeroThrust, '-5°', -13, -65, 'end'], [M.BLADE.reverse, '-11°', -19, -53, 'end'],
];
const BLADE_VIEW = (
  <g>
    <path d={`M ${BV.x},${BV.y - BV.r + 4} V ${BV.y + BV.r - 2}`} stroke={C.muted} strokeWidth={0.8} strokeDasharray="4 3" />
    {BLADE_MARKS.map(([deg, label, dx, dy, anchor]) => {
      const [x1, y1] = bvPt(deg, BV.r - 6);
      const [x2, y2] = bvPt(deg, BV.r);
      return (
        <g key={deg}>
          <path d={`M ${x1.toFixed(1)},${y1.toFixed(1)} L ${x2.toFixed(1)},${y2.toFixed(1)}`} stroke={C.text} strokeWidth={1.1} />
          <text x={BV.x + dx} y={BV.y + dy} style={{ ...T.mini, fill: C.text, textAnchor: anchor }}>{label}</text>
        </g>
      );
    })}
  </g>
);

// ── The propeller, in figure coordinates ──
// The blade shanks as the figure cuts them off, top and bottom.
const BLADE_UP = 'M 1288,395 Q 1300,300 1296,176 L 1346,186 Q 1340,300 1354,395 Z';
const BLADE_UP_TWIST = 'M 1322,395 Q 1314,290 1336,184';
const BLADE_DN = 'M 1288,840 Q 1300,935 1296,1059 L 1346,1049 Q 1340,935 1354,840 Z';
const BLADE_DN_TWIST = 'M 1322,840 Q 1314,945 1336,1051';
// How far the servo piston travels from feather to full reverse.
const SERVO_TRAVEL = 70;
const servoDx = (blade) => ((M.BLADE.feather - blade) / (M.BLADE.feather - M.BLADE.reverse)) * SERVO_TRAVEL;

// The feedback ring is carried forward with the servo piston over the last of its travel,
// from this blade angle down (the drawing's own; no publication gives it).
const RING_FROM = 25;
const ringOf = (blade) => servoDx(Math.min(blade, RING_FROM)) - servoDx(RING_FROM);
const RING_STOP = ringOf(M.BLADE.lowStop);

// The two-engine strip, drawn this far below where it is written.
const STRIP_DY = 54;
const STRIP_Y = 622;
const AF_ROW = { L: 668, R: 744 };
const SYNC = { L: 528, R: 846, y: 700 };

const rpm = (n) => Math.round(n).toLocaleString('en-US');

const caption = (s, k, g, o) => {
  if (g.mode === 'stopped') return 'NO OIL PRESSURE: FEATHERED BY THE SPRINGS';
  if (g.mode === 'feather') {
    if (o.dump === 'autofeather') return 'AUTOFEATHER SOLENOID OPEN: FEATHERING';
    if (s.fault && s.fault.id === 'govFeather' && s.fault.side === k) return 'PRIMARY GOVERNOR FAILED: FEATHERING';
    return 'PROP LEVER AT FEATHER: OIL DUMPED';
  }
  if (g.mode === 'beta') return 'BETA VALVE: POWER LEVER SETS THE BLADE ANGLE';
  if (g.mode === 'topping') return `FUEL TOPPING GOVERNOR: ${rpm(M.REVERSE_MAX_RPM)} RPM IN REVERSE`;
  if (g.mode === 'primary') return `PRIMARY GOVERNOR HOLDING ${rpm(g.np)} RPM`;
  if (g.mode === 'overspeed') return `OVERSPEED GOVERNOR HOLDING ${rpm(g.np)} RPM`;
  if (M.windmilling(s, k)) return 'WINDMILLING ON THE LOW PITCH STOP';
  return 'ON THE LOW PITCH STOP: BELOW THE RPM SET';
};


function T44CPropDiagram() {
  const [s, setS] = useState(() => M.initial(Math.random));
  // The propeller drawn: the left, until a sim fault picks the other.
  const [SIDE, setSide] = useState('L');
  const [linked, setLinked] = useState(true);  // each pair of levers moves together
  const [infoKey, setInfoKey] = useState(null);
  const closeInfo = useCallback(() => setInfoKey(null), []);
  const svg = useRef(null);
  const [view, setView] = useState(null);
  const [hover, setHover] = useState(null);
  const goalRef = useRef(null);
  const set = (control, value, k) => setS((p) => M.press(p, control, value, k));
  const lever = (control, value, k) => setS((p) => (linked
    ? M.SIDES.reduce((q, side) => M.press(q, control, value, side), p)
    : M.press(p, control, value, k)));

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
      setS((p) => M.step(p, dt));
      setView((was) => glide(was, goalRef.current, dt));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const e = s[SIDE];
  const g = M.govern(s, SIDE);
  const o = M.oil(s, SIDE);
  const lit = M.lights(s);
  const set_ = M.setpoint(s, SIDE);
  const osg = M.overspeedLimit(s);
  const fault = (id) => !!s.fault && s.fault.id === id && s.fault.side === SIDE;
  const linkageOut = fault('linkage');

  const toProp = o.pressure && o.moving < 0;                 // oil going out to the servo
  const fromProp = o.pressure && o.moving > 0;               // oil coming back from it
  const inServo = o.pressure && e.blade < M.BLADE.feather - 1;
  const moving = toProp || fromProp;
  const osgDump = o.dump === 'overspeed' || o.dump === 'autofeather';
  const onStop = g.mode === 'lowpitch' || g.mode === 'beta' || g.mode === 'topping';
  const topping = g.mode === 'topping';
  // The primary governor's pilot valve: up to dump, level to hold, down to send oil on.
  const pValve = o.dump === 'primary' ? -1 : (g.mode === 'primary' && o.moving === 0) || !o.pressure ? 0 : 1;
  // Pump oil is passing the primary governor: out to the servo, or out of an open dump.
  const feeding = pValve === 1 && (toProp || osgDump);

  // The primary governor's upper spring seat: pressed down for a higher rpm, lifted clear
  // at FEATHER.
  const leverAt = linkageOut ? (s.fault.hold - M.NP_LOW) / (M.NP_HIGH - M.NP_LOW) : e.prop;
  const dx = servoDx(e.blade);

  // Where each moving part is headed; the drawing glides there. Flyweights stand out by the
  // rpm against what their governor is set for.
  const flyTo = (limit) => FLY_MAX * Math.max(-1, Math.min(1, (e.np / limit - 1) / 0.04));
  const goal = {
    pv: pValve * VALVE_TRAVEL,
    ov: o.dump === 'overspeed' ? -VALVE_TRAVEL : 0,
    fp: flyTo(set_),
    fo: flyTo(osg),
    seat: leverAt === M.FEATHER ? 368 : 384 + 22 * Math.max(0, Math.min(1, leverAt)),
    rs: s.govTest ? 1 : 0,                       // reset solenoid valve
    rp: s.govTest && inServo ? 1 : 0,            // reset piston
    af: e.dump ? 1 : 0,                          // autofeather solenoid valve
    // The cam box's end of the reversing lever: aft of IDLE it draws the beta valve open
    // until the ring has gone forward to the angle asked for.
    cam: g.mode === 'beta' || g.mode === 'topping' ? RING_STOP - ringOf(g.blade) : 0,
  };
  goalRef.current = goal;
  const vw = view || goal;
  const seat = vw.seat;
  // The reset piston's lift, which takes the overspeed governor's spring seat up with it.
  const lift = 14 * vw.rp;
  // The reversing lever: the cam box has one end, the feedback ring the other, and the
  // beta valve rides between. The valve's land goes its whole way for a small part of the lever's, so it
  // stands clear of the port on one side or the other, or squarely over it.
  const ring = ringOf(e.blade);
  const beta = (vw.cam + ring) / 2;
  const land = 1070 + Math.max(-24, Math.min(24, (beta - RING_STOP / 2) * 14));
  const betaDrain = fromProp && !o.dump;                     // oil leaving by the beta valve

  const info = infoKey && T44C_PROP_INFO[infoKey];
  // A part's click target: its name floats over it under the pointer, and a click opens its
  // note if it has one.
  const part = (k) => ({
    onClick: () => { if (T44C_PROP_INFO[k].items) setInfoKey(k); },
    onMouseEnter: (ev) => {
      const el = svg.current;
      if (!el) return;
      const box = ev.currentTarget.getBoundingClientRect();
      const pt = el.createSVGPoint();
      pt.x = box.left + box.width / 2; pt.y = box.top;
      const at = pt.matrixTransform(el.getScreenCTM().inverse());
      setHover({ title: T44C_PROP_INFO[k].title, x: at.x, y: at.y - 8 });
    },
    onMouseLeave: () => setHover(null),
  });

  // A sim fault takes either propeller by chance, and the drawing goes to the one it took.
  // Its button stays lit whichever propeller is then drawn, and a second press clears it.
  // A button with two faults (the primary governor fails to overspeed or to feather) takes
  // one of them by chance too.
  const sim = (ids, label, kind, col, row) => {
    const on = !!s.fault && ids.includes(s.fault.id);
    return {
      active: on, label, kind, col, row,
      onClick: () => {
        const k = on ? s.fault.side : M.SIDES[Math.random() < 0.5 ? 0 : 1];
        const id = on ? s.fault.id : ids[Math.floor(Math.random() * ids.length)];
        if (!on) setSide(k);
        setS((p) => M.setFault(p, id, k));
      },
    };
  };

  const afLive = s.autofeather === 'test' || (s.autofeather === 'arm' && M.SIDES.every((k) => s[k].pwr >= M.AF_LEVER));
  const dumpColor = (on) => (on ? C.dumpLine : C.stroke);

  return (
    <DiagramShell
      keyframes={KEYFRAMES}
      attribution={null}
      tabLabels={{ eicas: 'Annunciators' }}
      briefing={{
        verbatim: T44C_PROP_VERBATIM, numbers: T44C_PROP_NUMBERS, eicas: T44C_PROP_ANNUNCIATORS, eps: T44C_PROP_EPS,
        sortMemoryFirst: true, conditionalSteps: true, valueMinWidth: 130,
      }}
      sims={[
        sim(['govOverspeed', 'govFeather'], 'Primary Gov Failure', 'warn', 1, 1),
        sim(['linkage'], 'Prop Linkage Failure', 'caution', 2, 1),
        sim(['engineFail'], 'Engine Failure', 'warn', 1, 2),
        sim(['noFeather'], 'Prop Fails to Feather', 'warn', 2, 2),
      ]}
    >
      {({ openBriefing }) => (<>
        {info && <InfoModal {...info} onClose={closeInfo} theme={C} />}

        <svg ref={svg} viewBox="0 0 900 856" width="100%" style={{ display: 'block' }}>

          {/* ═══ CONTROL QUADRANT AND SWITCHES ═══ */}
          <rect x={PANEL.x} y={PANEL.y} width={PANEL.w} height={PANEL.h} rx={8} fill="#0e1016" stroke="#2c2e38" strokeWidth={2} />
          {QUADRANT}
          {[['pwr', 'POWER', 'powerlever'], ['prop', 'PROP', 'proplever'], ['cond', 'CONDITION', 'condlever']].map(([id, title, key]) => {
            const mid = (LEVER_X[id].L + LEVER_X[id].R) / 2;
            return (
              <Hot key={id} x={mid - 30} y={14} w={60} h={24} r={2} {...part(key)}>
                <text x={mid} y={21} style={{ ...PANEL_TEXT, fontSize: 9 }}>{title}</text>
                <text x={LEVER_X[id].L} y={33} style={PANEL_TEXT}>L</text>
                <text x={LEVER_X[id].R} y={33} style={PANEL_TEXT}>R</text>
              </Hot>
            );
          })}
          {M.SIDES.map((k) => (
            <g key={k}>
              <Lever svg={svg} x={LEVER_X.pwr[k]} value={s[k].pwr} toY={pwrY} fromY={pwrAt} bottom={PWR_BOTTOM} onChange={(x) => lever('pwr', x, k)} />
              <Lever svg={svg} x={LEVER_X.prop[k]} value={s[k].prop} toY={propY} fromY={propAt} onChange={(x) => lever('prop', x, k)} />
              <Lever svg={svg} x={LEVER_X.cond[k]} value={s[k].cond} toY={condY} fromY={condAt} onChange={(x) => lever('cond', x, k)} />
            </g>
          ))}
          {/* Whether a pair of levers moves as one. */}
          <g style={{ cursor: 'pointer' }} onClick={() => setLinked((x) => !x)} role="button" aria-pressed={linked}>
            <rect x={160} y={224} width={98} height={18} rx={3} fill={linked ? '#e9eaee' : '#17181d'} stroke="#5b5d66" strokeWidth={1.2} />
            <text x={209} y={233.4} style={{ ...PANEL_TEXT, fontSize: 8.2, fontWeight: 700, fill: linked ? '#101116' : PANEL_INK }}>
              {linked ? 'LEVERS LINKED' : 'LEVERS SPLIT'}
            </text>
          </g>

          <Toggle x={SW_X[0]} y={72} title="AUTO FEATHER" opts={AF_OPTS} value={s.autofeather}
            onSet={(x) => set('autofeather', x)} onInfo={part('afswitch')} />
          <GearSlide x={SW_X[1]} y={72} value={s.gear} onSet={(x) => set('gear', x)} onInfo={part('gear')} />
          <Toggle x={SW_X[0]} y={186} title="PROP GOV TEST" opts={TEST_OPTS} value={s.govTest}
            onSet={(x) => set('govTest', x)} onInfo={part('govtest')} />
          <Toggle x={SW_X[1]} y={186} title="PROP SYNC" opts={SYNC_OPTS} value={s.propSync}
            onSet={(x) => set('propSync', x)} onInfo={part('syncswitch')} />

          {/* ═══ ANNUNCIATORS (each wire enters level with its light) ═══ */}
          {[
            [14, ['LH AUTOFEATHER', 'ARMED'], 'advisory', lit.autofeatherL],
            [46, ['RH AUTOFEATHER', 'ARMED'], 'advisory', lit.autofeatherR],
            [78, ['PROP SYNC', 'ON'], 'caution', lit.propSync],
            [110, ['PROP REV', 'NOT READY'], 'caution', lit.revNotReady],
          ].map(([y, lines, kind, on]) => (
            <g key={y}>
              <El live={on} d={`M ${PANEL.x + PANEL.w},${y + ANN_H / 2} H ${ANN_X}`} />
              <Hot x={ANN_X} y={y} w={ANN_W} h={ANN_H} r={2} onClick={() => openBriefing('eicas')}>
                <Ann x={ANN_X} y={y} lines={lines} kind={kind} on={on} />
              </Hot>
            </g>
          ))}

          {/* Which propeller the schematic draws. */}
          {M.SIDES.map((k, i) => (
            <g key={k} style={{ cursor: 'pointer' }} onClick={() => setSide(k)} role="button" aria-pressed={SIDE === k}>
              <rect x={ANN_X + 6 + i * 46} y={180} width={40} height={22} rx={3} fill={SIDE === k ? C.accent : C.box}
                stroke={SIDE === k ? C.accentInk : C.stroke} strokeWidth={1.2} />
              <text x={ANN_X + 26 + i * 46} y={191.5} style={{ ...T.h, fill: SIDE === k ? C.onAccent || '#ffffff' : C.text }}>{k}</text>
            </g>
          ))}

          {/* ═══ ENGINE GAUGES ═══ */}
          <rect x={PLATE.x} y={PLATE.y} width={PLATE.w} height={PLATE.h} rx={4} fill="#8d96a1" stroke="#5d656e" strokeWidth={1.2} />
          {Object.entries(GAUGES).map(([id, gauge]) => M.SIDES.map((k) => (
            <Hot key={id + k} cx={GAUGE_X[k]} cy={gauge.y} rc={GR + 4} out={1} {...part(GAUGE_INFO[id])}>
              {FACES[id][k]}
              <Needle cx={GAUGE_X[k]} g={gauge} value={gaugeValue(s[k], id)} />
            </Hot>
          )))}

          {/* ═══ BLADE ANGLE ═══ */}
          <Hot x={742} y={46} w={148} h={164} r={3} {...part('lowstop')}>
            <rect x={742} y={46} width={148} height={164} rx={3} fill="none" stroke={C.frame} strokeWidth={1} />
            {BLADE_VIEW}
            <polygon points={BLADE_AIRFOIL} fill={C.boxAlt} stroke={C.text} strokeWidth={1.2 / AIRFOIL_K} strokeLinejoin="round"
              transform={`translate(${BV.x} ${BV.y}) rotate(${(e.blade - 90).toFixed(1)}) scale(${-AIRFOIL_K} ${AIRFOIL_K}) translate(-6356.6 339.4)`} />
            <circle cx={BV.x} cy={BV.y} r={1.8} fill={C.text} />
            <text x={BV.x} y={190} style={T.sym}>{SIDE === 'L' ? 'LEFT BLADE ANGLE' : 'RIGHT BLADE ANGLE'}</text>
            <text x={BV.x} y={201} style={{ ...T.h, fill: C.accentInk }}>{`${Math.round(e.blade)}°`}</text>
          </Hot>
          <text x={BV.x} y={36} style={T.mini}>PLANE OF ROTATION</text>

          {/* ═══ LINKS FROM THE COCKPIT ═══ */}
          {/* Prop lever to the propeller control. */}
          <Mech d={`M ${(LEVER_X.prop.L + LEVER_X.prop.R) / 2},${PANEL.y + PANEL.h} V 271 H ${fx(262)} V ${fy(312)}`} />
          {linkageOut && (
            <path d={`M ${fx(262) - 7},${fy(262)} l 14,14 M ${fx(262) + 7},${fy(262)} l -14,14`} stroke={C.warningText} strokeWidth={2.6} strokeLinecap="round" />
          )}
          {/* Power lever to the cam box. */}
          <Mech d={`M ${(LEVER_X.pwr.L + LEVER_X.pwr.R) / 2},${PANEL.y + PANEL.h} V 259 H ${fx(985)} V ${fy(250)}`} />
          {/* Cam box down to the reversing lever. */}
          <Mech d={`M ${fx(985)},${fy(300)} V ${fy(736)} L ${fx(985 + vw.cam)},${fy(750)}`} />
          {/* PROP GOV TEST switch to the reset solenoid. */}
          <El live={s.govTest} d={`M ${SW_X[0]},${PANEL.y + PANEL.h} V 265 H ${fx(635)} V ${fy(418)}`} />

          {/* ═══ OIL ═══ */}
          {/* Supply: what the system uses comes up from below; the pump's own loop is above. */}
          <F v="supply" on={o.pressure} anim={feeding} d="M 185,872 V 712" />
          <F v="supply" on={o.pressure} anim d="M 185,712 V 548 H 245" />
          <F v="press" on={o.pressure} anim d="M 285,548 H 318" />
          <F v="press" on={o.pressure} anim={feeding} d="M 318,548 H 355" />
          {/* Relief valve: what the governor does not pass goes back to the pump's supply. */}
          <F v="press" on={o.pressure} anim={!feeding} d="M 318,548 V 712 H 288" />
          <F v="supply" on={o.pressure} anim={!feeding} d="M 220,712 H 185" />
          {/* Primary governor to the propeller, round under both governors. */}
          <F v="press" on={inServo} anim={feeding || o.dump === 'primary'} rev={o.dump === 'primary'} d="M 455,575 H 625" />
          <F v="press" on={inServo} anim={toProp || (fromProp && !!o.dump)} rev={fromProp} d="M 625,575 V 970 H 1110 V 875" />
          <F v="press" on={inServo} anim={moving} rev={fromProp} d="M 1070,795 V 617 H 1285" />
          {/* The branch to the overspeed governor, which stands shut on it. */}
          <F v="press" on={inServo} anim={osgDump} d="M 625,575 H 708" />
          <F v="press" on={inServo} anim={o.dump === 'overspeed'} d="M 708,575 H 770" />
          {/* Up to the reset solenoid, and through it under the reset piston. */}
          <F v="press" on={inServo} d="M 668,575 V 462" />
          <F v="press" on={inServo && vw.rs > 0.5} anim={vw.rp > 0 && vw.rp < 1} d="M 668,418 V 328 H 740" />
          {/* Down to the autofeather solenoid, and through it into the overspeed governor's dump. */}
          <F v="press" on={inServo} anim={o.dump === 'autofeather'} d="M 708,575 V 616" />
          <F v="dump" on={o.dump === 'autofeather'} anim d="M 708,660 V 692 H 770" />
          {/* Oil dumps. */}
          <F v="dump" on={o.dump === 'primary'} anim d="M 378,712 Q 338,712 335,760 V 900 M 432,712 Q 477,712 480,760 V 900" />
          <F v="dump" on={osgDump} anim d="M 793,712 Q 748,712 745,760 V 900 M 847,712 Q 902,712 905,760 V 900" />
          <Head x={335} y={900} color={dumpColor(o.dump === 'primary')} />
          <Head x={480} y={900} color={dumpColor(o.dump === 'primary')} />
          <Head x={745} y={900} color={dumpColor(osgDump)} />
          <Head x={905} y={900} color={dumpColor(osgDump)} />
          <Head x={185} y={878} dir={-1} color={o.pressure ? C.supplyLine : C.stroke} />
          <Hot {...hot(140, 850, 230, 990)} {...part('oilsupply')} />

          {/* ═══ GOVERNOR PUMP AND RELIEF VALVE ═══ */}
          <Hot {...hot(243, 508, 287, 588)} {...part('pump')}>
            <circle cx={fx(265)} cy={fy(530)} r={K * 17.5} fill={C.box} stroke={o.pressure ? C.accentInk : C.text} strokeWidth={1.3} />
            <circle cx={fx(265)} cy={fy(566)} r={K * 17.5} fill={C.box} stroke={o.pressure ? C.accentInk : C.text} strokeWidth={1.3} />
          </Hot>
          <Hot {...hot(220, 695, 288, 729)} {...part('relief')}>
            <rect {...fr(220, 695, 288, 729)} fill={C.box} stroke={C.text} strokeWidth={1.1} />
            <path d={fp('M 274,712 H 240')} stroke={C.text} strokeWidth={2.4} />
            <path d={`M ${fx(232)},${fy(712)} l 6,-4 v 8 Z`} fill={C.text} />
          </Hot>

          {/* ═══ PRIMARY GOVERNOR ═══ */}
          <Hot {...hot(355, 524, 455, 800)} {...part('primary')}>
            <Governor ax={405} dy={vw.pv} lit={g.mode === 'primary'} pressure={o.pressure} dumping={o.dump === 'primary'} />
          </Hot>
          <Hot {...hot(366, 736, 444, 770)} {...part('pilotvalve')} />
          <Hot {...hot(383, 800, 427, 842)} {...part('spline')} />
          <Hot {...hot(289, 436, 521, 506)} {...part('flyweights')}>
            <path d={fp('M 352,455 H 458')} stroke={C.text} strokeWidth={2.6} />
            <Flyweights ax={405} turn={vw.fp} />
          </Hot>
          <Hot {...hot(366, seat - 4, 444, 454)} {...part('speeder')}>
            <path d={coil(405, seat + 4, 26, 451, 38)} fill="none" stroke={C.text} strokeWidth={1.3} strokeLinejoin="round" />
            <path d={fp(`M 352,${seat} H 458`)} stroke={C.text} strokeWidth={2.6} />
          </Hot>
          {/* The propeller control: its lever, and the cam on the spring seat. */}
          <Hot {...hot(246, 304, 306, 372)} {...part('control')}>
            <path d={fp('M 262,320 L 290,355')} stroke={C.text} strokeWidth={2.2} strokeLinecap="round" />
            <circle cx={fx(262)} cy={fy(320)} r={3} fill={C.box} stroke={C.text} strokeWidth={1.2} />
            <circle cx={fx(290)} cy={fy(355)} r={3.6} fill={C.box} stroke={C.text} strokeWidth={1.2} />
          </Hot>
          <path d={fp(`M 302,357 L 384,${seat - 22}`)} stroke={C.text} strokeWidth={1} strokeDasharray="4 3" />
          <Hot {...hot(380, seat - 44, 440, seat - 2)} {...part('control')}>
            <ellipse cx={fx(410)} cy={fy(seat - 22)} rx={K * 28} ry={K * 18} fill={C.box} stroke={C.text} strokeWidth={1.3}
              transform={`rotate(-22 ${fx(410)} ${fy(seat - 22)})`} />
          </Hot>
          <Hot {...hot(312, 700, 500, 930)} {...part('oildump')} />
          {/* The pneumatic section, and its air line to the fuel control unit. */}
          <path d={fp('M 455,552 H 500 V 596')} fill="none" stroke={topping ? C.cautionText : C.text} strokeWidth={1} />
          <Hot x={fx(500) - 15} y={fy(596)} w={30} h={15} r={2} {...part('topping')}>
            <Box x={fx(500) - 15} y={fy(596)} w={30} h={15} lines={['PNEU', 'SECT']} on={topping} size={5.2} />
          </Hot>

          {/* ═══ OVERSPEED GOVERNOR ═══ */}
          {/* Its head: the reset piston and spring under the rpm adjustment. */}
          <Hot {...hot(740, 195, 895, 350)} {...part('rpmadjust')}>
            <rect {...fr(740, 195, 895, 350)} fill={C.box} stroke={C.text} strokeWidth={1.3} />
            {vw.rp > 0.02 && <rect {...fr(744, 310 - lift, 891, 346)} fill={C.pressLine} opacity={0.55} />}
            <rect {...fr(758, 216, 882, 232)} fill={C.boxAlt} stroke={C.text} strokeWidth={0.9} />
            <path d={coil(820, 234, 30, 296 - lift, 30, 4)} fill="none" stroke={C.text} strokeWidth={1.2} strokeLinejoin="round" />
            <rect {...fr(748, 296 - lift, 887, 310 - lift)} fill={C.boxAlt} stroke={C.text} strokeWidth={0.9} />
            <path d={fp('M 820,195 V 166 M 804,166 H 836')} stroke={C.text} strokeWidth={1.6} />
          </Hot>
          {/* The reset piston's stem, down to the speeder spring's seat. */}
          <rect {...fr(812, 204 - lift, 828, 387 - lift)} fill={C.box} stroke={C.text} strokeWidth={0.9} />
          <Hot {...hot(770, 524, 870, 800)} {...part('overspeed')}>
            <Governor ax={820} dy={vw.ov} lit={g.mode === 'overspeed'} dumping={osgDump} />
          </Hot>
          <Hot {...hot(783, 800, 857, 842)} {...part('spline')} />
          <Hot {...hot(704, 436, 936, 506)} {...part('flyweights')}>
            <path d={fp('M 767,455 H 873')} stroke={C.text} strokeWidth={2.6} />
            <Flyweights ax={820} turn={vw.fo} />
          </Hot>
          <Hot {...hot(781, 384, 859, 454)} {...part('speeder')}>
            <path d={coil(820, 391 - lift, 26, 451, 38)} fill="none" stroke={C.text} strokeWidth={1.3} strokeLinejoin="round" />
            <path d={fp(`M 767,${387 - lift} H 873`)} stroke={C.text} strokeWidth={2.6} />
          </Hot>
          <Hot {...hot(624, 416, 692, 464)} {...part('reset')}><Solenoid x={668} y={440} on={s.govTest} open={vw.rs} /></Hot>
          <Hot {...hot(664, 614, 732, 662)} {...part('dumpvalve')}><Solenoid x={708} y={638} on={e.dump} open={vw.af} /></Hot>
          <Hot {...hot(722, 700, 928, 930)} {...part('oildump')} />

          {/* ═══ BETA VALVE, REVERSING LEVER AND CAM BOX (after the handout's Figure 4-4) ═══ */}
          {/* The beta valve, worked as a pilot valve is: its land stands under the line to the
              propeller, governor oil on one side of it and the drain on the other. Drawn back
              by the lever it lets governor oil up; pulled forward by the ring it shuts the
              line, and further on lets the propeller's oil out to the drain. */}
          <F v="dump" on={betaDrain} anim d="M 1030,875 V 889" />
          <Head x={1030} y={889} color={dumpColor(betaDrain)} />
          <Hot {...hot(1010, 795, 1130, 875)} {...part('betavalve')}>
            <rect {...fr(1010, 795, 1130, 875)} fill={C.metal} stroke={onStop ? C.accentInk : C.text} strokeWidth={onStop ? 2.2 : 1.3} />
            {inServo && <rect {...fr(land + 8, 797, 1128, 873)} fill={C.pressLine} opacity={0.55} />}
            {betaDrain && <rect {...fr(1012, 797, land - 8, 873)} fill={C.dumpTint} />}
            <rect {...fr(land - 8, 796, land + 8, 874)} fill={C.text} />
          </Hot>
          <path d={fp(`M ${985 + beta},835 H ${land - 8}`)} stroke={C.text} strokeWidth={1.6} />
          <Hot {...hot(962, 742, 1012, 928)} {...part('betavalve')}>
            <path d={fp(`M ${985 + vw.cam},750 L ${985 + ring},920`)} stroke={C.text} strokeWidth={2.6} strokeLinecap="round" />
            {[[vw.cam, 750], [beta, 835], [ring, 920]].map(([off, y]) => (
              <circle key={y} cx={fx(985 + off)} cy={fy(y)} r={2.6} fill={C.box} stroke={C.text} strokeWidth={1} />
            ))}
          </Hot>
          {/* The feedback ring behind the propeller, and its rod back to the lever. */}
          <path d={fp(`M ${985 + ring},920 H ${1200 + ring} V 782`)} fill="none" stroke={C.text} strokeWidth={1.4} />
          <Hot {...hot(1193, 452, 1235, 783)} {...part('betavalve')}>
            <rect {...fr(1195 + ring, 452, 1205 + ring, 783)} fill={C.boxAlt} stroke={C.text} strokeWidth={1} />
          </Hot>
          <Hot {...hot(935, 250, 1035, 300)} {...part('cambox')}>
            <Box x={fx(935)} y={fy(250)} w={K * 100} h={K * 50} lines={['CAM BOX']} on={e.pwr < 0} size={6} />
          </Hot>

          {/* ═══ PROPELLER ═══ */}
          {/* Oil in the hub. */}
          <path d={fp('M 1285,540 H 1640 V 695 H 1285 Z')} fill={inServo ? C.oil : 'none'} />
          {/* Shaft, mounting flange and hub. */}
          <path d={fp('M 1055,540 H 1640 M 1055,695 H 1640 M 1285,540 V 600 M 1285,635 V 695')} fill="none" stroke={C.text} strokeWidth={1.3} />
          <path d={fp('M 1125,540 V 468 H 1155 V 500 Q 1160,540 1200,540 M 1125,695 V 767 H 1155 V 735 Q 1160,695 1200,695')}
            fill="none" stroke={C.text} strokeWidth={1.3} strokeLinejoin="round" />
          {/* Oil in and out of the shaft. */}
          <path d={`M ${fx(1150)},${fy(617)} l 7,-5.5 v 11 Z`} fill={fromProp ? C.pressLine : C.stroke} />
          <path d={`M ${fx(1235)},${fy(617)} l -7,-5.5 v 11 Z`} fill={toProp ? C.pressLine : C.stroke} />
          {/* Blades in their clamps. */}
          <Hot d={fp(`${BLADE_UP} ${BLADE_DN}`)} {...part('blades')}>
            <path d={fp(BLADE_UP)} fill={C.boxAlt} stroke={C.text} strokeWidth={1.3} strokeLinejoin="round" />
            <path d={fp(BLADE_DN)} fill={C.boxAlt} stroke={C.text} strokeWidth={1.3} strokeLinejoin="round" />
            <path d={fp(`${BLADE_UP_TWIST} ${BLADE_DN_TWIST}`)} fill="none" stroke={C.text} strokeWidth={0.8} />
          </Hot>
          <rect {...fr(1274, 465, 1352, 540)} fill={C.metal} stroke={C.text} strokeWidth={1.1} />
          <rect {...fr(1274, 695, 1352, 770)} fill={C.metal} stroke={C.text} strokeWidth={1.1} />
          <rect {...fr(1250, 395, 1380, 465)} fill={C.metal} stroke={C.text} strokeWidth={1.3} />
          <rect {...fr(1250, 770, 1380, 840)} fill={C.metal} stroke={C.text} strokeWidth={1.3} />
          <Hot {...hot(1350, 416, 1444, 440)} {...part('counterweight')}>
            <rect {...fr(1350, 418, 1432, 438)} fill={C.boxAlt} stroke={C.text} strokeWidth={1.1} />
            <rect {...fr(1432, 421, 1443, 435)} fill={C.boxAlt} stroke={C.text} strokeWidth={1} />
          </Hot>
          <rect {...fr(1350, 797, 1432, 817)} fill={C.boxAlt} stroke={C.text} strokeWidth={1.1} />
          <rect {...fr(1432, 800, 1443, 814)} fill={C.boxAlt} stroke={C.text} strokeWidth={1} />
          {/* The fixed cylinder's end, and the seal the servo piston slides on. */}
          <path d={fp('M 1640,540 V 598 M 1640,637 V 695')} stroke={C.text} strokeWidth={1.6} />
          <Hot {...hot(1628, 522, 1652, 713)} {...part('seal')}>
            <rect {...fr(1630, 524, 1650, 540)} fill={C.text} />
            <rect {...fr(1630, 695, 1650, 711)} fill={C.text} />
          </Hot>
          {/* Oil behind the servo piston. */}
          <path d={fp(`M 1640,512 H ${1700 + dx} L ${1794 + dx},559 V 676 L ${1700 + dx},723 H 1640 Z`)} fill={inServo ? C.oil : 'none'} />
          {/* The feathering spring, between the piston's rod plate and the cylinder's end. */}
          <Hot {...hot(1440 + dx, 556, 1638, 680)} {...part('spring')}>
            <path d={coilH(1440 + dx, 1636, 617.5, 52)} fill="none" stroke={C.text} strokeWidth={1.2} strokeLinejoin="round" />
          </Hot>
          <rect {...fr(1424 + dx, 553, 1438 + dx, 682)} fill={C.boxAlt} stroke={C.text} strokeWidth={1} />
          <rect {...fr(1438 + dx, 601, 1800 + dx, 634)} fill={C.box} stroke={C.text} strokeWidth={1} />
          {/* The servo piston: the dome that slides forward over the cylinder. */}
          <Hot d={fp(`M 1520,505 H ${1700 + dx} L ${1800 + dx},555 V 680 L ${1700 + dx},730 H 1520 Z`)} {...part('servo')}>
            <path d={fp(`M ${1520 + dx},505 H ${1700 + dx} L ${1800 + dx},555 V 680 L ${1700 + dx},730 H ${1520 + dx}`)}
              fill="none" stroke={C.text} strokeWidth={1.8} strokeLinejoin="round" />
            <rect {...fr(1800 + dx, 592, 1813 + dx, 643)} fill={C.boxAlt} stroke={C.text} strokeWidth={1} />
          </Hot>
          {/* Pitch change linkage, clamp to piston, top and bottom. */}
          <Hot {...hot(1380, 462, 1590 + dx, 506)} {...part('linkage')}>
            <path d={fp(`M 1366,465 V 478 H ${1470 + dx * 0.7} L ${1522 + dx},496 H ${1572 + dx}`)} fill="none" stroke={C.text} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={fx(1572 + dx)} cy={fy(496)} r={2.4} fill={C.box} stroke={C.text} strokeWidth={1} />
          </Hot>
          <path d={fp(`M 1366,770 V 757 H ${1470 + dx * 0.7} L ${1522 + dx},739 H ${1572 + dx}`)} fill="none" stroke={C.text} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={fx(1572 + dx)} cy={fy(739)} r={2.4} fill={C.box} stroke={C.text} strokeWidth={1} />
          <path d={`M ${fx(1840)},${fy(860)} l 9,6 l -9,6 Z M ${fx(1545)},${fy(950)} l -9,6 l 9,6 Z`} fill={C.text} />

          {/* ═══ LABELS ═══ */}
          <Lbl x={24} y={284} lines={['RESET SOLENOID FOR', 'GOVERNOR TEST FUNCTION']} anchor="start" size={6.6} lh={7.8} />
          <Ldr d={`M 118,290 H 262 V ${fy(440)} H ${fx(626)}`} />
          <Lbl x={24} y={308} lines="PRIMARY PROPELLER GOVERNOR" anchor="start" size={6.6} />
          <Ldr d={`M 136,306 H ${fx(552)} V ${fy(556)} H ${fx(457)}`} />
          <Lbl x={24} y={330} lines={['PROPELLER', 'CONTROL']} anchor="start" size={6.6} lh={7.8} />
          <Ldr d={`M 62,336 H ${fx(250)}`} />
          <Lbl x={24} y={358} lines="SPEEDER SPRING" anchor="start" size={6.6} />
          <Ldr d={`M 84,357 L ${fx(378)},${fy(424)}`} />
          <Lbl x={24} y={378} lines="FLYWEIGHT" anchor="start" size={6.6} />
          <Ldr d={`M 64,377 L ${fx(292)},${fy(440)}`} />
          <Lbl x={24} y={400} lines={['GOVERNOR', 'PUMP', '(375-400 PSI)']} anchor="start" size={6.6} lh={7.8} />
          <Ldr d={`M 76,414 L ${fx(246)},${fy(520)}`} />
          <Lbl x={fx(185)} y={fy(930)} lines={['ENGINE', 'OIL SUPPLY']} size={6.6} lh={7.8} />
          <Lbl x={fx(300)} y={654} lines={['RELIEF', 'VALVE']} anchor="start" size={6.6} lh={7.8} />
          <Ldr d={`M ${fx(296)},652 H ${fx(254)} V ${fy(731)}`} />
          <Lbl x={fx(362)} y={fy(868)} lines={['DRIVE', 'SPLINE']} anchor="start" size={6.2} lh={7.2} />
          <Lbl x={fx(405)} y={fy(952)} lines="OIL DUMP" size={6.6} />
          <Lbl x={fx(528)} y={654} lines={['PILOT', 'VALVE']} anchor="start" size={6.6} lh={7.8} />
          <Ldr d={`M ${fx(524)},652 H ${fx(516)} V ${fy(752)} H ${fx(446)}`} />
          <Lbl x={fx(500)} y={fy(596) + 22} lines={['TO FUEL', 'CONTROL UNIT']} size={5.4} lh={6.4} fill={topping ? C.cautionText : C.muted} />
          <Lbl x={fx(716)} y={654} lines={['AUTOFEATHER', 'SOLENOID']} anchor="start" size={6.6} lh={7.8} />
          <Ldr d={`M ${fx(712)},652 H ${fx(676)} V ${fy(662)}`} />
          <Lbl x={fx(820)} y={fy(952)} lines="OIL DUMP" size={6.6} />
          <Lbl x={fx(734)} y={fy(240)} lines={['OVERSPEED', 'GOVERNOR']} anchor="end" size={6.6} lh={7.8} />
          <Lbl x={fx(796)} y={fy(160)} lines={['RPM ADJUSTMENT', '(2288 RPM)']} anchor="end" size={6.6} lh={7.8} />
          <Lbl x={fx(1140)} y={fy(828)} lines={['BETA', 'VALVE']} anchor="start" size={6.6} lh={7.8} />
          <Lbl x={fx(1575)} y={fy(222)} lines="COUNTERWEIGHT" anchor="start" size={6.6} />
          <Ldr d={`M ${fx(1568)},${fy(218)} L ${fx(1412)},${fy(414)}`} />
          <Lbl x={fx(1660)} y={fy(290)} lines={['PITCH CHANGE', 'LINKAGE']} anchor="start" size={6.6} lh={7.8} />
          <Ldr d={`M ${fx(1652)},${fy(288)} L ${fx(1500)},${fy(470)}`} />
          <Lbl x={fx(1752)} y={fy(390)} lines={['FEATHERING', 'SPRING']} anchor="start" size={6.6} lh={7.8} />
          <Ldr d={`M ${fx(1744)},${fy(390)} L ${fx(1610)},${fy(566)}`} />
          <Lbl x={fx(1890)} y={fy(500)} lines={['SERVO', 'PISTON']} anchor="start" size={6.6} lh={7.8} />
          <Ldr d={`M ${fx(1884)},${fy(498)} L ${fx(1780 + dx)},${fy(542)}`} />
          <Lbl x={fx(1745)} y={fy(790)} lines="PISTON SEAL" anchor="start" size={6.6} />
          <Ldr d={`M ${fx(1738)},${fy(784)} L ${fx(1652)},${fy(708)}`} />
          <Lbl x={fx(1830)} y={fy(872)} lines="DECREASE PITCH" anchor="end" size={6.6} />
          <Lbl x={fx(1560)} y={fy(962)} lines="INCREASE PITCH" anchor="start" size={6.6} />
          <text x={fx(1470)} y={654} style={{ ...T.h, fontSize: 8.2, textAnchor: 'start', fill: g.mode === 'overspeed' || topping ? C.cautionText : C.accentInk }}>
            {caption(s, SIDE, g, o)}
          </text>

          {/* The drawn side's autofeather solenoid wire, up from the circuit below. */}
          <El live={e.dump} d={`M 466,${AF_ROW.R + STRIP_DY} H 484 M 466,${AF_ROW.L + STRIP_DY} H 484 M 484,${AF_ROW.R + STRIP_DY} V 668 H ${fx(650)} V ${fy(638)} H ${fx(666)}`} />

          <g transform={`translate(0 ${STRIP_DY})`}>
            {/* ═══ AUTOFEATHER CIRCUIT ═══ */}
            <Hot x={20} y={STRIP_Y} w={456} h={170} r={3} {...part('autofeather')}>
              <rect x={20} y={STRIP_Y} width={456} height={170} rx={3} fill="none" stroke={C.frame} strokeWidth={1} />
              <text x={30} y={STRIP_Y + 11} style={{ ...T.sym, textAnchor: 'start' }}>AUTOFEATHER</text>
            </Hot>
            {/* Switch, through both power lever switches; TEST goes round them. */}
            <El live={s.autofeather === 'arm'} d="M 90,706 H 106" />
            <El live={s.autofeather === 'arm' && s.L.pwr >= M.AF_LEVER} d="M 158,706 H 166" />
            <El live={s.autofeather === 'arm' && afLive} d="M 218,706 H 232" />
            <El live={s.autofeather === 'test'} d="M 60,696 V 644 H 232 V 706" />
            <text x={146} y={638} style={T.mini}>TEST</text>
            <El live={afLive} d={`M 232,706 V ${AF_ROW.L} H 244`} />
            <El live={afLive} d={`M 232,706 V ${AF_ROW.R} H 244`} />
            <Hot x={30} y={696} w={60} h={20} r={2} {...part('afswitch')}>
              <Box x={30} y={696} w={60} h={20} lines={['AUTOFEATHER', s.autofeather.toUpperCase()]} on={s.autofeather !== 'off'} size={5.8} />
            </Hot>
            {M.SIDES.map((k, i) => (
              <Hot key={k} x={106 + i * 60} y={696} w={52} h={20} r={2} {...part('leverswitch')}>
                <Box x={106 + i * 60} y={696} w={52} h={20} lines={[`${k} PWR LEVER`, '90% N1']} on={s[k].pwr >= M.AF_LEVER} size={5.8} />
              </Hot>
            ))}
            {M.SIDES.map((k) => {
              const y = AF_ROW[k];
              const far = M.other(k);
              const on = M.armed(s, k);
              return (
                <g key={k}>
                  <El live={on} d={`M 318,${y} H 336`} />
                  <El live={s[k].dump} d={`M 402,${y} H 420`} />
                  <Hot x={244} y={y - 11} w={74} h={22} r={2} {...part('switch410')}>
                    <Box x={244} y={y - 11} w={74} h={22} lines={[`${far} TORQUE`, 'ABOVE 410']} on={afLive && s[far].torque > M.AF_ARM} size={5.8} />
                  </Hot>
                  <Hot x={336} y={y - 11} w={66} h={22} r={2} {...part('switch200')}>
                    <Box x={336} y={y - 11} w={66} h={22} lines={[`${k} TORQUE`, 'BELOW 200']} on={s[k].dump} size={5.8} />
                  </Hot>
                  <Hot x={420} y={y - 11} w={46} h={22} r={2} {...part('dumpvalve')}>
                    <Box x={420} y={y - 11} w={46} h={22} lines={[`${k} A/F`, 'SOLENOID']} on={s[k].dump} size={5.8} />
                  </Hot>
                  <circle cx={327} cy={y} r={2} fill={on ? C.signalLive : C.muted} />
                  <text x={327} y={y + (k === 'L' ? 20 : -20)} style={{ ...T.mini, fill: lit[`autofeather${k}`] ? C.advisoryText : C.muted }}>
                    {`${k}H ARMED`}
                  </text>
                  <text x={281} y={y + (k === 'L' ? -18 : 18)} style={T.mini}>{`${rpm(s[far].torque)} LB-FT`}</text>
                  <text x={369} y={y + (k === 'L' ? -18 : 18)} style={T.mini}>{`${rpm(s[k].torque)} LB-FT`}</text>
                </g>
              );
            })}

            {/* ═══ SYNCHROPHASER (after the handout's Figure 4-5) ═══ */}
            <Hot x={492} y={STRIP_Y} w={392} h={170} r={3} {...part('sync')}>
              <rect x={492} y={STRIP_Y} width={392} height={170} rx={3} fill="none" stroke={C.frame} strokeWidth={1} />
              <text x={502} y={STRIP_Y + 11} style={{ ...T.sym, textAnchor: 'start' }}>SYNCHROPHASER</text>
            </Hot>
            {M.SIDES.map((k) => {
              const x = SYNC[k];
              const dir = k === 'L' ? 1 : -1;
              return (
                <g key={k}>
                  <circle cx={x} cy={SYNC.y} r={24} fill="none" stroke={C.stroke} strokeWidth={0.8} strokeDasharray="3 3" />
                  {[90, 210, 330].map((a) => (
                    <path key={a} d={`M ${x},${SYNC.y} L ${(x + 22 * Math.cos((a * Math.PI) / 180)).toFixed(1)},${(SYNC.y - 22 * Math.sin((a * Math.PI) / 180)).toFixed(1)}`}
                      stroke={C.text} strokeWidth={3} strokeLinecap="round" />
                  ))}
                  <circle cx={x} cy={SYNC.y} r={4} fill={C.box} stroke={C.text} strokeWidth={1.1} />
                  <text x={x} y={SYNC.y - 34} style={T.sym}>{k === 'L' ? 'LEFT (MASTER)' : 'RIGHT (SLAVE)'}</text>
                  <text x={x} y={SYNC.y + 36} style={{ ...T.h, fontSize: 9 }}>{`${rpm(s[k].np)} RPM`}</text>
                  <El live={s.propSync} rev={k === 'R'} d={k === 'L' ? 'M 624,682 H 650' : 'M 724,682 H 750'} />
                  <El live={s.propSync} rev={k === 'R'} d={k === 'L' ? 'M 624,714 H 650' : 'M 724,714 H 750'} />
                  <Hot x={x + dir * 34 - (dir < 0 ? 62 : 0)} y={672} w={62} h={20} r={2} {...part('speedpickup')}>
                    <Box x={x + dir * 34 - (dir < 0 ? 62 : 0)} y={672} w={62} h={20} lines={['SPEED PICKUP', 'OVERSPEED GOV']} on={s.propSync} size={5.2} />
                  </Hot>
                  <Hot x={x + dir * 34 - (dir < 0 ? 62 : 0)} y={704} w={62} h={20} r={2} {...part('phasepickup')}>
                    <Box x={x + dir * 34 - (dir < 0 ? 62 : 0)} y={704} w={62} h={20} lines={['PHASE PICKUPS', 'DEICE SLIP RING']} on={s.propSync} size={5.2} />
                  </Hot>
                </g>
              );
            })}
            <Hot x={650} y={672} w={74} h={52} r={2} {...part('controlunit')}>
              <Box x={650} y={672} w={74} h={52} lines={['CONTROL', 'UNIT']} on={s.propSync} size={6.4} />
            </Hot>
            <El live={s.propSync} d="M 687,724 V 744" />
            <Hot x={650} y={744} w={74} h={18} r={2} {...part('actuator')}>
              <Box x={650} y={744} w={74} h={18} lines={['ACTUATOR MOTOR']} on={s.propSync} size={5.8} />
            </Hot>
            <Mech d="M 724,753 H 790" />
            <Lbl x={794} y={750} lines={['RIGHT PRIMARY', 'GOVERNOR']} anchor="start" size={6.2} lh={7.2} />
            {/* The actuator's trim against its authority. */}
            <path d="M 510,766 H 630" stroke={C.text} strokeWidth={1.2} />
            <path d="M 510,761 V 771 M 570,762 V 770 M 630,761 V 771" stroke={C.text} strokeWidth={1.2} />
            <path d={`M ${(570 + (s.trim / M.SYNC_LIMIT) * 60).toFixed(1)},765 l -4.5,-8 h 9 Z`}
              fill={Math.abs(s.trim) >= M.SYNC_LIMIT ? C.cautionText : C.accentInk} />
            <text x={510} y={778} style={T.mini}>-30</text>
            <text x={570} y={778} style={T.mini}>0</text>
            <text x={630} y={778} style={T.mini}>+30</text>
            <text x={570} y={750} style={{ ...T.mini, fill: Math.abs(s.trim) >= M.SYNC_LIMIT ? C.cautionText : C.text }}>
              {`TRIM ${s.trim > 0 ? '+' : ''}${Math.round(s.trim)} RPM`}
            </text>
          </g>
          {hover && (
            <text x={Math.max(70, Math.min(830, hover.x))} y={Math.max(12, hover.y)} style={{
              ...T.sym, fontSize: 8.5, fontWeight: 700, letterSpacing: '0.06em', fill: C.accentInk,
              paintOrder: 'stroke', stroke: C.bg, strokeWidth: 5, strokeLinejoin: 'round', pointerEvents: 'none',
            }}>{hover.title.toUpperCase()}</text>
          )}
        </svg>
      </>)}
    </DiagramShell>
  );
}

export default T44CPropDiagram;
