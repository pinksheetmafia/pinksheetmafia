import { createContext, useContext, useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { THEME, DIAGRAM_FONT } from '../diagramTheme';
import {
  T44C_ENGINE_VERBATIM, T44C_ENGINE_NUMBERS, T44C_ENGINE_ANNUNCIATORS, T44C_ENGINE_EPS, T44C_ENGINE_INFO,
} from './T44CEngineModalData';
import DiagramShell from '../DiagramShell';
import { InfoModal } from '../InfoModal';
import { Hot } from '../Hot';
import { T, Lbl, Ldr, El, Mech } from '../Notation';
import * as M from './t44cEngineSysModel';

// ─────────────────────────────────────────────────────────────────────────────
//  T-44C Engines: the PT6A-34B in section
//
//  NATOPS Figure 2.1-1 (PT6A-34B Engine) shows the engine from outside; the section is
//  drawn from NATOPS §2.1.1 (Principles of Operation) and the P-564 handout's Figure 3-2
//  (Compressor and Power Turbine - Cross Section), and the parts on the two ends are
//  placed as Figure 2.1-1's front and accessory sections name them. Propeller shaft at
//  the left, accessory section at the right, the gas path mirrored about the shaft
//  centreline: air enters at the rear, runs forward through the three axial stages and
//  the centrifugal compressor, round the outside of the combustion chamber, back
//  through it, and forward again through the two turbines to the exhaust.
//
//  Each part of the gas path takes a colour from one temperature scale and follows the
//  engine. Two spools, two speeds: everything on the compressor shaft moves with N1,
//  the power turbine, its shaft and the propeller shaft with Np.
//
//  The engine is the site's engine model (t44cEngineSysModel.js). One engine is drawn;
//  its lights carry the right engine's legends.
//
//  ESTIMATE, the site's: the proportions of the section, the tooth counts of the
//  reduction gearbox, and the temperatures of the parts of the gas path that no
//  instrument reads.
// ─────────────────────────────────────────────────────────────────────────────

const LOCAL = {
  engineFill: 'var(--sys-oil-engine)', engineStroke: 'var(--sys-oil-engine-stroke)',
  metalFill:  'var(--sys-oil-metal)',
  tankFill:   'var(--sys-oil-tank)',
  fuelLine:   '#c0392b',
};
const C = { ...THEME, ...LOCAL };
const FONT = DIAGRAM_FONT;

// ── Geometry: [x, r] pairs, r from the shaft centreline, drawn above and below it ──
const CY = 238;
const ROW_Y = 474;
const VB_W = 880, VB_H = 944;

const pt = (x, r, s) => `${x},${CY - s * r}`;
const poly = (pts, s) => `M ${pts.map(([x, r]) => pt(x, r, s)).join(' L ')} Z`;
const both = pts => `${poly(pts, 1)} ${poly(pts, -1)}`;
const outline = pts => `M ${[...pts.map(([x, r]) => pt(x, r, 1)), ...[...pts].reverse().map(([x, r]) => pt(x, r, -1))].join(' L ')} Z`;
const line = (pts, s) => `M ${pts.map(([x, r]) => pt(x, r, s)).join(' L ')}`;

const G_INLET    = [[630, 28], [630, 76], [636, 104], [642, 124], [672, 124], [666, 92], [654, 58], [644, 36], [638, 28]];
const G_AXIAL    = [[546, 34], [546, 66], [630, 76], [630, 28]];
const G_IMPELLER = [[546, 34], [534, 44], [524, 62], [520, 84], [534, 84], [540, 72], [546, 66]];
const G_ANNULUS  = [[518, 84], [534, 84], [534, 124], [426, 124], [426, 86], [436, 86], [436, 112], [518, 112]];
const G_COMB     = [[436, 86], [436, 112], [498, 112], [510, 108], [516, 96], [516, 58], [510, 46], [498, 40], [464, 40], [464, 76], [486, 76], [492, 80], [494, 86]];
const G_CT       = [[420, 38], [420, 78], [464, 76], [464, 40]];
const G_PT       = [[386, 36], [386, 80], [420, 78], [420, 38]];
const G_EXHAUST  = [[386, 36], [386, 80], [346, 98], [306, 118], [306, 134], [268, 134], [268, 84], [300, 62], [340, 42]];

const AIR_PATH = [
  [628, 144], [648, 140], [656, 124], [652, 96], [640, 58], [630, 52], [546, 50],
  [535, 58], [528, 76], [526, 104], [526, 118], [431, 118], [431, 99],
  [500, 99], [506, 90], [506, 62], [498, 58], [386, 58], [342, 72], [302, 96], [287, 126], [287, 140],
];

const CASING  = [[96, 82], [258, 82], [262, 124], [680, 124]];
const HUB_AX  = [[546, 0], [546, 34], [630, 28], [630, 0]];
const HUB_IMP = [[516, 0], [516, 84], [520, 84], [524, 62], [534, 44], [546, 34], [546, 0]];

const RGB = { x: 100, w: 156, r: 78 };
const AGB = { x: 686, w: 82, r: 104 };
const SG   = { x: 772, y: CY - 86, w: 74, h: 46 };
const EDFP = { x: 772, y: CY + 30, w: 74, h: 30 };
const FCU  = { x: 772, y: CY + 66, w: 74, h: 30 };
const SCU  = { x: 606, y: 387, w: 60, h: 18 };
const HEATER = { x: 692, y: 106, w: 70, h: 22 };
const FWV = { x: 856, y: 350 };
const BLEED = { x: 547, y: CY + 124 };
// The power lever's linkage: from the lever, over the controls, to the FCU.
const LINK_X = 796;
const LINKAGE = `M 82,${ROW_Y + 4} V 454 H ${LINK_X} V ${FCU.y + FCU.h}`;

// Three axial stages (NATOPS §2.1), each rotor row with the stator behind it.
const axHub = x => 34 - ((x - 546) / 84) * 6;
const axTip = x => 66 + ((x - 546) / 84) * 10;
const AX_ROTORS  = [553, 579, 605];
const AX_STATORS = [570, 596, 622];

// ── Temperature colour: one scale for the whole gas path ──
const AMB = 30;
const TEMP_STOPS = [
  [30,   [86, 160, 214]],
  [150,  [128, 140, 214]],
  [320,  [168, 104, 186]],
  [550,  [200, 70, 90]],
  [750,  [214, 58, 44]],
  [950,  [232, 112, 28]],
  [1200, [246, 190, 48]],
];
const T_MIN = TEMP_STOPS[0][0], T_MAX = TEMP_STOPS[TEMP_STOPS.length - 1][0];
function tempColor(t) {
  const v = Math.max(T_MIN, Math.min(T_MAX, t));
  let i = 1;
  while (i < TEMP_STOPS.length - 1 && v > TEMP_STOPS[i][0]) i++;
  const [t0, c0] = TEMP_STOPS[i - 1], [t1, c1] = TEMP_STOPS[i];
  const f = (v - t0) / (t1 - t0);
  return `rgb(${c0.map((c, k) => Math.round(c + (c1[k] - c) * f)).join(',')})`;
}
const C_AMB = tempColor(AMB);

// ── Motion: every moving thing is one Web Animations timeline whose playbackRate the
// simulation sets, so a change of speed keeps its phase. `data-g` names what drives it. ──
const ANIM = 'dgm-anim';

function attach(n, rate) {
  const d = n.dataset;
  const a = d.k === 'dash'
    ? n.animate([{ strokeDashoffset: '0' }, { strokeDashoffset: String(-d.p) }],
        { duration: +d.ms, iterations: Infinity, easing: 'linear' })
    : d.k === 'spin'
    ? n.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${360 * d.dir}deg)` }],
        { duration: +d.ms, iterations: Infinity, easing: 'linear' })
    : n.animate(
        [{ transform: 'translate(0px, 0px)' },
         { transform: d.ax === 'x' ? `translate(${d.p * d.dir}px, 0px)` : `translate(0px, ${d.p * d.dir}px)` }],
        { duration: +d.ms, iterations: Infinity, easing: 'linear' });
  a.playbackRate = rate;
}

function Blades({ id, x, w, rTip, rHub, g, dir = 1, clip }) {
  const P = 7, marks = [];
  for (let y = CY - rTip - P; y <= CY + rTip + P; y += P) {
    marks.push(<line key={y} x1={x} y1={y - 2.2 * dir} x2={x + w} y2={y + 2.2 * dir} />);
  }
  return (
    <g>
      <clipPath id={id}>
        {clip ?? (
          <>
            <rect x={x} y={CY - rTip} width={w} height={rTip - rHub} />
            <rect x={x} y={CY + rHub} width={w} height={rTip - rHub} />
          </>
        )}
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect x={x} y={CY - rTip} width={w} height={rTip * 2} fill={C.box} opacity={0.5} />
        <g className={ANIM} data-k="move" data-g={g} data-p={P} data-dir={dir} data-ms={420}
          stroke={C.text} strokeWidth={1.2}>{marks}</g>
      </g>
    </g>
  );
}

function Shaft({ id, x0, x1, h = 5, g, dir = 1, ms = 520 }) {
  const P = 9, marks = [];
  for (let x = x0 - P * 2; x <= x1 + P; x += P) {
    marks.push(<line key={x} x1={x} y1={CY - h} x2={x + 5} y2={CY + h} />);
  }
  return (
    <g>
      <clipPath id={id}><rect x={x0} y={CY - h} width={x1 - x0} height={h * 2} /></clipPath>
      <rect x={x0} y={CY - h} width={x1 - x0} height={h * 2} fill={C.metalFill} stroke={C.engineStroke} strokeWidth={1} />
      <g clipPath={`url(#${id})`}>
        <g className={ANIM} data-k="move" data-ax="x" data-g={g} data-p={P} data-dir={dir} data-ms={ms}
          stroke={C.engineStroke} strokeWidth={1.6}>{marks}</g>
      </g>
    </g>
  );
}

function Gear({ id, x, w, y0, y1, g, dir = 1, ms = 420 }) {
  const P = 4, marks = [];
  for (let y = y0 - P; y <= y1 + P; y += P) marks.push(<line key={y} x1={x} y1={y} x2={x + w} y2={y} />);
  return (
    <g>
      <clipPath id={id}><rect x={x} y={y0} width={w} height={y1 - y0} rx={1.5} /></clipPath>
      <rect x={x} y={y0} width={w} height={y1 - y0} rx={1.5} fill={C.box} stroke={C.text} strokeWidth={1} />
      <g clipPath={`url(#${id})`}>
        <g className={ANIM} data-k="move" data-g={g} data-p={P} data-dir={dir} data-ms={ms}
          stroke={C.text} strokeWidth={0.9}>{marks}</g>
      </g>
    </g>
  );
}

// A dashed overlay riding a line: the site's one flow idiom.
const Dashes = ({ d, g, w = 1.6, dash = '7 7', p = 14, ms = 620, color = C.wireDash }) => (
  <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinejoin="round"
    className={ANIM} data-k="dash" data-g={g} data-p={p} data-ms={ms}
    style={{ strokeDasharray: dash }} />
);

// ── Naming: a click target carries its INFO key, which gives the record the click opens
// and the title the hover floats over the part ──
const PartCtx = createContext({ open: () => {}, name: () => {} });

const nameAnchor = s => (s.rc != null
  ? { x: s.cx, y: s.cy - s.rc - 10 }
  : { x: s.x + s.w / 2, y: s.y - 9 });

function Named({ k, children, ...shape }) {
  const ctx = useContext(PartCtx);
  return (
    <Hot
      {...shape}
      onClick={() => ctx.open(k)}
      onMouseEnter={() => ctx.name(k, nameAnchor(shape))}
      onMouseLeave={() => ctx.name(null)}
    >
      {children}
    </Hot>
  );
}

const HoverName = ({ hv }) => hv && (
  <text
    x={Math.max(96, Math.min(784, hv.x))} y={Math.max(14, hv.y)}
    style={{
      fontFamily: FONT, fontSize: 8.5, fontWeight: 700, letterSpacing: '0.06em',
      fill: C.accentInk, textAnchor: 'middle', dominantBaseline: 'central',
      paintOrder: 'stroke', stroke: C.bg, strokeWidth: 5, strokeLinejoin: 'round',
      pointerEvents: 'none',
    }}
  >{hv.title}</text>
);

// ── Static chrome, built once ──
const ROTORS = (
  <>
    <g stroke={C.engineStroke} strokeWidth={1.4}>
      {AX_STATORS.map(x => [1, -1].map(s => (
        <line key={`${x}${s}`} x1={x} y1={CY - s * axHub(x)} x2={x} y2={CY - s * axTip(x)} />
      )))}
      {/* nozzle guide vanes ahead of each turbine */}
      {[1, -1].map(s => (
        <g key={s}>
          <line x1={418} y1={CY - s * 38} x2={418} y2={CY - s * 78} />
          <line x1={441} y1={CY - s * 39} x2={441} y2={CY - s * 77} />
        </g>
      ))}
    </g>

    {/* The gas generator spool: three axial stages, the centrifugal compressor and the
        compressor turbine on one shaft, which runs on aft into the accessory gearbox. */}
    {AX_ROTORS.map((x, i) => (
      <Blades key={x} id={`t44EngAx${i}`} x={x} w={11} rTip={axTip(x + 5)} rHub={axHub(x + 5)} g="n1" />
    ))}
    <Blades id="t44EngImp" x={518} w={28} rTip={84} rHub={0} g="n1"
      clip={<path d={both(G_IMPELLER)} />} />
    <Blades id="t44EngCt" x={448} w={12} rTip={76} rHub={40} g="n1" />
    <path d={both(HUB_AX)} fill={C.metalFill} stroke={C.engineStroke} strokeWidth={1} />
    <path d={both(HUB_IMP)} fill={C.metalFill} stroke={C.engineStroke} strokeWidth={1} />
    <rect x={446} y={CY - 40} width={16} height={80} rx={2} fill={C.metalFill} stroke={C.engineStroke} strokeWidth={1} />
    <Shaft id="t44EngShN1a" x0={462} x1={516} g="n1" />
    <Shaft id="t44EngShN1b" x0={630} x1={AGB.x} g="n1" />

    {/* The power spool: one turbine turning the other way, its shaft, and the propeller
        shaft out of the gearbox. Between the turbines nothing crosses but gas. */}
    <Blades id="t44EngPt" x={396} w={14} rTip={79} rHub={37} g="np" dir={-1} />
    <rect x={394} y={CY - 37} width={18} height={74} rx={2} fill={C.metalFill} stroke={C.engineStroke} strokeWidth={1} />
    <Shaft id="t44EngShNp" x0={RGB.x + RGB.w} x1={394} g="np" dir={-1} ms={300} />
    <Shaft id="t44EngShProp" x0={52} x1={RGB.x} h={9} g="np" dir={-1} ms={1100} />
    <rect x={44} y={CY - 22} width={8} height={44} rx={1.5} fill={C.metalFill} stroke={C.text} strokeWidth={1.1} />
  </>
);

// The reduction gearbox: a two-stage planetary drive (NATOPS §2.1.1), each stage drawn
// face-on so it reads as one. A sun gear in the middle turns planet gears, which walk
// round the inside of a ring gear fixed to the case; the carrier that holds the planets
// is the stage's output. The first carrier turns the second sun, and the second carrier
// is the propeller shaft.
//
// ESTIMATE: tooth counts and the number of planets are the site's. The gear sizes give
// the publication's 15:1: each stage turns its carrier once for (S + R) / S = 3.873
// turns of its sun, and 3.873 squared is 15.
const PG_RING = 31.5, PG_SUN = PG_RING / (Math.sqrt(15) - 1);
const PG = { sun: PG_SUN, planet: (PG_RING - PG_SUN) / 2, ring: PG_RING, rim: 35 };
const PG_ORBIT = PG.sun + PG.planet;
const PG_CARRIER = (PG.sun + PG.ring) / PG.sun;                    // sun turns per carrier turn
const PG_PLANET = 1 / ((1 - 1 / PG_CARRIER) * (PG.sun / PG.planet)); // sun turns per planet turn, in the carrier
const STAGE1_MS = 1000, STAGE2_MS = STAGE1_MS * PG_CARRIER;

function Cog({ cx, cy, r, n }) {
  const d = (Math.PI * r) / n;
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={C.box} stroke={C.text} strokeWidth={0.7} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={C.text} strokeWidth={2.4} strokeDasharray={`${d} ${d}`} />
      <path d={`M ${cx - r * 0.5},${cy} H ${cx + r * 0.5} M ${cx},${cy - r * 0.5} V ${cy + r * 0.5}`} stroke={C.muted} strokeWidth={0.9} />
      <circle cx={cx} cy={cy} r={1.7} fill={C.text} />
    </g>
  );
}

const spin = (cx, cy, ms, dir) => ({
  className: ANIM, 'data-k': 'spin', 'data-g': 'np', 'data-dir': dir, 'data-ms': Math.round(ms),
  style: { transformOrigin: `${cx}px ${cy}px` },
});

// The first stage's carrier and the second stage's sun are one piece. A small green mark
// on each, set at the same angle, shows them turning together.
const MARK_A = (60 * Math.PI) / 180;
const SameSpeedMark = ({ cx, r }) => (
  <line stroke="#1f8a3b" strokeWidth={1.6} strokeLinecap="round"
    x1={cx + (r - 3.5) * Math.sin(MARK_A)} y1={CY - (r - 3.5) * Math.cos(MARK_A)}
    x2={cx + (r + 3.5) * Math.sin(MARK_A)} y2={CY - (r + 3.5) * Math.cos(MARK_A)} />
);

function Planetary({ cx, ms, markCarrier = false, markSun = false }) {
  const planets = [0, 120, 240].map(a => [
    cx + PG_ORBIT * Math.sin((a * Math.PI) / 180), CY - PG_ORBIT * Math.cos((a * Math.PI) / 180),
  ]);
  const ringDash = (Math.PI * PG.ring) / 36;
  return (
    <g>
      {/* ring gear: part of the case, teeth on the inside */}
      <circle cx={cx} cy={CY} r={PG.rim} fill={C.boxAlt} stroke={C.text} strokeWidth={1.1} />
      <circle cx={cx} cy={CY} r={PG.ring} fill={C.metalFill} stroke={C.text} strokeWidth={0.7} />
      <circle cx={cx} cy={CY} r={PG.ring} fill="none" stroke={C.text} strokeWidth={2.4} strokeDasharray={`${ringDash} ${ringDash}`} />
      {/* carrier and its planets */}
      <g {...spin(cx, CY, ms * PG_CARRIER, -1)}>
        <circle cx={cx} cy={CY} r={PG_ORBIT} fill="none" stroke={C.accentInk} strokeWidth={1.6} />
        {/* faint marks on the carrier, so its turning can be read against the fixed ring */}
        {Array.from({ length: 12 }, (_, n) => {
          const a = ((n * 30 + 15) * Math.PI) / 180;
          return <line key={n} stroke={C.accentInk} strokeWidth={0.7} opacity={0.75}
            x1={cx + (PG_ORBIT - 2.6) * Math.sin(a)} y1={CY - (PG_ORBIT - 2.6) * Math.cos(a)}
            x2={cx + (PG_ORBIT - 1) * Math.sin(a)} y2={CY - (PG_ORBIT - 1) * Math.cos(a)} />;
        })}
        {planets.map(([px, py], k) => (
          <g key={k} {...spin(px, py, ms * PG_PLANET, 1)}>
            <Cog cx={px} cy={py} r={PG.planet} n={12} />
          </g>
        ))}
        {markCarrier && <SameSpeedMark cx={cx} r={PG_ORBIT} />}
      </g>
      <g {...spin(cx, CY, ms, -1)}>
        <Cog cx={cx} cy={CY} r={PG.sun} n={10} />
        {markSun && <SameSpeedMark cx={cx} r={PG.sun} />}
      </g>
    </g>
  );
}

const RGB_C1 = 218, RGB_C2 = 142;
const RGB_GEARS = (
  <>
    <rect x={RGB_C2 + PG.rim} y={CY - 6} width={RGB_C1 - RGB_C2 - PG.rim * 2} height={12} fill={C.box} stroke={C.text} strokeWidth={0.9} />
    <rect x={RGB.x} y={CY - 9} width={RGB_C2 - PG.rim - RGB.x} height={18} fill={C.box} stroke={C.text} strokeWidth={0.9} />
    <rect x={RGB_C1 + PG.rim} y={CY - 5} width={RGB.x + RGB.w - RGB_C1 - PG.rim} height={10} fill={C.box} stroke={C.text} strokeWidth={0.9} />
    <Planetary cx={RGB_C1} ms={STAGE1_MS} markCarrier />
    <Planetary cx={RGB_C2} ms={STAGE2_MS} markSun />
    <text x={RGB_C1} y={CY + 45} style={{ ...T.mini, fontSize: 6.5 }}>1ST STAGE</text>
    <text x={RGB_C2} y={CY + 45} style={{ ...T.mini, fontSize: 6.5 }}>2ND STAGE</text>
  </>
);

// The accessory gearbox: the compressor shaft comes aft through the oil tank to a gear
// train that drives the accessories. The starter turns the same train the other way
// round: that is how it turns the compressor.
const GX = 731, GW = 24;
const AGB_GEARS = (
  <>
    <rect x={AGB.x} y={CY - 9} width={38} height={18} fill={C.box} stroke={C.text} strokeWidth={0.9} />
    <Shaft id="t44EngShAgb" x0={AGB.x} x1={GX} g="n1" />
    <Gear id="t44EngAgb0" x={GX} w={GW} y0={CY - 15} y1={CY + 15} g="n1" dir={1} />
    <Gear id="t44EngAgb1" x={GX} w={GW} y0={CY - 85} y1={CY - 16} g="n1" dir={-1} />
    <Gear id="t44EngAgb2" x={GX} w={GW} y0={CY + 16} y1={CY + 85} g="n1" dir={-1} />
    <rect x={GX + GW} y={CY - 53.5} width={SG.x - GX - GW} height={6} fill={C.metalFill} stroke={C.text} strokeWidth={0.9} />
    <rect x={GX + GW} y={CY + 42} width={EDFP.x - GX - GW} height={6} fill={C.metalFill} stroke={C.text} strokeWidth={0.9} />
  </>
);

const ARROWS = (
  <g fill={C.text}>
    {[1, -1].map(s => (
      <g key={s}>
        <path d={`M ${281},${CY - s * 140} L ${287},${CY - s * 152} L ${293},${CY - s * 140} Z`} />
        <path d={`M ${650},${CY - s * 131} L ${657},${CY - s * 118} L ${662},${CY - s * 132} Z`} />
      </g>
    ))}
  </g>
);

// The air's way in starts outside the engine, over the page, where white dashes would not
// show in the light theme: that stretch is drawn in the text colour.
const AIR_OUTSIDE = AIR_PATH.slice(0, 3), AIR_INSIDE = AIR_PATH.slice(2);
const AIR_FLOW = (
  <>
    {[1, -1].map(sg => (
      <g key={sg}>
        <Dashes d={line(AIR_OUTSIDE, sg)} g="air" color={C.text} />
        <Dashes d={line(AIR_INSIDE, sg)} g="air" />
      </g>
    ))}
  </>
);

// Fuel, in the order it flows: the firewall valve to the engine-driven pump, the pump to
// the fuel control unit, the FCU to the start control unit, and on to the manifold. Two of
// the 14 nozzles are in the plane of the section; the manifold that joins them runs round
// the case.
const FUEL_IN  = `M 868,410 H ${FWV.x} V ${EDFP.y + 15} H ${EDFP.x + EDFP.w}`;
const FUEL_FCU = `M ${EDFP.x + 37},${EDFP.y + EDFP.h} V ${FCU.y}`;
const FUEL_SCU = `M 782,${FCU.y + FCU.h} V 396 H ${SCU.x + SCU.w}`;
const FUEL_NOZ = `M ${SCU.x},396 H 446 V ${CY + 130}`;

const LABELS = (
  <>
    <Lbl x={200} y={44} lines={['POWER SECTION']} size={8} fill={C.muted} anchor="middle" />
    <Lbl x={530} y={44} lines={['GAS GENERATOR SECTION']} size={8} fill={C.muted} anchor="middle" />
    <Lbl x={770} y={44} lines={['ACCESSORY SECTION']} size={8} fill={C.muted} anchor="middle" />

    <path d="M 40,66 H 66" stroke={C.text} strokeWidth={2.4} />
    <path d="M 30,66 L 42,60 V 72 Z" fill={C.text} />
    <Lbl x={72} y={69} lines={['FWD']} size={8} anchor="start" />
    <path d="M 330,62 H 356" stroke={C.text} strokeWidth={1.2} />
    <path d="M 364,62 L 355,58 V 66 Z" fill={C.text} />
    <Lbl x={346} y={76} lines={['AIRFLOW']} size={7.5} fill={C.muted} anchor="middle" />

    <Lbl x={74} y={208} lines={['PROPELLER', 'SHAFT']} size={7.5} lh={9} anchor="middle" />
    <Lbl x={206} y={112} lines={['TORQUE', 'TRANSMITTER']} size={7.5} lh={9} anchor="middle" />
    <Ldr d="M 222,124 L 230,134" />
    <Lbl x={392} y={98} lines={['POWER TURBINE']} size={7.5} anchor="middle" />
    <Ldr d={`M 398,101 L 403,${CY - 80}`} />
    <Lbl x={452} y={80} lines={['COMPRESSOR', 'TURBINE']} size={7.5} lh={9} anchor="middle" />
    <Ldr d={`M 462,93 L 457,${CY - 77}`} />
    <Lbl x={500} y={60} lines={['COMBUSTION', 'CHAMBER']} size={7.5} lh={9} anchor="middle" />
    <Ldr d={`M 494,73 L 480,${CY - 113}`} />
    <Lbl x={588} y={92} lines={['THREE-STAGE AXIAL', 'COMPRESSOR']} size={7.5} lh={9} anchor="middle" />
    <Ldr d={`M 588,105 L 590,${CY - 74}`} />
    <Lbl x={640} y={66} lines={['ENGINE', 'AIR INLET']} size={7.5} lh={9} anchor="middle" />
    <Ldr d={`M 648,79 L 660,${CY - 124}`} />
    <Lbl x={540} y={409} lines={['CENTRIFUGAL', 'COMPRESSOR']} size={7} lh={8.5} anchor="middle" />
    <Ldr d={`M 524,403 L 527,${CY + 86}`} />

    <Lbl x={178} y={352} lines={['CHIP DETECTOR']} size={7.5} anchor="middle" />
    <Lbl x={338} y={404} lines={['ENGINE EXHAUST']} size={7.5} anchor="middle" />
    <Ldr d={`M 336,396 L 330,${CY + 104}`} />
    <Lbl x={868} y={421} lines={['FROM NACELLE', 'TANK']} size={7} lh={8.5} fill={C.muted} anchor="end" />
    <Lbl x={846} y={353} lines={['FIREWALL', 'VALVE']} size={7} lh={8.5} anchor="end" />

    <text x={840} y={VB_H - 8} style={{ fontFamily: FONT, fontSize: 7, fill: C.muted, textAnchor: 'end', letterSpacing: '0.08em' }}>
      T-44C NATOPS §2.1 ENGINES
    </text>
  </>
);

const KEY_X = 300, KEY_W = 280, KEY_Y = 8;
const TEMP_KEY = (
  <g>
    <defs>
      <linearGradient id="t44EngTempKey" x1="0" x2="1" y1="0" y2="0">
        {TEMP_STOPS.map(([t, c]) => (
          <stop key={t} offset={(t - T_MIN) / (T_MAX - T_MIN)} stopColor={`rgb(${c.join(',')})`} />
        ))}
      </linearGradient>
    </defs>
    <rect x={KEY_X} y={KEY_Y} width={KEY_W} height={8} rx={2} fill="url(#t44EngTempKey)" stroke={C.stroke} strokeWidth={0.6} />
    <text x={KEY_X - 8} y={KEY_Y + 4} style={{ ...T.mini, fontSize: 7.5, textAnchor: 'end' }}>AMBIENT AIR</text>
    <text x={KEY_X + KEY_W + 8} y={KEY_Y + 4} style={{ ...T.mini, fontSize: 7.5, textAnchor: 'start' }}>HOTTEST GAS</text>
  </g>
);

// ─────────────────────────────────────────────────────────────────────────────
//  Cockpit: the levers and switches, the annunciators and the engine instruments
// ─────────────────────────────────────────────────────────────────────────────
// ── Control quadrant and switches, after the cockpit poster and as the propeller diagram
// draws them: one engine's power, prop and condition levers in their slots, dragged or
// their slots clicked, and its switches.
const PANEL = { x: 44, y: ROW_Y + 4, w: 344, h: 292 };
const PANEL_FONT = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';
const PANEL_INK = '#ecebf2';
const PANEL_TEXT = { fontFamily: PANEL_FONT, fontSize: 8, fill: PANEL_INK, textAnchor: 'middle', dominantBaseline: 'central' };
const PLACARD = { ...PANEL_TEXT, fontSize: 6.6, textAnchor: 'start' };
const ZONE = { ...PANEL_TEXT, fontSize: 9, fontWeight: 700 };

// Lever travel, in the drawing's y: forward is up.
const TOP = PANEL.y + 46, BOTTOM = PANEL.y + 184;
const PWR_IDLE = TOP + 94;            // the IDLE gate
const PWR_BOTTOM = BOTTOM + 36;       // the power lever's slot runs on below the others', as the aircraft's
const PROP_DETENT = BOTTOM - 32;      // the feathering detent
const PROP_1900 = (1900 - M.NP_LOW) / (M.NP_HIGH - M.NP_LOW);
const pwrY = p => (p >= 0 ? PWR_IDLE - p * (PWR_IDLE - TOP) : PWR_IDLE - p * (PWR_BOTTOM - PWR_IDLE));
const pwrAt = y => {
  const p = y <= PWR_IDLE ? (PWR_IDLE - y) / (PWR_IDLE - TOP) : -(y - PWR_IDLE) / (PWR_BOTTOM - PWR_IDLE);
  return Math.abs(p) < 0.09 ? 0 : Math.max(-1, Math.min(1, p));
};
const propY = p => (p === M.FEATHER ? BOTTOM : PROP_DETENT - p * (PROP_DETENT - TOP));
// The prop lever settles on its 1,900 rpm mark when brought near it.
const propAt = y => {
  if (y > (PROP_DETENT + BOTTOM) / 2) return M.FEATHER;
  const p = Math.max(0, Math.min(1, (PROP_DETENT - y) / (PROP_DETENT - TOP)));
  return Math.abs(p - PROP_1900) < 0.035 ? PROP_1900 : p;
};
const COND_Y = { high: TOP, low: (TOP + BOTTOM) / 2, cutoff: BOTTOM };
const condY = c => COND_Y[c];
const condAt = y => Object.keys(COND_Y).reduce((a, b) => (Math.abs(COND_Y[b] - y) < Math.abs(COND_Y[a] - y) ? b : a));
const LEVER_X = { pwr: 82, prop: 160, cond: 238 };
const SW_X = 340;
const SW_Y = { start: PANEL.y + 64, autoIgn: PANEL.y + 150 };
// The fire extinguisher switch and the firewall valve switch, each after the cockpit poster's.
const EXT = { x: 168, y: PANEL.y + 238, w: 58, h: 46 };
const FWSW = { x: 296, y: PANEL.y + 204, w: 86, h: 80 };

// The red and white bands the quadrant paints behind REVERSE and FEATHER.
const stripes = (x, y0, y1) => Array.from({ length: Math.ceil((y1 - y0) / 4.5) }, (_, i) => (
  <rect key={i} x={x - 14} y={y0 + i * 4.5} width={28} height={Math.min(4.5, y1 - y0 - i * 4.5)} fill={i % 2 ? '#f1f1f1' : '#d5242b'} />
));

const QUADRANT = (
  <g>
    <rect x={PANEL.x} y={PANEL.y} width={PANEL.w} height={PANEL.h} rx={8} fill="#0e1016" stroke="#2c2e38" strokeWidth={2} />
    {/* The reverse range marks begin below the beta range, as on the aircraft. */}
    {stripes(LEVER_X.pwr, pwrY(M.BETA_END), PWR_BOTTOM + 8)}
    {stripes(LEVER_X.prop, PROP_DETENT + 6, BOTTOM + 8)}
    <text x={LEVER_X.pwr} y={PWR_BOTTOM + 17} style={ZONE}>REVERSE</text>
    <text x={LEVER_X.prop} y={BOTTOM + 19} style={ZONE}>FEATHER</text>
    <text x={LEVER_X.cond} y={BOTTOM + 19} style={ZONE}>FUEL CUT OFF</text>
    <path d={`M ${LEVER_X.pwr + 16},${PWR_IDLE} h 5`} stroke={PANEL_INK} strokeWidth={0.9} />
    <text x={LEVER_X.pwr + 24} y={PWR_IDLE} style={PLACARD}>IDLE</text>
    {/* The quadrant's placard beside the reverse range (NATOPS §2.1.4). */}
    {['CAUTION', 'REVERSE', 'ONLY', 'WITH', 'ENGINES', 'RUNNING'].map((line, n) => (
      <text key={line} x={PANEL.x + 12} y={pwrY(M.BETA_END) + 4 + n * 4.9} style={{ ...PANEL_TEXT, fontSize: n ? 3.6 : 4, fontWeight: n ? 400 : 700 }}>{line}</text>
    ))}
    {/* As the aircraft's: LIFT lettered downward under IDLE. */}
    {['L', 'I', 'F', 'T'].map((ch, n) => (
      <text key={ch} x={LEVER_X.pwr + 26} y={PWR_IDLE + 7 + n * 4.6} style={{ ...PANEL_TEXT, fontSize: 4.4 }}>{ch}</text>
    ))}
    <path d={`M ${LEVER_X.prop + 16},${TOP} h 5 M ${LEVER_X.prop + 16},${propY(PROP_1900)} h 5 M ${LEVER_X.prop + 16},${PROP_DETENT} h 5`} stroke={PANEL_INK} strokeWidth={0.9} />
    <text x={LEVER_X.prop + 24} y={TOP} style={PLACARD}>HIGH RPM</text>
    <text x={LEVER_X.prop + 24} y={propY(PROP_1900)} style={PLACARD}>1900 RPM</text>
    <text x={LEVER_X.prop + 24} y={PROP_DETENT} style={{ ...PLACARD, fontSize: 5.6 }}>DETENT</text>
    <path d={`M ${LEVER_X.cond + 16},${COND_Y.high} h 5 M ${LEVER_X.cond + 16},${COND_Y.low} h 5`} stroke={PANEL_INK} strokeWidth={0.9} />
    <text x={LEVER_X.cond + 24} y={COND_Y.high} style={PLACARD}>HIGH IDLE</text>
    <text x={LEVER_X.cond + 24} y={COND_Y.low} style={PLACARD}>LOW IDLE</text>
  </g>
);

// A lever in its slot: dragged, or its slot clicked. `toY` and `fromY` are its travel.
function Lever({ x, value, toY, fromY, onChange, svg, bottom = BOTTOM }) {
  const y = toY(value);
  const read = ev => {
    const el = svg.current;
    if (!el) return;
    const at = el.createSVGPoint();
    at.x = ev.clientX; at.y = ev.clientY;
    onChange(fromY(at.matrixTransform(el.getScreenCTM().inverse()).y));
  };
  return (
    <g style={{ cursor: 'ns-resize', touchAction: 'none' }}
      onPointerDown={ev => { ev.currentTarget.setPointerCapture(ev.pointerId); read(ev); }}
      onPointerMove={ev => { if (ev.currentTarget.hasPointerCapture(ev.pointerId)) read(ev); }}>
      <rect x={x - 13} y={TOP - 10} width={26} height={bottom - TOP + 20} fill="transparent" />
      <path d={`M ${x},${TOP} V ${bottom}`} stroke="#000000" strokeWidth={5} strokeLinecap="round" />
      <path d={`M ${x},${y} V ${bottom}`} stroke="#2a2c33" strokeWidth={3} strokeLinecap="round" />
      <rect x={x - 11} y={y - 7.5} width={22} height={15} rx={3.5} fill="#24262c" stroke="#c9ccd4" strokeWidth={1} />
      <path d={`M ${x - 7},${y - 3} h 14 M ${x - 7},${y} h 14 M ${x - 7},${y + 3} h 14`} stroke="#6d7079" strokeWidth={0.8} />
    </g>
  );
}

// A part box with pictures is wider, so a lettered figure can be read.
const PHOTO_SIZE = { maxWidth: 720, photoHeight: 520 };

// A placard over a lever or a switch: the part's name, and its click target.
const Placard = ({ k, x, y, w = 68, children }) => (
  <Named k={k} x={x - w / 2} y={y - 6} w={w} h={12} r={2}>
    <text x={x} y={y} style={PANEL_TEXT}>{children}</text>
  </Named>
);

// A toggle switch: its placard over it (`collar`: the red collar the aircraft's ENG AUTO IGN
// switches wear), its positions beside the lever's throw. A position's
// name sets it; the switch itself steps to the next.
function Toggle({ k, y, title, opts, value, onSet, collar }) {
  const x = SW_X;
  const i = Math.max(0, opts.findIndex(opt => opt.v === value));
  const three = opts.length === 3;
  const at = three ? [-21, 0, 21] : [-20, 20];
  const dy = (three ? [-8, 0, 8] : [-8, 8])[i];
  return (
    <g>
      <Placard k={k} x={x} y={y - 33}>{title}</Placard>
      {opts.map((opt, j) => (
        <g key={opt.label} style={{ cursor: 'pointer' }} onClick={() => onSet(opt.v)}>
          <rect x={x + (three && j === 1 ? 13 : -24)} y={y + at[j] - 5.5} width={three && j === 1 ? 26 : 48} height={11} fill="transparent" />
          <text x={x + (three && j === 1 ? 25 : 0)} y={y + at[j]} style={PANEL_TEXT}>{opt.label}</text>
        </g>
      ))}
      <g style={{ cursor: 'pointer' }} onClick={() => onSet(opts[(i + 1) % opts.length].v)}>
        <circle cx={x} cy={y} r={11} fill="#17181d" stroke={collar ? '#c9242b' : '#5b5d66'} strokeWidth={collar ? 2.6 : 1.6} />
        <path d={`M ${x},${y} L ${x},${y + dy}`} stroke="#b9bcc3" strokeWidth={7} strokeLinecap="round" />
        <circle cx={x} cy={y + dy} r={dy === 0 ? 5.5 : 4.6} fill="#f1f2f4" stroke="#8d9098" strokeWidth={0.6} />
      </g>
    </g>
  );
}

// STARTER ONLY is spring loaded to OFF in the aircraft; the page holds it until OFF is picked.
const START_OPTS = [{ v: 'on', label: 'ON' }, { v: 'off', label: 'OFF' }, { v: 'only', label: 'STARTER ONLY' }];
const AUTO_OPTS = [{ v: true, label: 'ARM' }, { v: false, label: 'OFF' }];

// The fire extinguisher switch, as the poster's: a red lens lettered in black in a dark
// bezel, under a clear guard hinged along its top. Lit with the FIRE light; single shot.
function FireExt({ lit, fired, onPush }) {
  const { x, y, w, h } = EXT;
  const ink = lit ? '#1a0504' : '#2b0d0d';
  return (
    <g className="dgm-hot" onClick={onPush}>
      <path d={`M ${x + 5},${y - 3} v 4 M ${x + w - 5},${y - 3} v 4`} stroke="#22252b" strokeWidth={2.4} strokeLinecap="round" />
      <rect x={x} y={y} width={w} height={h} rx={2} fill="#aebccb" fillOpacity={0.55} stroke="#d3dde8" strokeWidth={1} />
      <rect x={x + 5} y={y + 5} width={w - 10} height={h - 10} rx={4} fill="#101114" stroke="#3a3d44" strokeWidth={0.8} />
      <rect x={x + 9} y={y + 9} width={w - 18} height={h - 18} rx={2} fill={lit ? '#ff3b30' : '#8f2a2c'} />
      {['FIRE EXT.', 'PUSH TO EXT'].map((l, i) => (
        <text key={l} x={x + w / 2} y={y + h / 2 + (i - 0.5) * 8.4} style={{ ...PANEL_TEXT, fontSize: 5.8, fontWeight: 700, fill: ink }}>{l}</text>
      ))}
      {/* the guard's glint */}
      <path d={`M ${x + 3},${y + h * 0.42} L ${x + w - 3},${y + h * 0.2}`} stroke="#ffffff" strokeOpacity={0.28} strokeWidth={2.2} />
      {fired && <text x={x + w / 2} y={y + h + 7} style={{ ...PANEL_TEXT, fontSize: 6, fill: '#e0b830' }}>DISCHARGED</text>}
    </g>
  );
}

// The fuel firewall valve switch, as the poster's fuel panel: a red placard, and a red
// cover over the switch that holds it at OPEN. The cover is lifted to reach the switch;
// lowered again, it puts the switch back to OPEN.
function FirewallSwitch({ open, up, onCover, onSet }) {
  const { x, y, w, h } = FWSW;
  const tx = x + 27, gx = x + 64;                  // the lettering, the switch
  const white = { ...PANEL_TEXT, fill: '#ffffff', fontWeight: 700 };
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={2} fill="#c4141b" />
      <Named k="firewall" x={x + 2} y={y + 3} w={50} h={36} r={2}>
        {['FUEL', 'FIREWALL', 'VALVE'].map((l, i) => (
          <text key={l} x={tx} y={y + 10 + i * 9.5} style={{ ...white, fontSize: 8.4 }}>{l}</text>
        ))}
      </Named>
      <path d={`M ${tx - 16},${y + 36.5} h 32`} stroke="#ffffff" strokeWidth={1.4} />
      {[['OPEN', true, 45], ['CLOSED', false, 70]].map(([l, v, dy]) => (
        <g key={l} style={{ cursor: 'pointer' }} onClick={() => onSet(v)}>
          <rect x={x + 2} y={y + dy - 6} width={50} height={12} fill="transparent" />
          <text x={tx} y={y + dy} style={{ ...white, fontSize: 7.6 }}>{l}</text>
        </g>
      ))}
      {/* the hinge plate, with its red spot */}
      <rect x={gx - 12} y={y + 8} width={24} height={14} rx={2} fill="#8b9098" stroke="#4d5058" strokeWidth={0.8} />
      <circle cx={gx} cy={y + 14} r={2} fill="#e8141c" />
      {up ? (
        <>
          <g style={{ cursor: 'pointer' }} onClick={() => onSet(!open)}>
            <rect x={gx - 12} y={y + 24} width={24} height={52} fill="transparent" />
            <circle cx={gx} cy={y + 50} r={9} fill="#17181d" stroke="#5b5d66" strokeWidth={1.4} />
            <path d={`M ${gx},${y + 50} v ${open ? -9 : 9}`} stroke="#b9bcc3" strokeWidth={6.5} strokeLinecap="round" />
            <circle cx={gx} cy={y + 50 + (open ? -9 : 9)} r={4.4} fill="#f1f2f4" stroke="#8d9098" strokeWidth={0.6} />
          </g>
          {/* the cover, swung up on its hinge */}
          <g style={{ cursor: 'pointer' }} onClick={onCover}>
            <rect x={gx - 11} y={y - 16} width={22} height={26} rx={3} fill="#a80f16" stroke="#5c090d" strokeWidth={1} />
            <rect x={gx - 11} y={y - 16} width={22} height={6} rx={3} fill="#e1262d" />
          </g>
        </>
      ) : (
        <g style={{ cursor: 'pointer' }} onClick={onCover}>
          <rect x={gx - 11} y={y + 20} width={22} height={64} rx={4} fill="#d91a22" stroke="#6e0a0f" strokeWidth={1} />
          <rect x={gx - 11} y={y + 20} width={22} height={7} rx={3} fill="#f04a50" />
          <path d={`M ${gx - 6},${y + 30} V ${y + 78}`} stroke="#ffffff" strokeOpacity={0.22} strokeWidth={2.4} strokeLinecap="round" />
          <rect x={gx - 11} y={y + 76} width={22} height={8} rx={3} fill="#8f0d13" />
        </g>
      )}
    </g>
  );
}

// ── Engine instruments ──
// Drawn as the cockpit poster draws the aircraft's: a round instrument for each reading on
// the grey panel. Each has a darker bowl in the middle of its face, ticks standing out from
// the bowl's rim with the figures outside them, a short white wedge of a needle from the
// hub to the rim, and the reading in a digit window (ITT, TRQ, NP, NG and FF). Oil is one
// instrument with two needles, temperature on the left scale and pressure on the right,
// read downward. Arcs and red marks are NATOPS Figure 4.2-1 (Instrument Markings): ITT
// green 400 to 790 °C, red at 790 and, dotted, the 1,090 starting limit; torque green 400
// to 1,315 lb-ft, red at 1,315 and, dotted, 1,520; propeller green 1,800 to 2,200 rpm; NG
// green 51 to 101.5 percent; oil temperature green 10 to 99 °C; oil pressure green 85 to
// 100 psi, red at 40 and 100. Bottom row as the aircraft's: oil, then fuel flow.
//
// The oil instrument has no digit window, so none is drawn: it is read off its needles.
const GP = { x: 400, y: ROW_Y + 34, w: 316, h: 420 };
const FACE_FONT = "'Trebuchet MS', Arial, Helvetica, sans-serif";
const DW = '#f4f4f4', DR = '#e8141c', DG = '#3fe06a', LCD = '#b9d840';
const PLATE = '#8d96a1', BEZEL = '#1b1c1f', DIAL = '#494b4f', BOWL = '#333538', HUB = '#56595e';
const RAD = Math.PI / 180;
const range = (a, b, st) => Array.from({ length: Math.floor((b - a) / st) + 1 }, (_, i) => a + i * st);
const faceText = (size, anchor = 'middle') => ({
  fontFamily: FACE_FONT, fontSize: size, fontWeight: 700, fill: DW, textAnchor: anchor, dominantBaseline: 'central',
});
const dialText = (size, anchor = 'middle') => ({ ...faceText(size, anchor), fontWeight: 400 });

const R = 56, CX1 = GP.x + 84, CX2 = GP.x + 232;
const ROWS = [GP.y + 74, GP.y + 210, GP.y + 346];
const A0 = -120, A1 = 120;
const DIALS = [
  { key: 'itt', name: 'I T T', unit: '°C X 100', cx: CX1, cy: ROWS[0], min: 200, max: 1200, div: 100,
    ticks: range(200, 1200, 50), major: 100, labels: range(200, 1200, 100), green: [400, 790], red: [790], dotted: [1090] },
  { key: 'trq', name: 'TRQ', unit: 'LB-FT X 100', cx: CX2, cy: ROWS[0], min: 0, max: 2100, div: 100,
    ticks: range(0, 2100, 100), major: 200, labels: range(0, 2000, 200), green: [400, 1315], red: [1315], dotted: [1520] },
  { key: 'np', name: 'N', sub: 'P', unit: 'RPM X 100', cx: CX1, cy: ROWS[1], min: 0, max: 2300, div: 100,
    ticks: range(0, 2300, 100), major: 400, labels: range(0, 2000, 400), green: [1800, 2200], red: [2200] },
  { key: 'n1', name: 'N', sub: 'G', unit: '% X 10', cx: CX2, cy: ROWS[1], min: 0, max: 110, div: 10,
    ticks: range(0, 110, 5), major: 10, labels: range(0, 110, 10), green: [51, 101.5], red: [101.5] },
  { key: 'ff', name: 'FF', unit: 'PPH X 10', cx: CX2, cy: ROWS[2], min: 0, max: 550, div: 10,
    ticks: range(0, 550, 10), major: 50, labels: range(0, 550, 50), rim: true },
].map(d => ({ ...d, a0: A0, a1: A1 }));
// The oil instrument's two scales: temperature up the left, pressure down the right.
const OIL = { cx: CX1, cy: ROWS[2] };
const OIL_SCALES = [
  { key: 'oilT', ...OIL, long: true, min: 0, max: 120, a0: -125, a1: -23, div: 10,
    ticks: range(0, 120, 10), major: 50, labels: [0, 50, 100], green: [10, 99], red: [99] },
  { key: 'oilP', ...OIL, long: true, min: 0, max: 150, a0: 152, a1: 27, div: 10,
    ticks: range(0, 150, 10), major: 50, labels: [0, 50, 100, 150], green: [85, 100], red: [40, 100] },
];
const NEEDLES = [...DIALS, ...OIL_SCALES];
// Its two legends, at the foot of the face.
const OIL_LEGENDS = [[-R * 0.2, 'TEMP', '°C X 10'], [R * 0.2, 'PRESS', 'PSI X 10']];

const dialAngle = (d, v) => d.a0 + ((Math.max(d.min, Math.min(d.max, v)) - d.min) / (d.max - d.min)) * (d.a1 - d.a0);
const polar = (d, r, a) => [d.cx + r * Math.sin(a * RAD), d.cy - r * Math.cos(a * RAD)];
const xy = p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
const arcTo = (d, r, a0, a1) =>
  `A ${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${xy(polar(d, r, a1))}`;
const arcD = (d, r, v0, v1) => `M ${xy(polar(d, r, dialAngle(d, v0)))} ${arcTo(d, r, dialAngle(d, v0), dialAngle(d, v1))}`;
const radial = (d, a, r0, r1) => `M ${xy(polar(d, r0, a))} L ${xy(polar(d, r1, a))}`;

// The bowl's rim, the ticks standing out from it, and the figures outside the ticks.
const R_RIM = R * 0.6, R_MINOR = R * 0.69, R_MAJOR = R * 0.76, R_LABEL = R * 0.86, R_GREEN = R * 0.65;

// One scale: its green band, ticks, figures and red marks.
const scale = d => (
  <g key={d.key}>
    {d.green && <path d={arcD(d, R_GREEN, d.green[0], d.green[1])} fill="none" stroke={DG} strokeWidth={R * 0.1} />}
    {d.rim && <path d={arcD(d, R_RIM, d.min, d.max)} fill="none" stroke={DW} strokeWidth={1.2} />}
    {d.ticks.map(v => {
      const major = v % d.major === 0;
      return <path key={v} d={radial(d, dialAngle(d, v), R_RIM, major ? R_MAJOR : R_MINOR)} stroke={DW} strokeWidth={major ? 1.7 : 1.1} />;
    })}
    {d.labels.map(v => {
      const [x, y] = polar(d, R_LABEL, dialAngle(d, v));
      return <text key={v} x={x} y={y} style={dialText(9)}>{v / d.div}</text>;
    })}
    {(d.red ?? []).map(v => {
      const a = dialAngle(d, v);
      // A red wedge, wider at its outer end.
      return <path key={v} d={`M ${xy(polar(d, R_RIM + 1, a - 1.5))} L ${xy(polar(d, R * 0.77, a - 3))} L ${xy(polar(d, R * 0.77, a + 3))} L ${xy(polar(d, R_RIM + 1, a + 1.5))} Z`} fill={DR} />;
    })}
    {(d.dotted ?? []).map(v => (
      <path key={v} d={radial(d, dialAngle(d, v), R_RIM + 1, R * 0.8)} stroke={DR} strokeWidth={2.6} strokeDasharray="2.6 1.8" />
    ))}
  </g>
);

// The darker bowl: round the scale, and closed under the hub by a shallow curve.
const bowl = d => (
  <path d={`M ${xy(polar(d, R_RIM, d.a0 - 2))} ${arcTo(d, R_RIM, d.a0 - 2, d.a1 + 2)} Q ${d.cx},${d.cy + R * 0.2} ${xy(polar(d, R_RIM, d.a0 - 2))} Z`}
    fill={BOWL} />
);
// The oil instrument's two: a lobe behind each scale, meeting at the hub.
const lobe = d => {
  const lo = Math.min(d.a0, d.a1) - 6, hi = Math.max(d.a0, d.a1) + 6;
  return <path key={d.key} d={`M ${d.cx},${d.cy} L ${xy(polar(d, R_RIM, lo))} ${arcTo(d, R_RIM, lo, hi)} Z`} fill={BOWL} />;
};

// The instrument's case: four panel screws, the bezel and the face.
const dialCase = ({ cx, cy }) => (
  <g>
    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => {
      const x = cx + sx * (R + 4), y = cy + sy * (R + 4);
      return (
        <g key={`${sx}${sy}`}>
          <circle cx={x} cy={y} r={3.4} fill="#b9c0c7" stroke="#4d535a" strokeWidth={0.8} />
          <path d={`M ${x - 2},${y} h 4 M ${x},${y - 2} v 4`} stroke="#4d535a" strokeWidth={0.9} />
        </g>
      );
    })}
    <circle cx={cx} cy={cy} r={R + 6} fill="#2e3034" stroke="#101113" strokeWidth={1} />
    <circle cx={cx} cy={cy} r={R + 2.5} fill={BEZEL} />
    <circle cx={cx} cy={cy} r={R} fill={DIAL} />
  </g>
);

const LCD_W = R * 0.78, LCD_H = R * 0.24, LCD_Y = R * 0.43;
const DISPLAY_BACK = (
  <g>
    <rect x={GP.x} y={GP.y} width={GP.w} height={GP.h} rx={6} fill={PLATE} stroke="#5d656e" strokeWidth={1.4} />
    {DIALS.map(d => (
      <g key={d.key}>
        {dialCase(d)}
        {bowl(d)}
        {scale(d)}
        <text x={d.cx} y={d.cy + R * 0.33} style={{ ...dialText(5.2), letterSpacing: '0.02em' }}>{d.unit}</text>
        <rect x={d.cx - LCD_W / 2} y={d.cy + LCD_Y} width={LCD_W} height={LCD_H} rx={2} fill="#15171a" stroke="#0b0c0d" strokeWidth={0.8} />
        <text x={d.cx} y={d.cy + R * 0.81} style={{ ...dialText(8.5), letterSpacing: '0.04em' }}>
          {d.name}{d.sub && <tspan dy={2.6} style={{ fontSize: 6.2 }}>{d.sub}</tspan>}
        </text>
      </g>
    ))}
    {dialCase(OIL)}
    {OIL_SCALES.map(lobe)}
    {OIL_SCALES.map(scale)}
    <text x={OIL.cx} y={OIL.cy - R * 0.58} style={{ ...dialText(7.5), letterSpacing: '0.04em' }}>OIL</text>
    {OIL_LEGENDS.map(([dx, a, b]) => (
      <g key={a}>
        <text x={OIL.cx + dx} y={OIL.cy + R * 0.72} style={dialText(4.6)}>{a}</text>
        <text x={OIL.cx + dx} y={OIL.cy + R * 0.82} style={dialText(4.2)}>{b}</text>
      </g>
    ))}
  </g>
);
// Over the needles: the hub each needle comes from.
const DISPLAY_FRONT = (
  <g>
    {[...DIALS, OIL].map(d => (
      <circle key={`${d.cx}${d.cy}`} cx={d.cx} cy={d.cy} r={R * 0.23} fill={HUB} stroke="#3a3c40" strokeWidth={0.8} />
    ))}
  </g>
);

const shown = (key, v) => (key === 'n1' ? v.toFixed(1) : String(Math.round(v)));
// A needle pointing straight up, turned to its reading: broad at the hub, its point at the rim.
const wedge = (d, r1, hw) => `M ${d.cx},${d.cy - r1} L ${d.cx - hw},${d.cy - R * 0.2} L ${d.cx + hw},${d.cy - R * 0.2} Z`;

function Instruments({ s }) {
  return (
    <g>
      {DISPLAY_BACK}
      {/* Turned every frame by the page's loop from the unrounded value. */}
      {NEEDLES.map(d => (
        <path key={d.key} data-needle={d.key} d={wedge(d, d.long ? R * 0.74 : R * 0.62, R * 0.085)}
          fill={DW} stroke="#1b1d20" strokeWidth={0.4}
          transform={`rotate(${dialAngle(d, s[d.key]).toFixed(2)} ${d.cx} ${d.cy})`} />
      ))}
      {DISPLAY_FRONT}
      {DIALS.map(d => (
        <text key={d.key} x={d.cx + LCD_W / 2 - 3} y={d.cy + LCD_Y + LCD_H / 2 + 0.5}
          style={{ ...faceText(LCD_H * 0.82, 'end'), fontFamily: "'Consolas', 'Courier New', monospace", fill: LCD }}>
          {shown(d.key, s[d.key])}
        </text>
      ))}
    </g>
  );
}

// ── Annunciators, laid out as the cockpit poster's panel: the FAULT WARNING flasher at
// the left over PRESS TO RESET, then one engine's lights in the order of the panel's
// lower row (FIRE, IGN IND, CHIP DETECT, AUTO IGNITION ARM), each a black cell with its
// legend in the light's colour, dim when out. The legends carry no LH or RH: the engine
// drawn is either. ──
const ANN_COL = { warn: '#f2453d', caution: '#f0b323', advisory: '#3fbf78' };
const ANN_OUT = 0.28;                    // a light that is out still shows its colour, dimmed
const ANN_Y = ROW_Y - 6, ANN_W = 61, ANN_H = 26;
const FAULT = { x: GP.x, y: ROW_Y - 14, w: 56, h: 42 };
const ANNS = [
  { key: 'fire', kind: 'warn', lines: ['FIRE'] },
  { key: 'ignInd', kind: 'caution', lines: ['IGN IND'] },
  { key: 'chip', kind: 'warn', lines: ['CHIP', 'DETECT'] },
  { key: 'autoArmed', kind: 'advisory', lines: ['AUTO', 'IGNITION ARM'] },
].map((a, i) => ({ ...a, x: GP.x + 64 + i * (ANN_W + 2) }));
const ANN_TEXT = {
  fontFamily: PANEL_FONT, fontSize: 10, fontWeight: 700, fontStretch: 'condensed', letterSpacing: '-0.01em',
  textAnchor: 'middle', dominantBaseline: 'central',
};

function Ann({ a, on }) {
  return (
    <g>
      <rect x={a.x} y={ANN_Y} width={ANN_W} height={ANN_H} rx={2.5} fill="#0b0b0d" stroke="#2a2a2e" strokeWidth={1} />
      <rect x={a.x + 2.5} y={ANN_Y + 2.5} width={ANN_W - 5} height={ANN_H - 5} rx={2} fill="none" stroke="#1d1e22" strokeWidth={0.8} />
      {a.lines.map((l, i) => (
        <text key={l} x={a.x + ANN_W / 2} y={ANN_Y + ANN_H / 2 + (i - (a.lines.length - 1) / 2) * 9.6}
          textLength={l.length > 9 ? ANN_W - 9 : undefined} lengthAdjust="spacingAndGlyphs"
          style={{ ...ANN_TEXT, fill: ANN_COL[a.kind], opacity: on ? 1 : ANN_OUT }}>{l}</text>
      ))}
    </g>
  );
}

// The FAULT WARNING flasher: a red lens with a dark legend in a grey surround, PRESS TO
// RESET lettered under it.
function FaultWarning({ on }) {
  const { x, y, w, h } = FAULT;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={3} fill="#4b4e55" stroke="#2a2c31" strokeWidth={1} />
      <rect x={x + 5} y={y + 4} width={w - 10} height={21} rx={2.5} fill="#16171a" />
      <rect x={x + 7} y={y + 6} width={w - 14} height={17} rx={2} fill={on ? ANN_COL.warn : '#6b2422'}
        style={on ? { animation: 't44EngFlash 0.5s steps(1) infinite' } : undefined} />
      {['FAULT', 'WARNING'].map((l, i) => (
        <text key={l} x={x + w / 2} y={y + 14.5 + (i - 0.5) * 7.4} style={{ ...ANN_TEXT, fontSize: 7.4, fill: '#1a0504' }}>{l}</text>
      ))}
      {['PRESS', 'TO RESET'].map((l, i) => (
        <text key={l} x={x + w / 2} y={y + 33.5 + (i - 0.5) * 6.4} style={{ ...ANN_TEXT, fontSize: 6, fill: '#ecebf2' }}>{l}</text>
      ))}
    </g>
  );
}

const KEYFRAMES = `
  @keyframes t44EngFlame {
    0%, 100% { transform: scale(1, 0.8); opacity: 0.8; }
    35% { transform: scale(1.08, 1.15); opacity: 1; }
    70% { transform: scale(0.94, 0.92); opacity: 0.88; }
  }
  @keyframes t44EngFlash { 0% { opacity: 1; } 50% { opacity: 0.25; } }
`;

// Flames round the gas generator case, while a fire burns.
const FLAME_AT = [
  [462, 1, 30, 9], [496, 1, 46, 12], [532, 1, 34, 10], [566, 1, 50, 13], [604, 1, 30, 9], [636, 1, 22, 7],
  [520, -1, 22, 8], [576, -1, 30, 10], [612, -1, 20, 7],
];
const tongue = (x, y, sg, h, w) =>
  `M ${x - w},${y} C ${x - w},${y - sg * h * 0.45} ${x - w * 0.25},${y - sg * h * 0.6} ${x},${y - sg * h} `
  + `C ${x + w * 0.25},${y - sg * h * 0.6} ${x + w},${y - sg * h * 0.45} ${x + w},${y} Z`;
const FLAMES = (
  <g style={{ pointerEvents: 'none' }}>
    {FLAME_AT.map(([x, sg, h, w], k) => {
      const y = CY - sg * 122;
      return (
        <g key={k} style={{
          transformOrigin: `${x}px ${y}px`,
          animation: `t44EngFlame ${0.42 + (k % 4) * 0.09}s ease-in-out ${-(k * 0.13).toFixed(2)}s infinite`,
        }}>
          <path d={tongue(x, y, sg, h, w)} fill="#e8481c" />
          <path d={tongue(x, y, sg, h * 0.62, w * 0.6)} fill="#f79a1e" />
          <path d={tongue(x, y, sg, h * 0.32, w * 0.32)} fill="#ffe066" />
        </g>
      );
    })}
  </g>
);

// A red cross over a part that has failed.
const Failed = ({ x, y, r = 9 }) => (
  <path d={`M ${x - r},${y - r} L ${x + r},${y + r} M ${x + r},${y - r} L ${x - r},${y + r}`}
    stroke={C.warningText} strokeWidth={2.4} strokeLinecap="round" style={{ pointerEvents: 'none' }} />
);

// The three fire detectors of a nacelle (NATOPS §2.5): forward nacelle and exhaust
// outlets, upper accessory area, lower accessory area.
const DETECTORS = [[322, 96], [792, 134], [726, 358]];

// ─────────────────────────────────────────────────────────────────────────────
//  What the page draws, rounded so a settled engine stops committing
// ─────────────────────────────────────────────────────────────────────────────
const IDLE_N1 = 52, IDLE_NP = 973;

function snapshot(m, tComb) {
  const v = M.view(m);
  const tcd = AMB + 330 * Math.pow(v.n1 / 100, 1.6);
  const hot = Math.max(tcd, v.itt);
  return {
    ...v,
    n1: Math.round(v.n1 * 10) / 10, itt: Math.round(v.itt), np: Math.round(v.np), trq: Math.round(v.trq),
    ff: Math.round(v.ff), oilP: Math.round(v.oilP), oilT: Math.round(v.oilT),
    starterT: Math.floor(v.starterT),
    bleedOpen: v.bleed > 0.05,
    bleed: undefined, faults: undefined, lights: undefined,
    ...Object.fromEntries(M.RUN_FAULTS.map(f => [`f_${f}`, !!v.faults[f]])),
    ...Object.fromEntries(Object.entries(v.lights).map(([k, on]) => [`l_${k}`, on])),
    cAxial: tempColor(AMB + (tcd - AMB) * 0.75),
    cImp: tempColor(AMB + (tcd - AMB) * 0.9),
    cAnn: tempColor(tcd),
    cComb: tempColor(tComb),
    cCt: tempColor(hot),
    cPt: tempColor(Math.max(tcd, v.itt - 60)),
    cExh: tempColor(Math.max(AMB, v.itt - 150)),
  };
}
const sameSnap = (a, b) => Object.keys(a).every(k => a[k] === b[k]);

const SIMS = [
  ['noRotation', 'No Rotation', 'caution'], ['noFuel', 'No Fuel Flow', 'caution'],
  ['noLightoff', 'No Light-Off', 'caution'], ['flameout', 'Flameout', 'warn'],
  ['edfp', 'Fuel Pump', 'warn'], ['fire', 'Engine Fire', 'warn'],
  ['jam', 'Jammed Lever', 'caution'], ['bleed', 'Bleed Valve', 'caution'],
];

function T44CEngineDiagram() {
  const model = useRef(null);
  const comb = useRef(AMB);
  if (!model.current) model.current = M.initial();
  const [s, setS] = useState(() => snapshot(model.current, comb.current));
  const [infoKey, setInfoKey] = useState(null);
  const closeInfo = useCallback(() => setInfoKey(null), []);
  const [hover, setHover] = useState(null);
  const svgEl = useRef(null);
  const [coverUp, setCoverUp] = useState(false);   // the firewall valve switch's red cover

  const parts = useMemo(() => ({
    open: k => setInfoKey(k),
    name: (k, at) => setHover(k ? { title: T44C_ENGINE_INFO[k]?.short ?? T44C_ENGINE_INFO[k]?.title ?? '', ...at } : null),
  }), []);

  // A control changes the model, then the page is told at once.
  const act = useCallback(fn => {
    model.current = fn(model.current);
    setS(snapshot(model.current, comb.current));
  }, []);
  const ctl = c => act(m => M.control(m, c));

  useEffect(() => {
    // The model steps every frame and the needles follow it; the rest of the page is
    // committed at most 20 times a second.
    const COMMIT = 1 / 20;
    let raf, last = performance.now(), acc = 0, shownSnap = null;
    const tick = now => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (dt <= 0) return;
      const m = M.step(model.current, dt);
      model.current = m;
      const r = M.readings(m);
      const lit = m.eng.engines[M.SIDE].lit;
      const tcd = AMB + 330 * Math.pow(r.n1 / 100, 1.6);
      comb.current += ((lit ? r.itt + 400 : Math.max(tcd, r.itt)) - comb.current) * Math.min(1, 2 * dt);
      const el = svgEl.current;
      if (el) {
        NEEDLES.forEach(d => {
          const n = el.querySelector(`[data-needle="${d.key}"]`);
          if (n) n.setAttribute('transform', `rotate(${dialAngle(d, r[d.key]).toFixed(2)} ${d.cx} ${d.cy})`);
        });
      }
      acc += dt;
      if (acc < COMMIT) return;
      acc = 0;

      const v = M.view(m);
      const wobble = v.stalling ? 0.6 + 0.4 * Math.sin(m.t * 9) : 1;
      const rates = {
        n1: r.n1 / IDLE_N1, np: r.np / IDLE_NP, air: (r.n1 / IDLE_N1) * wobble,
        fuel: 1, bleed: 0.4 + r.n1 / IDLE_N1,
      };
      if (el) el.querySelectorAll(`.${ANIM}`).forEach(n => {
        const rate = rates[n.dataset.g] ?? 0;
        const as = n.getAnimations();
        if (as.length === 0) attach(n, rate);
        else as[0].playbackRate = rate;
      });

      const next = snapshot(m, comb.current);
      if (!shownSnap || !sameSnap(shownSnap, next)) { shownSnap = next; setS(next); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const info = infoKey && T44C_ENGINE_INFO[infoKey];
  const fuelIn = s.firewall;
  const fuelPumped = s.fuelToScu;
  const fuelNoz = s.fuelOn && s.turning;
  const overLimit = s.starterT >= M.STARTER_LIMIT_S;

  return (
    <DiagramShell
      keyframes={KEYFRAMES}
      attribution={null}
      tabLabels={{ eicas: 'Annunciators' }}
      briefing={{
        verbatim: T44C_ENGINE_VERBATIM, numbers: T44C_ENGINE_NUMBERS, eicas: T44C_ENGINE_ANNUNCIATORS, eps: T44C_ENGINE_EPS,
        sortMemoryFirst: true, conditionalSteps: true, valueMinWidth: 150,
      }}
      sims={SIMS.map(([id, label, kind], i) => ({
        // A fire that has been put out no longer shows as on: the next click lights it again.
        active: M.START_FAULTS.includes(id) ? s.armed === id : id === 'fire' ? s.fire : s[`f_${id}`],
        onClick: () => act(m => (id === 'fire' && s.f_fire && !s.fire ? M.toggle(M.toggle(m, id), id) : M.toggle(m, id))),
        label, kind, col: (i % 4) + 1, row: Math.floor(i / 4) + 1,
      }))}
    >
      <>
        {info?.items?.length > 0 && <InfoModal {...info} onClose={closeInfo} theme={C} {...(info.photos ? PHOTO_SIZE : null)} />}

        <svg ref={svgEl} viewBox={`0 0 ${VB_W} ${VB_H}`} width="100%" style={{ display: 'block' }}
          onMouseLeave={() => setHover(null)}>
        <PartCtx.Provider value={parts}>
          <defs>
            <linearGradient id="t44EngAxialTemp" gradientUnits="userSpaceOnUse" x1={630} x2={546} y1={0} y2={0}>
              <stop offset="0" stopColor={C_AMB} />
              <stop offset="1" stopColor={s.cAxial} />
            </linearGradient>
          </defs>

          {/* ══════════════ CASING AND GAS PATH ══════════════ */}
          <path d={outline(CASING)} fill={C.engineFill} stroke={C.engineStroke} strokeWidth={1.6} strokeLinejoin="round" />
          <g stroke={C.engineStroke} strokeWidth={0.9} strokeLinejoin="round">
            <path d={both(G_INLET)} fill={C_AMB} />
            <path d={both(G_AXIAL)} fill="url(#t44EngAxialTemp)" />
            <path d={both(G_IMPELLER)} fill={s.cImp} />
            <path d={both(G_ANNULUS)} fill={s.cAnn} />
            <path d={both(G_COMB)} fill={s.cComb} stroke={C.text} strokeWidth={1.2} />
            <path d={both(G_CT)} fill={s.cCt} />
            <path d={both(G_PT)} fill={s.cPt} />
            <path d={both(G_EXHAUST)} fill={s.cExh} />
          </g>
          {/* The circular screen round the air intake */}
          {[1, -1].map(sg => (
            <line key={sg} x1={642} y1={CY - sg * 124} x2={672} y2={CY - sg * 124}
              stroke={C.text} strokeWidth={2.2} strokeDasharray="2 2" />
          ))}

          {AIR_FLOW}
          {s.fire && FLAMES}
          {ARROWS}
          {ROTORS}

          {/* ══════════════ COMPRESSOR BLEED VALVE ══════════════ */}
          {/* At the 5-o'clock position: open at low N1, closed by about 75 percent. */}
          <Named k="bleedvalve" x={BLEED.x - 11} y={BLEED.y - 2} w={22} h={18} r={3}>
            <rect x={BLEED.x - 3} y={CY + 70} width={6} height={54} fill={s.cImp} stroke={C.engineStroke} strokeWidth={0.8} />
            <rect x={BLEED.x - 9} y={BLEED.y} width={18} height={12} rx={2}
              fill={s.bleedOpen ? C.boxAlt : C.box} stroke={s.bleedOpen ? C.accentInk : C.text} strokeWidth={1.2} />
            {!s.bleedOpen && <path d={`M ${BLEED.x - 9},${BLEED.y + 6} H ${BLEED.x + 9}`} stroke={C.text} strokeWidth={2} />}
            {s.bleedOpen && s.turning && (
              <Dashes d={`M ${BLEED.x},${BLEED.y + 12} V ${BLEED.y + 30}`} g="bleed" color={C.text} w={1.4} dash="4 4" p={8} ms={500} />
            )}
            {s.f_bleed && <Failed x={BLEED.x} y={BLEED.y + 6} r={8} />}
          </Named>
          <Lbl x={BLEED.x + 14} y={BLEED.y + 12} lines={['BLEED', 'VALVE']} size={7} lh={8.5} anchor="start" />

          {/* ══════════════ FUEL AND IGNITION ══════════════ */}
          {[[FUEL_IN, fuelIn], [FUEL_FCU, fuelIn], [FUEL_SCU, fuelPumped], [FUEL_NOZ, fuelNoz]].map(([d, on], i) => (
            <g key={i}>
              <path d={d} fill="none" stroke={on ? C.fuelLine : C.stroke} strokeWidth={3} strokeLinejoin="round" />
              {/* Fuel moves in every run only while it is leaving the nozzles. */}
              {on && fuelNoz && <Dashes d={d} g="fuel" w={1.3} dash="6 5" p={11} ms={520} />}
            </g>
          ))}
          <path d="M 868,410 l 8,-4 v 8 Z" fill={C.muted} />

          <Named k="firewall" cx={FWV.x} cy={FWV.y} rc={8}>
            <circle cx={FWV.x} cy={FWV.y} r={7} fill={s.firewall ? C.box : C.warningTint} stroke={C.text} strokeWidth={1.1} />
            <path d={s.firewall ? `M ${FWV.x},${FWV.y - 5} V ${FWV.y + 5}` : `M ${FWV.x - 5},${FWV.y} H ${FWV.x + 5}`} stroke={C.text} strokeWidth={1.8} />
          </Named>

          {[1, -1].map(sg => {
            const y = r => CY + sg * r;
            return (
              <Named key={sg} k="fuelnozzle" x={438} y={Math.min(y(104), y(132))} w={16} h={28} r={3}>
                <path d={`M 440,${y(130)} V ${y(112)} L 446,${y(106)} L 452,${y(112)} V ${y(130)} Z`}
                  fill={C.box} stroke={C.text} strokeWidth={1.1} strokeLinejoin="round" />
                {fuelNoz && (
                  <path d={`M 446,${y(105)} L 439,${y(93)} M 446,${y(105)} L 446,${y(91)} M 446,${y(105)} L 453,${y(93)}`}
                    stroke={C.fuelLine} strokeWidth={1.2} strokeDasharray="2 2" />
                )}
              </Named>
            );
          })}

          <Named k="scu" x={SCU.x} y={SCU.y} w={SCU.w} h={SCU.h} r={3}>
            <rect x={SCU.x} y={SCU.y} width={SCU.w} height={SCU.h} rx={3}
              fill={s.cond === 'cutoff' ? C.boxAlt : C.box} stroke={C.text} strokeWidth={1.2} />
            <text x={SCU.x + SCU.w / 2} y={SCU.y + SCU.h / 2 + 0.5} style={{ ...T.sym, fontSize: 6.5 }}>START CONTROL</text>
          </Named>

          <Named k="igniter" x={470} y={CY + 108} w={20} h={40} r={3}>
            <rect x={478} y={CY + 108} width={4} height={28} fill={C.box} stroke={C.text} strokeWidth={1} />
            <rect x={470} y={CY + 136} width={20} height={12} rx={2} fill={C.box} stroke={C.text} strokeWidth={1.1} />
            {s.igniters && (
              <path d={`M 480,${CY + 98} l 2.5,5 5,1 -4,3.5 1,5.5 -4.5,-3 -4.5,3 1,-5.5 -4,-3.5 5,-1 Z`}
                fill={C.signalLive} stroke={C.text} strokeWidth={0.6} />
            )}
          </Named>

          {/* ══════════════ POWER SECTION ══════════════ */}
          <Named k="rgb" x={RGB.x} y={CY - RGB.r} w={RGB.w} h={RGB.r * 2} r={4}>
            <rect x={RGB.x} y={CY - RGB.r} width={RGB.w} height={RGB.r * 2} rx={4}
              fill={C.metalFill} stroke={C.text} strokeWidth={1.2} />
            {RGB_GEARS}
            <Lbl x={RGB.x + RGB.w / 2} y={CY - 60} lines={['REDUCTION GEARBOX', 'TWO-STAGE PLANETARY 15:1']} size={7.5} lh={9.5} />
          </Named>
          <Named k="propshaft" x={44} y={CY - 22} w={52} h={44} r={3} />
          <Named k="torque" x={226} y={CY - 110} w={16} h={28} r={3}>
            <path d={`M 229,${CY - 82} L 233,${CY - 108} L 240,${CY - 107} L 237,${CY - 82} Z`}
              fill={C.box} stroke={C.text} strokeWidth={1.1} strokeLinejoin="round" />
          </Named>
          <Named k="chipdetector" x={166} y={CY + 76} w={24} h={22} r={2}>
            <rect x={166} y={CY + 82} width={24} height={14} rx={2}
              fill={s.f_chip ? C.warningTint : C.box} stroke={s.f_chip ? C.warningText : C.text} strokeWidth={1.1} />
            <path d={`M 173,${CY + 82} v -6 M 183,${CY + 82} v -6`} stroke={s.f_chip ? C.warningText : C.text} strokeWidth={1.8} />
          </Named>

          {/* ══════════════ ACCESSORY SECTION ══════════════ */}
          <Named k="agb" x={AGB.x} y={CY - AGB.r} w={AGB.w} h={AGB.r * 2} r={8}>
            <rect x={AGB.x} y={CY - AGB.r} width={AGB.w} height={AGB.r * 2} rx={8}
              fill={C.metalFill} stroke={C.text} strokeWidth={1.3} />
            <rect x={AGB.x} y={CY - AGB.r} width={38} height={AGB.r * 2} rx={8}
              fill={s.f_oil ? C.warningTint : C.tankFill} stroke={C.text} strokeWidth={1.1} />
            {AGB_GEARS}
            <Lbl x={AGB.x + 19} y={CY - 54} lines={['OIL', 'TANK']} size={7.5} lh={9} />
          </Named>
          <Named k="fuelheater" x={HEATER.x} y={HEATER.y} w={HEATER.w} h={HEATER.h} r={3}>
            <rect x={HEATER.x} y={HEATER.y} width={HEATER.w} height={HEATER.h} rx={3} fill={C.box} stroke={C.text} strokeWidth={1.1} />
            <Lbl x={HEATER.x + HEATER.w / 2} y={HEATER.y + 9.5} lines={['OIL TO FUEL', 'HEATER']} size={6.5} lh={8} />
          </Named>
          <Named k="startergen" x={SG.x} y={SG.y} w={SG.w} h={SG.h} r={4}>
            <rect x={SG.x} y={SG.y} width={SG.w} height={SG.h} rx={4}
              fill={s.starter !== 'off' ? C.cautionTint : C.box} stroke={C.text} strokeWidth={1.2} />
            <Lbl x={SG.x + SG.w / 2} y={SG.y + 20} lines={['STARTER/', 'GENERATOR']} size={7.5} lh={9} />
          </Named>
          <Named k="edfp" x={EDFP.x} y={EDFP.y} w={EDFP.w} h={EDFP.h} r={4}>
            <rect x={EDFP.x} y={EDFP.y} width={EDFP.w} height={EDFP.h} rx={4}
              fill={s.f_edfp ? C.warningTint : C.box} stroke={C.text} strokeWidth={1.2} />
            <Lbl x={EDFP.x + EDFP.w / 2} y={EDFP.y + 12.5} lines={['ENGINE-DRIVEN', 'FUEL PUMP']} size={6.8} lh={8.5} />
            {s.f_edfp && <Failed x={EDFP.x + EDFP.w / 2} y={EDFP.y + EDFP.h / 2} r={10} />}
          </Named>
          <Named k="fcu" x={FCU.x} y={FCU.y} w={FCU.w} h={FCU.h} r={4}>
            <rect x={FCU.x} y={FCU.y} width={FCU.w} height={FCU.h} rx={4}
              fill={s.f_jam ? C.cautionTint : C.box} stroke={C.text} strokeWidth={1.2} />
            <Lbl x={FCU.x + FCU.w / 2} y={FCU.y + 12.5} lines={['FUEL CONTROL', 'UNIT']} size={6.8} lh={8.5} />
          </Named>

          {/* ══════════════ FIRE DETECTORS ══════════════ */}
          {DETECTORS.map(([x, y], i) => (
            <Named key={i} k="firedet" cx={x} cy={y} rc={8}>
              <circle cx={x} cy={y} r={6} fill={s.fire ? '#ff2a1f' : C.box} stroke={s.fire ? C.warningText : C.text} strokeWidth={1.1} />
              <circle cx={x} cy={y} r={2} fill={s.fire ? '#ffffff' : C.text} />
            </Named>
          ))}
          <Lbl x={322} y={84} lines={['FIRE DETECTOR']} size={6.5} fill={C.muted} anchor="middle" />

          {/* ══════════════ CLICK TARGETS ON THE GAS PATH ══════════════ */}
          {[1, -1].map(sg => {
            const top = r => (sg > 0 ? CY - r : CY + r);
            const band = (r0, r1) => ({ y: Math.min(top(r0), top(r1)), h: Math.abs(r1 - r0) });
            return (
              <g key={sg}>
                <Named k="airinlet" x={632} {...band(30, 150)} w={40} r={4} />
                <Named k="combustionchamber" x={456} {...band(80, 112)} w={58} r={4} />
                <Named k="exhaust" x={268} {...band(42, 134)} w={116} r={4} />
              </g>
            );
          })}
          <Named k="axialcompressor" x={550} y={CY - 76} w={80} h={152} r={4} />
          <Named k="centrifugalcompressor" x={518} y={CY - 66} w={26} h={132} r={4} />
          <Named k="compressorturbine" x={444} y={CY - 78} w={20} h={156} r={4} />
          <Named k="powerturbine" x={392} y={CY - 80} w={24} h={160} r={4} />

          <Named k="itt" x={424} y={CY - 62} w={18} h={124} r={3}>
            {[1, -1].map(sg => (
              <g key={sg}>
                <path d={`M 432,${CY + sg * 8} V ${CY + sg * 54}`} stroke={C.text} strokeWidth={1.4} />
                <circle cx={432} cy={CY + sg * 57} r={3.4} fill={C.box} stroke={C.text} strokeWidth={1.3} />
              </g>
            ))}
            <text x={432} y={CY} style={{ ...T.sym, fontSize: 7.5 }}>ITT</text>
          </Named>

          {/* ══════════════ CONTROL RUNS ══════════════ */}
          {/* The start switch to the starter and, at ON, to the igniters; the autoignition
              switch to the igniters; the condition lever to the start control unit. */}
          <El d={`M ${SW_X - 18},${PANEL.y} V 446 H 874 V ${SG.y + 23} H ${SG.x + SG.w}`} live={s.starter !== 'off'} />
          <El d={`M ${SW_X},${PANEL.y} V 438 H ${SW_X + 18}`} live={s.starter === 'on'} />
          <El d={`M ${SW_X + 18},${PANEL.y} V 438`} live={s.autoIgn && s.igniters && s.starter !== 'on'} />
          <El d={`M ${SW_X + 18},438 H 480 V ${CY + 148}`} live={s.igniters} />
          <Mech d={`M ${LEVER_X.cond},${PANEL.y} V 428 H ${SCU.x + SCU.w / 2} V ${SCU.y + SCU.h}`} />
          {/* The power lever's own run, to the fuel control unit: jammed, it is the one that
              no longer moves, and the condition lever's still shuts the fuel off. */}
          <Mech d={LINKAGE} />
          {s.f_jam && <path d={LINKAGE} fill="none" stroke={C.cautionText} strokeWidth={1.6} strokeDasharray="12 6" />}
          {s.f_jam && <Failed x={LINK_X} y={372} r={7} />}
          <Lbl x={730} y={464} lines={['POWER LEVER LINKAGE']} size={6.5} fill={C.muted} anchor="start" />
          <Lbl x={642} y={419} lines={['CONDITION LEVER LINKAGE']} size={6.5} fill={C.muted} anchor="start" />

          {/* ══════════════ COCKPIT ══════════════ */}
          {QUADRANT}
          <Placard k="powerlever" x={LEVER_X.pwr} y={PANEL.y + 22} w={44}>POWER</Placard>
          <Placard k="proplever" x={LEVER_X.prop} y={PANEL.y + 22} w={38}>PROP</Placard>
          <Placard k="condlever" x={LEVER_X.cond} y={PANEL.y + 22} w={60}>CONDITION</Placard>
          <Lever svg={svgEl} x={LEVER_X.pwr} value={s.pwr} toY={pwrY} fromY={pwrAt} bottom={PWR_BOTTOM} onChange={v => ctl({ pwr: v })} />
          <Lever svg={svgEl} x={LEVER_X.prop} value={s.prop} toY={propY} fromY={propAt} onChange={v => ctl({ prop: v })} />
          <Lever svg={svgEl} x={LEVER_X.cond} value={s.cond} toY={condY} fromY={condAt} onChange={v => { if (v !== s.cond) ctl({ cond: v }); }} />
          {s.f_jam && <text x={LEVER_X.pwr - 24} y={(TOP + PWR_IDLE) / 2} transform={`rotate(-90 ${LEVER_X.pwr - 24} ${(TOP + PWR_IDLE) / 2})`} style={{ ...ZONE, fill: ANN_COL.caution }}>JAMMED</text>}

          <Toggle k="startswitch" y={SW_Y.start} title="IGN & ENG START" opts={START_OPTS} value={s.starter} onSet={v => ctl({ starter: v })} />
          <Toggle k="autoign" y={SW_Y.autoIgn} title="ENG AUTO IGN" collar opts={AUTO_OPTS} value={s.autoIgn} onSet={v => ctl({ autoIgn: v })} />
          <FirewallSwitch open={s.firewall} up={coverUp || !s.firewall}
            onCover={() => { if (coverUp || !s.firewall) { setCoverUp(false); if (!s.firewall) ctl({ firewall: true }); } else setCoverUp(true); }}
            onSet={v => { if (v !== s.firewall) { setCoverUp(true); ctl({ firewall: v }); } }} />

          <Placard k="fireext" x={EXT.x + EXT.w / 2} y={EXT.y - 12} w={96}>FIRE EXTINGUISHER</Placard>
          <FireExt lit={s.l_fireExt} fired={s.extFired} onPush={() => ctl({ ext: true })} />

          {[['QUICK START', () => act(() => M.running())], ['QUICK SHUTDOWN', () => act(() => M.initial())]].map(([label, fn], i) => (
            <g key={label} className="dgm-hot" onClick={fn}>
              <rect x={PANEL.x + i * 176} y={PANEL.y + PANEL.h + 10} width={168} height={26} rx={3} fill={C.boxAlt} stroke={C.accentInk} strokeWidth={1.1} />
              <text x={PANEL.x + i * 176 + 84} y={PANEL.y + PANEL.h + 23} style={{ ...T.sym, fontSize: 8, letterSpacing: '0.08em', fill: C.accentInk }}>
                {label}
              </text>
            </g>
          ))}

          {/* The starter's time on, against its 40-second limit (NATOPS §4.2.3) */}
          {s.starter !== 'off' && (
            <text x={PANEL.x + PANEL.w / 2} y={PANEL.y + PANEL.h + 52} style={{
              ...T.mini, fontSize: 8, fill: overLimit ? C.warningText : C.text,
            }}>{`STARTER ${s.starterT} s OF ${M.STARTER_LIMIT_S}`}</text>
          )}

          <g className="dgm-hot" onClick={() => ctl({ ack: true })}
            onMouseEnter={() => parts.name('faultwarn', { x: FAULT.x + FAULT.w / 2, y: FAULT.y - 9 })} onMouseLeave={() => parts.name(null)}>
            <FaultWarning on={s.l_faultWarn} />
          </g>
          {ANNS.map(a => <Ann key={a.key} a={a} on={s[`l_${a.key}`]} />)}
          <Named k="gauges" x={GP.x} y={GP.y} w={GP.w} h={GP.h} r={5}>
            <Instruments s={s} />
          </Named>

          {TEMP_KEY}
          {LABELS}
          <HoverName hv={hover} />
        </PartCtx.Provider>
        </svg>
      </>
    </DiagramShell>
  );
}

export default T44CEngineDiagram;
