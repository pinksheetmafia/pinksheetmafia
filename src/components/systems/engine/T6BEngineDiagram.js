import { createContext, useContext, useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { THEME, DIAGRAM_FONT } from '../diagramTheme';
import { ENGINE_VERBATIM, ENGINE_NUMBERS, ENGINE_EICAS, ENGINE_EPS, ENGINE_INFO } from './EngineModalData';
import DiagramShell from '../DiagramShell';
import { InfoModal } from '../InfoModal';
import SystemPopup from '../SystemPopup';
import { Hot } from '../Hot';
import { T, Lbl, Ldr, El } from '../Notation';

// ─────────────────────────────────────────────────────────────────────────────
//  T-6B Engine — NATOPS Figure 1-7 (the section at the top of the figure)
//
//  The engine is drawn in section, as the figure draws it: propeller shaft at the
//  left, accessory section at the right, the gas path mirrored about the shaft
//  centreline. It is a reverse-flow engine, so the air enters at the rear, runs
//  forward through the compressor, round the outside of the combustion chamber,
//  back through it, and forward again through the turbines to the exhaust case.
//
//  The figure colours the gas path in two colours, air and hot gas. Here each part
//  of the path takes a colour from one temperature scale, and the colours follow
//  the engine: cold when it is shut down, the combustion chamber lighting at
//  light-off, the turbines following ITT.
//
//  Two spools, two speeds. Everything on the compressor shaft (compressor,
//  compressor turbine, accessory drive) moves with N1; the power turbines, their
//  shaft and the propeller shaft move with NP. Nothing joins them, which is what a
//  start shows: the starter turns only the first.
// ─────────────────────────────────────────────────────────────────────────────

const LOCAL = {
  engineFill: 'var(--sys-oil-engine)', engineStroke: 'var(--sys-oil-engine-stroke)',
  metalFill:  'var(--sys-oil-metal)',
  tankFill:   'var(--sys-oil-tank)',
  fuelLine:   '#c0392b',   // ENGINE FEED, the fuel page's colour for it
};
const C = { ...THEME, ...LOCAL };
const FONT = DIAGRAM_FONT;

// ─────────────────────────────────────────────────────────────────────────────
//  Geometry. Shapes are written as [x, r] pairs, r being the distance from the
//  shaft centreline, and drawn once above it and once below.
// ─────────────────────────────────────────────────────────────────────────────
const CY = 238;
const VB_W = 880, VB_H = 934;

const pt = (x, r, s) => `${x},${CY - s * r}`;
const poly = (pts, s) => `M ${pts.map(([x, r]) => pt(x, r, s)).join(' L ')} Z`;
const both = pts => `${poly(pts, 1)} ${poly(pts, -1)}`;
// One closed outline round both halves: no stroke along the centreline, where a line
// would read as a shaft joining the two spools.
const outline = pts => `M ${[...pts.map(([x, r]) => pt(x, r, 1)), ...[...pts].reverse().map(([x, r]) => pt(x, r, -1))].join(' L ')} Z`;
const line = (pts, s) => `M ${pts.map(([x, r]) => pt(x, r, s)).join(' L ')}`;

// The gas path, rear to front.
const G_INLET    = [[630, 28], [630, 76], [636, 104], [642, 124], [672, 124], [666, 92], [654, 58], [644, 36], [638, 28]];
const G_AXIAL    = [[546, 34], [546, 66], [630, 76], [630, 28]];
const G_IMPELLER = [[546, 34], [534, 44], [524, 62], [520, 84], [534, 84], [540, 72], [546, 66]];
const G_ANNULUS  = [[518, 84], [534, 84], [534, 124], [426, 124], [426, 86], [436, 86], [436, 112], [518, 112]];
const G_COMB     = [[436, 86], [436, 112], [498, 112], [510, 108], [516, 96], [516, 58], [510, 46], [498, 40], [464, 40], [464, 76], [486, 76], [492, 80], [494, 86]];
const G_CT       = [[420, 38], [420, 78], [464, 76], [464, 40]];
const G_PT       = [[386, 36], [386, 80], [420, 78], [420, 38]];
const G_EXHAUST  = [[386, 36], [386, 80], [346, 98], [306, 118], [306, 134], [268, 134], [268, 84], [300, 62], [340, 42]];

// The path the air takes through all of it, for the moving dashes.
const AIR_PATH = [
  [628, 144], [648, 140], [656, 124], [652, 96], [640, 58], [630, 52], [546, 50],
  [535, 58], [528, 76], [526, 104], [526, 118], [431, 118], [431, 99],
  [500, 99], [506, 90], [506, 62], [498, 58], [386, 58], [342, 72], [302, 96], [287, 126], [287, 140],
];

// Casing, and the rotating metal inside it.
const CASING   = [[96, 82], [258, 82], [262, 124], [680, 124]];
const HUB_AX   = [[546, 0], [546, 34], [630, 28], [630, 0]];
const HUB_IMP  = [[516, 0], [516, 84], [520, 84], [524, 62], [534, 44], [546, 34], [546, 0]];

const RGB = { x: 100, w: 156, r: 78 };
const AGB = { x: 686, w: 82, r: 104 };
const SG  = { x: 772, y: CY - 86, w: 74, h: 46 };
const FMU = { x: 772, y: CY + 40, w: 74, h: 46 };
const PMU = { x: 500, y: 410, w: 92, h: 24 };

// Axial rotor rows and the stators between them. The annulus tapers, so each row
// takes its own hub and tip from the passage walls.
const axHub = x => 34 - ((x - 546) / 84) * 6;
const axTip = x => 66 + ((x - 546) / 84) * 10;
const AX_ROTORS  = [552, 571, 590, 609];
const AX_STATORS = [566, 585, 604, 623];

// ─────────────────────────────────────────────────────────────────────────────
//  Temperature colour. One scale for the whole gas path.
// ─────────────────────────────────────────────────────────────────────────────
const AMB = 15;
const TEMP_STOPS = [
  [15,   [86, 160, 214]],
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

// ─────────────────────────────────────────────────────────────────────────────
//  Motion. Every moving thing on the page is one Web Animations timeline whose
//  playbackRate the simulation sets: a rate change keeps the phase, where
//  re-timing a CSS animation would make it jump. `data-g` names what drives it.
// ─────────────────────────────────────────────────────────────────────────────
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

// A blade row seen from the side: the blades on the near side of the disc all pass
// the same way, so one set of marks slides through a window cut to the annulus.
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

// A shaft: slanted marks sliding along it, the barber's pole.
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

// A gear seen edge-on: its teeth cross the face as it turns. Two gears in mesh pass
// their near-side teeth opposite ways, so each takes its own `dir`.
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

// ─────────────────────────────────────────────────────────────────────────────
//  Naming: a click target carries its ENGINE_INFO key, which supplies the record
//  the click opens and the title the hover floats over the part.
// ─────────────────────────────────────────────────────────────────────────────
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

// A link to a system the engine drives or is fed by, where it meets the engine: clicked,
// that system's diagram opens over this one. `to` is the line from the box to the part.
function SysLink({ id, x, y, w, h = 22, lines, to }) {
  const ctx = useContext(PartCtx);
  return (
    <g>
      <path d={to} fill="none" stroke={C.accentInk} strokeWidth={1} strokeDasharray="2 2" />
      <Hot x={x} y={y} w={w} h={h} r={3} onClick={() => ctx.link(id)}>
        <rect x={x} y={y} width={w} height={h} rx={3} fill={C.box} stroke={C.accentInk} strokeWidth={1} />
        {lines.map((l, i) => (
          <text key={i} x={x + w / 2} y={y + h / 2 + (i - (lines.length - 1) / 2) * 8}
            style={{ ...T.mini, fill: C.accentInk }}>{l}</text>
        ))}
      </Hot>
    </g>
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

// ─────────────────────────────────────────────────────────────────────────────
//  Static chrome, built once. Nothing here reads the simulation: the moving parts
//  are driven through their timelines, not through React.
// ─────────────────────────────────────────────────────────────────────────────
const ROTORS = (
  <>
    {/* Stators: fixed vanes between the rotor rows. */}
    <g stroke={C.engineStroke} strokeWidth={1.4}>
      {AX_STATORS.map(x => [1, -1].map(s => (
        <line key={`${x}${s}`} x1={x} y1={CY - s * axHub(x)} x2={x} y2={CY - s * axTip(x)} />
      )))}
      {[1, -1].map(s => (
        <g key={s}>
          <line x1={403} y1={CY - s * 37} x2={403} y2={CY - s * 79} />
          <line x1={441} y1={CY - s * 39} x2={441} y2={CY - s * 77} />
        </g>
      ))}
    </g>

    {/* The gas generator spool: four axial stages, the impeller and the compressor
        turbine, on one shaft that runs on aft into the accessory gearbox. */}
    {AX_ROTORS.map((x, i) => (
      <Blades key={x} id={`engAx${i}`} x={x} w={9} rTip={axTip(x + 4)} rHub={axHub(x + 4)} g="n1" />
    ))}
    <Blades id="engImp" x={518} w={28} rTip={84} rHub={0} g="n1"
      clip={<path d={both(G_IMPELLER)} />} />
    <Blades id="engCt" x={448} w={12} rTip={76} rHub={40} g="n1" />
    <path d={both(HUB_AX)} fill={C.metalFill} stroke={C.engineStroke} strokeWidth={1} />
    <path d={both(HUB_IMP)} fill={C.metalFill} stroke={C.engineStroke} strokeWidth={1} />
    <rect x={446} y={CY - 40} width={16} height={80} rx={2} fill={C.metalFill} stroke={C.engineStroke} strokeWidth={1} />
    <Shaft id="engShN1a" x0={462} x1={516} g="n1" />
    <Shaft id="engShN1b" x0={630} x1={AGB.x} g="n1" />

    {/* The power spool: two turbine stages turning the other way, their shaft, and
        the propeller shaft out of the gearbox. The gap at x 424 to 446 is the free
        turbine: nothing crosses it but gas. */}
    <Blades id="engPt1" x={390} w={10} rTip={79} rHub={37} g="np" dir={-1} />
    <Blades id="engPt2" x={408} w={10} rTip={79} rHub={37} g="np" dir={-1} />
    <rect x={388} y={CY - 37} width={32} height={74} rx={2} fill={C.metalFill} stroke={C.engineStroke} strokeWidth={1} />
    <Shaft id="engShNp" x0={RGB.x + RGB.w} x1={388} g="np" dir={-1} ms={300} />
    <Shaft id="engShProp" x0={52} x1={RGB.x} h={9} g="np" dir={-1} ms={1100} />
    <rect x={44} y={CY - 22} width={8} height={44} rx={1.5} fill={C.metalFill} stroke={C.text} strokeWidth={1.1} />
  </>
);

// The reduction gearbox: a two-stage planetary drive, each stage drawn face-on so it
// reads as one. A sun gear in the middle turns planet gears, which walk round the
// inside of a ring gear fixed to the case; the carrier that holds the planets is
// the stage's output. The first carrier turns the second sun, and the second
// carrier is the propeller shaft.
//
// ESTIMATE: tooth counts and the number of planets are the site's. The gear sizes give
// the publication's 15:1 (over 30,000 RPM to 2000): each stage turns its carrier once for
// (S + R) / S = 3.873 turns of its sun, and 3.873 squared is 15.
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

// Up, across and down, as the bottom line is down, across and up. Drawn first, so it
// passes behind the starter/generator and everything else on its way.
const FUEL_TOP = `M 800,${FMU.y} V 107 H 446 V ${CY - 128}`;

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

// The accessory gearbox: the compressor shaft comes aft through the oil tank to a
// train of spur gears, which carries the drive up to the starter/generator and down
// to the FMU and fuel pump. The starter turns the same train the other way round:
// that is how it turns the compressor.
const GX = 731, GW = 24;
const AGB_GEARS = (
  <>
    <rect x={AGB.x} y={CY - AGB.r} width={38} height={AGB.r * 2} rx={8} fill={C.tankFill} stroke={C.text} strokeWidth={1.1} />
    <rect x={AGB.x} y={CY - 9} width={38} height={18} fill={C.box} stroke={C.text} strokeWidth={0.9} />
    <Shaft id="engShAgb" x0={AGB.x} x1={GX} g="n1" />
    {/* Figure 1-7's three: the drive gear on the compressor shaft, one gear above it and one
        below (the narrow gears beside those two are left out). */}
    <Gear id="engAgb0" x={GX} w={GW} y0={CY - 15} y1={CY + 15} g="n1" dir={1} ms={420} />
    <Gear id="engAgb1" x={GX} w={GW} y0={CY - 85} y1={CY - 16} g="n1" dir={-1} ms={420} />
    <Gear id="engAgb2" x={GX} w={GW} y0={CY + 16} y1={CY + 85} g="n1" dir={-1} ms={420} />
    {/* drive pads out to the two accessories drawn, each on its gear's centre */}
    <rect x={GX + GW} y={CY - 53.5} width={SG.x - GX - GW} height={6} fill={C.metalFill} stroke={C.text} strokeWidth={0.9} />
    <rect x={GX + GW} y={CY + 47.5} width={FMU.x - GX - GW} height={6} fill={C.metalFill} stroke={C.text} strokeWidth={0.9} />
    <Lbl x={AGB.x + 19} y={CY - 54} lines={['OIL', 'TANK']} size={7.5} lh={9} />
  </>
);

// Arrowheads where the figure has them: air in at the rear, exhaust out at the front.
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

const LABELS = (
  <>
    <Lbl x={200} y={44} lines={['POWER SECTION']} size={8} fill={C.muted} anchor="middle" />
    <Lbl x={530} y={44} lines={['GAS GENERATOR SECTION']} size={8} fill={C.muted} anchor="middle" />
    <Lbl x={766} y={44} lines={['ACCESSORY SECTION']} size={8} fill={C.muted} anchor="middle" />

    {/* FWD and AIRFLOW, as the figure marks them */}
    <path d="M 40,66 H 66" stroke={C.text} strokeWidth={2.4} />
    <path d="M 30,66 L 42,60 V 72 Z" fill={C.text} />
    <Lbl x={72} y={69} lines={['FWD']} size={8} anchor="start" />
    <path d="M 330,62 H 356" stroke={C.text} strokeWidth={1.2} />
    <path d="M 364,62 L 355,58 V 66 Z" fill={C.text} />
    <Lbl x={346} y={76} lines={['AIRFLOW']} size={7.5} fill={C.muted} anchor="middle" />

    <Lbl x={74} y={208} lines={['PROPELLER', 'SHAFT']} size={7.5} lh={9} anchor="middle" />
    <Lbl x={226} y={104} lines={['PHASE SHIFT', 'TORQUE PROBE']} size={7.5} lh={9} anchor="middle" />
    <Ldr d="M 232,117 L 235,130" />
    <Lbl x={384} y={98} lines={['POWER TURBINES']} size={7.5} anchor="middle" />
    <Ldr d={`M 396,101 L 402,${CY - 80}`} />
    <Lbl x={448} y={80} lines={['COMPRESSOR', 'TURBINE']} size={7.5} lh={9} anchor="middle" />
    <Ldr d={`M 462,93 L 457,${CY - 77}`} />
    <Lbl x={494} y={60} lines={['COMBUSTION', 'CHAMBER']} size={7.5} lh={9} anchor="middle" />
    <Ldr d={`M 490,73 L 478,${CY - 113}`} />
    <Lbl x={580} y={102} lines={['COMPRESSOR']} size={7.5} anchor="middle" />
    <Ldr d={`M 582,105 L 588,${CY - 72}`} />
    <Lbl x={690} y={84} lines={['COMPRESSOR', 'INLET']} size={7.5} lh={9} anchor="middle" />
    <Ldr d={`M 676,96 L 664,${CY - 122}`} />

    <Lbl x={178} y={352} lines={['CHIP DETECTOR']} size={7.5} anchor="middle" />
    <Lbl x={338} y={404} lines={['EXHAUST CASE']} size={7.5} anchor="middle" />
    <Ldr d={`M 336,396 L 330,${CY + 104}`} />
    <Lbl x={746} y={114} lines={['ACCESSORY', 'GEARBOX']} size={7.5} lh={9} anchor="middle" />

    <text x={840} y={VB_H - 10} style={{ fontFamily: FONT, fontSize: 7, fill: C.muted, textAnchor: 'end', letterSpacing: '0.08em' }}>
      T-6B NATOPS ENGINE — FIGURE 1-7
    </text>
  </>
);

// The temperature key. Unnumbered: only ITT is measured, and the gauge reads it.
const KEY_X = 300, KEY_W = 280, KEY_Y = 8;
const TEMP_KEY = (
  <g>
    <defs>
      <linearGradient id="engTempKey" x1="0" x2="1" y1="0" y2="0">
        {TEMP_STOPS.map(([t, c]) => (
          <stop key={t} offset={(t - T_MIN) / (T_MAX - T_MIN)} stopColor={`rgb(${c.join(',')})`} />
        ))}
      </linearGradient>
    </defs>
    <rect x={KEY_X} y={KEY_Y} width={KEY_W} height={8} rx={2} fill="url(#engTempKey)" stroke={C.stroke} strokeWidth={0.6} />
    <text x={KEY_X - 8} y={KEY_Y + 4} style={{ ...T.mini, fontSize: 7.5, textAnchor: 'end' }}>AMBIENT AIR</text>
    <text x={KEY_X + KEY_W + 8} y={KEY_Y + 4} style={{ ...T.mini, fontSize: 7.5, textAnchor: 'start' }}>HOTTEST GAS</text>
  </g>
);

// ─────────────────────────────────────────────────────────────────────────────
//  Cockpit: the two controls, the EICAS display and the fire light
// ─────────────────────────────────────────────────────────────────────────────
const ROW_Y = 460;

// The PCL and the STARTER switch, each stacked the way it moves: PCL forward is up,
// and the switch is AUTO/RESET up, NORM centre, MANUAL down (NATOPS Figure 1-12).
const BTN_H = 26, BTN_PITCH = 30;
// Two columns under the engine: the fire light and the controls, then the display.
const COL_X = 177, CTL_Y = ROW_Y + 66;
const PCL_X = COL_X, PCL_W = 68, STR_X = COL_X + 80, STR_W = 80;
// The IGNITION switch under the STARTER switch: ON up, NORM down (NATOPS Figure 1-12).
const IGN_Y = CTL_Y + 118;
const QS = { x: COL_X, y: CTL_Y + 200, w: 160, h: 26 };

function Stack({ x, y = CTL_Y, w, title, options, onPick }) {
  return (
    <g>
      <text x={x + w / 2} y={y + 5} style={{ ...T.sym, fontSize: 8.5, letterSpacing: '0.10em' }}>{title}</text>
      {options.map((o, i) => (
        <g key={o.label} className="dgm-hot" onClick={() => onPick(o.val)}>
          <rect x={x} y={y + 16 + i * BTN_PITCH} width={w} height={BTN_H} rx={3}
            fill={o.on ? C.accent : C.boxAlt} stroke={o.on ? C.accent : C.stroke} strokeWidth={1.1} />
          <text x={x + w / 2} y={y + 16 + i * BTN_PITCH + BTN_H / 2} style={{
            ...T.sym, fontSize: 8, letterSpacing: '0.04em', fill: o.on ? '#ffffff' : C.muted,
          }}>{o.label}</text>
        </g>
      ))}
    </g>
  );
}

// ── EICAS display ──
// The six dials at the top right of the EICAS page and the message area under them.
// Scales, bands and limit marks are NATOPS Figure 1-52's, drawn in the cockpit
// poster's proportions: torque the large dial with the NP box at its shoulder, ITT
// and N1 under it, oil pressure, oil temperature and hydraulic pressure beside them.
// The arcs and red radials are NATOPS Figure 5-1's (Instrument Markings): the ITT red
// radial is 820 normally and 1000 in start mode, and a digital counter turns amber or
// red with its pointer.
// Every scale sweeps the same 250 degrees with mid-scale at the top.
const GP = { x: 382, y: ROW_Y - 6, w: 316, h: 444 };
const FACE = '#050505';
const FACE_FONT = "'Trebuchet MS', Arial, Helvetica, sans-serif";
const DW = '#f4f4f4', DR = '#e3202b', DY = '#f2e311', DG = '#3fae3a';
const SWEEP = 250, RAD = Math.PI / 180;
const range = (a, b, st) => Array.from({ length: Math.floor((b - a) / st) + 1 }, (_, i) => a + i * st);
const faceText = (size, anchor = 'middle') => ({
  fontFamily: FACE_FONT, fontSize: size, fontWeight: 700, fill: DW, textAnchor: anchor, dominantBaseline: 'central',
});

const DIALS = [
  { key: 'tq', name: 'TORQUE', unit: '%', cx: GP.x + 92, cy: GP.y + 86, r: 76, min: 0, max: 110,
    bands: [[0, 100, DW], [100.5, 110, DR]], ticks: range(0, 110, 10), labels: range(0, 110, 10), limits: [] },
  { key: 'oil', name: 'OIL PRESS', unit: 'PSI', cx: GP.x + 246, cy: GP.y + 94, r: 56, min: 0, max: 220,
    bands: [[0, 40, DR], [40, 90, DY], [90, 120, DG], [120, 200, DW], [200.5, 220, DR]],
    ticks: range(0, 220, 20), labels: [0, 20, 40, 60, 100, 140, 180, 220], limits: [40, 200] },
  { key: 'itt', name: 'ITT', unit: '°C', cx: GP.x + 112, cy: GP.y + 220, r: 56, min: 200, max: 1200,
    bands: [[200, 820, DW], [820.5, 1200, DR]], ticks: range(200, 1200, 100), labels: range(200, 1200, 100), limits: [820] },
  { key: 'oilT', name: 'OIL TEMP', unit: '°C', cx: GP.x + 246, cy: GP.y + 220, r: 56, min: 0, max: 120,
    bands: [[0, 10, DW], [10, 105, DG], [105, 110, DY], [110, 120, DR]],
    ticks: range(0, 110, 10), labels: range(0, 110, 10), limits: [110] },
  { key: 'n1', name: 'N1', unit: '%', cx: GP.x + 112, cy: GP.y + 340, r: 56, min: 0, max: 110,
    bands: [[0, 60, DW], [60, 104, DG], [104.5, 110, DR]], ticks: range(0, 110, 10), labels: range(0, 110, 10), limits: [104] },
  { key: 'hyd', name: 'HYD PRESS', unit: 'PSI', cx: GP.x + 246, cy: GP.y + 340, r: 56, min: 0, max: 4250,
    bands: [[0, 1800, DY], [1800, 2880, DW], [2880, 3120, DG], [3120, 3500, DW], [3500, 4100, DY]],
    ticks: range(0, 4000, 400), labels: [0, 1200, 2400, 3600], limits: [] },
];

const ITT = DIALS.find(d => d.key === 'itt');
const ITT_START = { ...ITT, bands: [[200, 1000, DW], [1000.5, 1200, DR]], limits: [1000] };

// The poster's arcs are about as thick on every dial, the ticks run in from the arc's
// inner edge and the numbers sit just inside them.
const ARC_W = 4.8;
const tickIn = d => d.r - ARC_W / 2 - d.r * 0.09;

const dialAngle = (d, v) => ((Math.max(d.min, Math.min(d.max, v)) - d.min) / (d.max - d.min) - 0.5) * SWEEP;
const polar = (d, r, a) => [d.cx + r * Math.sin(a * RAD), d.cy - r * Math.cos(a * RAD)];
const xy = p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
function arcD(d, v0, v1) {
  const a0 = dialAngle(d, v0), a1 = dialAngle(d, v1);
  return `M ${xy(polar(d, d.r, a0))} A ${d.r} ${d.r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${xy(polar(d, d.r, a1))}`;
}
// A value on the line between two bands takes the upper one: 60% N1 is in the green.
const bandColor = (d, v) => ([...d.bands].reverse().find(([a, b]) => v >= a && v <= b) ?? d.bands[d.bands.length - 1])[2];

// Messages under the dials, five to a row across the display as in NATOPS Figure 1-52.
// They stack from the top left, as on the cockpit poster (NWS ON and ANTI ICE side by
// side). ESTIMATE: warnings before cautions before advisories.
const MSG_Y = GP.y + 396;
const MSG_COLS = 5, MSG_W = (GP.w - 20) / MSG_COLS, MSG_ROW = 11;
const MSGS = [
  { key: 'chkEng', text: 'CHK ENG',    col: DR },
  { key: 'gen',    text: 'GEN',        col: DR },
  { key: 'fuelPx', text: 'FUEL PX',    col: DR },
  { key: 'oilPx',  text: 'OIL PX',     col: DR },
  { key: 'oilPxAmber', text: 'OIL PX', col: DY },
  { key: 'stReady', text: 'ST READY',  col: DG },
  { key: 'ignSel', text: 'IGN SEL',    col: DG },
  { key: 'boost',  text: 'BOOST PUMP', col: DG },
];

const dialFace = d => (
  <g key={d.key}>
    {d.bands.map(([a, b, col]) => (
      <path key={a} d={arcD(d, a, b)} fill="none" stroke={col} strokeWidth={ARC_W} />
    ))}
    {d.ticks.map(v => {
      const a = dialAngle(d, v);
      return <path key={v} d={`M ${xy(polar(d, d.r, a))} L ${xy(polar(d, tickIn(d), a))}`}
        stroke={DW} strokeWidth={1.6} />;
    })}
    {d.labels.map(v => {
      const fs = Math.max(6.6, d.r * 0.125), a = dialAngle(d, v);
      // Hug the tick: back the label's centre off by its half width or half height,
      // whichever faces the arc.
      const half = Math.abs(Math.sin(a * RAD)) * String(v).length * fs * 0.3 + Math.abs(Math.cos(a * RAD)) * fs * 0.42;
      const [x, y] = polar(d, tickIn(d) - 1.5 - half, a);
      return <text key={v} x={x} y={y} style={faceText(fs)}>{v}</text>;
    })}
    {d.limits.map(v => {
      const a = dialAngle(d, v);
      return <path key={v} fill={DR}
        d={`M ${xy(polar(d, d.r * 1.045, a))} L ${xy(polar(d, d.r * 1.19, a - 4.5))} L ${xy(polar(d, d.r * 1.19, a + 4.5))} Z`} />;
    })}
    <text x={d.cx} y={d.cy + d.r * 0.36} style={faceText(d.r * 0.19)}>{d.unit}</text>
    <text x={d.cx} y={d.cy + d.r * 0.64} style={{ ...faceText(d.r * 0.19), letterSpacing: '0.03em' }}>{d.name}</text>
  </g>
);

const DISPLAY = (
  <g>
    <rect x={GP.x - 5} y={GP.y - 5} width={GP.w + 10} height={GP.h + 10} rx={9} fill="#3a3d42" stroke="#15171a" strokeWidth={1.2} />
    <rect x={GP.x} y={GP.y} width={GP.w} height={GP.h} rx={5} fill={FACE} stroke="#8d9299" strokeWidth={1.4} />
    {DIALS.filter(d => d !== ITT).map(dialFace)}
    <rect x={GP.x + 172} y={GP.y + 9} width={66} height={17} fill="none" stroke={DW} strokeWidth={1} />
    <text x={GP.x + 178} y={GP.y + 18} style={faceText(10.5, 'start')}>NP</text>
    <line x1={GP.x + 10} y1={MSG_Y} x2={GP.x + GP.w - 10} y2={MSG_Y} stroke={DW} strokeWidth={0.8} />
  </g>
);
const ITT_FACE = dialFace(ITT), ITT_START_FACE = dialFace(ITT_START);

function EicasDisplay({ v }) {
  return (
    <g>
      {DISPLAY}
      {v.seq ? ITT_START_FACE : ITT_FACE}
      <text x={GP.x + 233} y={GP.y + 18} style={faceText(10.5, 'end')}>{v.np}%</text>
      {DIALS.map(d0 => {
        const d = d0 === ITT && v.seq ? ITT_START : d0;
        const val = v[d.key], a = dialAngle(d, v.raw[d.key]), col = bandColor(d, Math.max(d.min, Math.min(d.max, val)));
        const hw = d.r * 0.05;
        return (
          <g key={d.key}>
            {/* Turned every frame by the page's loop from the unrounded value (needleAngles);
                React sets only the first angle and the colour. */}
            <path data-needle={d.key} d={`M ${d.cx},${d.cy - d.r * 0.93} L ${d.cx - hw},${d.cy - d.r * 0.4} L ${d.cx + hw},${d.cy - d.r * 0.4} Z`}
              fill={col} transform={`rotate(${a.toFixed(2)} ${d.cx} ${d.cy})`} />
            <text x={d.cx} y={d.cy + d.r * 0.07} style={{
              ...faceText(d.r * 0.31), letterSpacing: '0.03em', fill: col === DR || col === DY ? col : DW,
            }}>{val}</text>
          </g>
        );
      })}
      {MSGS.filter(m => v.lit6[m.key]).map((m, i) => (
        <text key={m.key} x={GP.x + 11 + (i % MSG_COLS) * MSG_W} y={MSG_Y + 9 + Math.floor(i / MSG_COLS) * MSG_ROW}
          style={{ ...faceText(9.6, 'start'), letterSpacing: '-0.01em', fill: m.col }}>{m.text}</text>
      ))}
    </g>
  );
}

// FIRE annunciator, as the cockpit poster draws it: one red lens, black lettering, in a dark
// bezel. Steady when lit.
const FL = { x: COL_X + 4, y: ROW_Y - 2, w: 48, h: 42 };
const FireLight = ({ on }) => (
  <g>
    <rect x={FL.x - 4} y={FL.y - 4} width={FL.w + 8} height={FL.h + 8} rx={5} fill="#2b2d30" stroke="#101113" strokeWidth={1} />
    <rect x={FL.x} y={FL.y} width={FL.w} height={FL.h} rx={3.5}
      fill={on ? '#ff2a1f' : '#541318'} stroke={on ? '#ffb3ab' : '#2a0a0c'} strokeWidth={1.2} />
    <text x={FL.x + FL.w / 2} y={FL.y + FL.h / 2 + 0.5} style={{
      ...faceText(14), letterSpacing: '0.04em', fill: on ? '#000000' : '#2a0a0c',
    }}>FIRE</text>
  </g>
);

const KEYFRAMES = `
  @keyframes engFlame {
    0%, 100% { transform: scale(1, 0.8); opacity: 0.8; }
    35% { transform: scale(1.08, 1.15); opacity: 1; }
    70% { transform: scale(0.94, 0.92); opacity: 0.88; }
  }
`;

// Flames round the gas generator case, for a fire that is confirmed.
const FLAME_AT = [
  [462, 1, 30, 9], [496, 1, 46, 12], [532, 1, 34, 10], [566, 1, 50, 13], [604, 1, 30, 9], [636, 1, 22, 7],
  [520, -1, 22, 8], [556, -1, 30, 10], [594, -1, 20, 7],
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
          animation: `engFlame ${0.42 + (k % 4) * 0.09}s ease-in-out ${-(k * 0.13).toFixed(2)}s infinite`,
        }}>
          <path d={tongue(x, y, sg, h, w)} fill="#e8481c" />
          <path d={tongue(x, y, sg, h * 0.62, w * 0.6)} fill="#f79a1e" />
          <path d={tongue(x, y, sg, h * 0.32, w * 0.32)} fill="#ffe066" />
        </g>
      );
    })}
  </g>
);

// ─────────────────────────────────────────────────────────────────────────────
//  Simulation
//
//  Published: the starter and igniters drop out at approximately 50% N1; ground idle is
//  60-61% N1 and 46-50% NP (the diagram takes 50); the PMU aborts a start with no light-off 10 seconds after AUTO/RESET, on
//  ITT above 940 °C for 2 seconds, 870 °C for 4 seconds or 840 °C for 19 seconds, and on
//  an N1 acceleration under half the normal rate; the IGNITION switch's ON position
//  fires the igniters whatever the PMU does; OIL PX and CHK ENG light as NATOPS Figures
//  1-10 and 1-53 give.
//
//  Recorded: everything else that the gauges show is read off the T-6B simulator's
//  EICAS, one reading a second, in clips of a normal start, a motoring run, no, hung
//  and hot starts, idle to MAX and back, a shutdown, and a fire at idle (IOAT 15 °C).
//  The starts were battery starts, which run hotter than a start on external power.
//  Idle, 61% torque and MAX are the sim's warm, steady readings.
//
//  ESTIMATE, the site's own: the odds of each kind of fire, the erratic fire's swing at
//  idle (the clip shows it at MAX), the lags that smooth one reading into the next, and
//  the temperatures of the parts of the gas path that no instrument reads.
// ─────────────────────────────────────────────────────────────────────────────

// Straight lines between the points of a table of [x, y], held flat past either end.
function lerp(tab, x) {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) {
    const [x1, y1] = tab[i];
    if (x <= x1) {
      const [x0, y0] = tab[i - 1];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return tab[tab.length - 1][1];
}

const STARTER_OUT_N1 = 50;
const FUEL_N1 = 11;          // fuel flow shows at 10 to 13% N1 in the clips
const LIGHTOFF_S = 3.5;      // fuel flow to the ITT rise: 3 to 4 s
const MOTOR_N1 = 18;         // the starter alone holds 18% N1
const MOTOR_TAU = 2;         // and gets there along a curve of this time constant, s
const SECOND_FUEL_N1 = 30;   // where the start's fuel flow begins to climb off 80 PPH
const HUNG_N1 = 29;          // a hung start hangs at 27 to 29% N1
const HUNG_CALL_S = 22;      // and the PMU cuts the fuel 22 s after AUTO/RESET
const NO_START_S = 10;
const HOT_RULES = [[940, 2], [870, 4], [840, 19]];

const IDLE_N1 = 60, IDLE_NP = 50, IDLE_ITT = 527, IDLE_TQ = 4, IDLE_FF = 175;
const IDLE_OIL_PSI = 102, IDLE_OIL_T = 67, HYD_PSI = 3010;
const MAX_N1 = 97, MAX_NP = 100, MAX_OIL_T = 72;

// Steady running, by N1: ground idle, 61% torque and MAX.
const RUN_TQ  = [[60, 4], [95, 61], [97, 100]];
const RUN_ITT = [[60, 527], [95, 652], [97, 698]];
const RUN_FF  = [[60, 175], [95, 525], [97, 665]];

// A start, by N1, from light-off to idle (the normal start clip).
const START_RATE = [[15, 1.4], [24, 1.3], [26, 0.4], [28.5, 0.4], [30, 1.2], [33, 2], [38, 2.8], [46, 2.6], [49, 2.4]];
const START_ITT  = [[17, 650], [26, 640], [28, 645], [30, 671], [33, 709], [35, 759], [38, 776], [41, 755],
  [43, 732], [46, 710], [48, 691], [51, 670], [56, 645], [58, 591], [60, 545]];
const HOT_ITT    = [[17, 650], [28, 662], [36, 760], [43, 861], [45, 916], [48, 1061], [50, 1092], [60, 1180]];
const START_FF   = [[0, 80], [28, 80], [30, 100], [33, 120], [35, 135], [38, 145], [43, 155], [48, 165], [51, 170], [60, 175]];
const START_NP   = [[17, 0], [19, 4], [21, 8], [23, 10], [33, 10], [38, 12], [46, 12], [49, 16], [53, 20], [58, 24], [60, 26]];
const START_TQ   = [[17, 1], [45, 1], [48, 3], [49, 5], [53, 8], [56, 10], [60, 13]];
// Pumps on the accessory gearbox, by N1, running or turning on the starter.
const OIL_PSI = [[0, 0], [10, 4], [18, 7], [22, 14], [25, 25], [27, 80], [31, 92], [43, 96], [49, 98], [60, 102], [95, 109]];
const HYD     = [[0, 0], [7, 1100], [11, 1430], [13, 1680], [15, 1900], [17, 2080], [18, 2240], [20, 2520],
  [21, 2700], [23, 2870], [24, 2980], [25, 3010]];
const FIRE_ITT = 1180;       // a fire at idle: 527 to 1133 °C in about 3 s
const IGN_CUT_S = 2;         // IGN SEL stays lit after a cutoff or a PMU abort
const IGN_REDUCE_S = 4;      // and after a quick power reduction

// N1 falls this many % a second with the fuel off: 62 to 21% in 9 s, then 10% at 20 s.
const spoolDown = n1 => 0.0012 * n1 * n1 + 0.06 * n1 + 0.25;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const toward = (v, target, k, dt) => v + (target - v) * Math.min(1, k * dt);

const newModel = () => ({
  pcl: 'off', sw: 'norm', ignSw: 'norm',
  seq: false, seqT: 0, fuel: false, fuelT: 0, lit: false, litT: 0, running: false,
  starter: false, ign: false, ignT: 0, gen: false,
  n1: 0, itt: AMB, soak: 0, np: 0, tq: 0, ff: 0, tComb: AMB, oil: 0, oilT: AMB, hyd: 0,
  hot: [0, 0, 0], oilLowT: 0, ittHighT: 0,
  abort: null,      // 'nostart' | 'hung' | 'hot' | 'manual'
  failed: false, fault: null,
  fire: null,       // the FIRE light: 'false' (nothing behind it) | 'itt' | 'erratic'
  t: 0,
});

function abortStart(m, why) {
  if (m.fuel) m.ignT = IGN_CUT_S;
  m.seq = false; m.fuel = false; m.lit = false; m.abort = why;
}

function step(m, dt) {
  m.t += dt;
  const manual = m.sw === 'manual';
  m.starter = manual || (m.seq && m.n1 < STARTER_OUT_N1);
  m.ignT = Math.max(0, m.ignT - dt);
  m.ign = (m.seq && m.n1 < STARTER_OUT_N1) || m.ignSw === 'on' || m.ignT > 0;

  if (m.seq) {
    m.seqT += dt;
    if (!m.fuel && m.n1 >= FUEL_N1) { m.fuel = true; m.fuelT = 0; }
    if (!m.lit && m.seqT >= NO_START_S) abortStart(m, 'nostart');
    if (m.lit) {
      HOT_RULES.forEach(([deg], i) => { m.hot[i] = m.itt > deg ? m.hot[i] + dt : 0; });
      if (HOT_RULES.some(([, s], i) => m.hot[i] >= s)) abortStart(m, 'hot');
      else if (m.fault === 'hung' && m.seqT >= HUNG_CALL_S) abortStart(m, 'hung');
    }
  } else if (manual && m.pcl === 'idle' && !m.fuel && !m.running && m.n1 >= FUEL_N1) {
    // A start on the MANUAL starter, as an airstart: the PCL to IDLE gives fuel, and only
    // the IGNITION switch lights it.
    m.fuel = true; m.fuelT = 0;
  }
  if (m.fuel && !m.lit) {
    m.fuelT += dt;
    if (m.ign && m.fault !== 'nostart' && m.fuelT >= LIGHTOFF_S) { m.lit = true; m.litT = 0; }
  }
  if (!m.fuel) { m.lit = false; m.running = false; }
  if (m.lit) m.litT += dt;
  if (m.lit && m.n1 >= IDLE_N1 - 1) m.running = true;
  const starting = m.lit && !m.running;
  const fault = (m.seq || manual) ? m.fault : null;    // the start sims shape a start only
  // The second set of nozzles comes in where the start's fuel flow climbs. The top
  // nozzle stands for them.
  m.fuel2 = m.fuel && (m.fuel2 || m.n1 >= SECOND_FUEL_N1);

  // N1
  const power = m.running && !m.seq && m.pcl === 'max';
  // A fire is one of three, drawn when the light comes on: the light with nothing behind
  // it, ITT running away, or torque and NP reading erratically.
  const burning = m.fire === 'itt' && m.lit;
  const erratic = m.fire === 'erratic' && m.lit;
  if (starting) {
    const r = m.n1 < 49 ? lerp(START_RATE, m.n1) : Math.min(2.4, 0.35 * (IDLE_N1 - m.n1) + 0.2);
    const top = fault === 'hung' ? HUNG_N1 : IDLE_N1;
    m.n1 = Math.min(Math.max(top, m.n1), m.n1 + r * dt);
  } else if (m.lit) {
    const target = power ? MAX_N1 : IDLE_N1;
    // Idle to MAX in about 6 s, slowing as it arrives; back down as fast.
    m.n1 += clamp((target - m.n1) * Math.min(1, 0.9 * dt), -9 * dt, 9 * dt);
  } else if (m.starter) {
    // Up the starter's curve to 18%, or down to it on the spool-down's.
    const down = spoolDown(m.n1) * dt;
    m.n1 += m.n1 < MOTOR_N1 ? (MOTOR_N1 - m.n1) * Math.min(1, dt / MOTOR_TAU) : -Math.min(down, m.n1 - MOTOR_N1);
  } else {
    m.n1 = Math.max(0, m.n1 - spoolDown(m.n1) * dt);
  }
  const up = clamp((m.n1 - IDLE_N1) / (MAX_N1 - IDLE_N1), 0, 1);     // how far above idle

  // Fuel flow: 80 PPH until the start's fuel flow climbs, then the running schedule.
  const ffT = !m.fuel ? 0 : starting || !m.lit ? lerp(START_FF, m.n1) : lerp(RUN_FF, m.n1);
  m.ff = Math.max(0, toward(m.ff, ffT, m.fuel ? 2 : 3, dt));
  if (m.ff < 1) m.ff = 0;

  // ITT, and the combustion chamber above it. Shut down, ITT falls fast toward the heat
  // soaked into the hot section, which itself cools over minutes.
  const tcd = AMB + 330 * Math.pow(m.n1 / 100, 1.6);
  let ittT, k = 1.5;
  if (m.lit) {
    if (starting) {
      const tab = fault === 'hot' ? HOT_ITT : START_ITT;
      const peak = fault === 'hung' && m.n1 >= 26 ? 662 : lerp(tab, m.n1);
      ittT = AMB + (peak - AMB) * (1 - Math.exp(-m.litT / 2.5));
    } else {
      ittT = lerp(RUN_ITT, m.n1);
    }
    if (burning) { ittT = FIRE_ITT; k = 0.8; }
    m.soak = toward(m.soak, 0.6 * (m.itt - AMB), 0.5, dt);
  } else {
    m.soak = Math.max(0, m.soak - m.soak * dt / (m.starter ? 30 : 60));
    ittT = AMB + m.soak;
    k = 0.28;
  }
  m.itt = toward(m.itt, ittT, k, dt);
  const combT = m.lit ? m.itt + 400 : Math.max(tcd, m.itt);
  m.tComb = toward(m.tComb, combT, 2, dt);

  // The power spool follows the gas
  let npT, npK;
  if (starting) { npT = lerp(START_NP, m.n1); npK = 1.5; }
  else if (m.lit) { npT = IDLE_NP + (MAX_NP - IDLE_NP) * clamp(up * 3, 0, 1); npK = power ? 0.8 : 0.25; }
  else { npT = 0; npK = 0.5; }
  // The erratic fire at MAX reads 118 down to 63% NP. ESTIMATE: the swing at idle.
  if (erratic) { npT *= 0.9 + 0.28 * Math.sin(m.t * 0.5 + 1) + 0.06 * Math.sin(m.t * 1.9); npK = 1.5; }
  m.np = toward(m.np, npT, npK, dt);
  if (m.np < 0.05) m.np = 0;
  // At idle the propeller still coming up to speed takes more torque than when it is there.
  const tqT = !m.lit ? 0 : starting ? lerp(START_TQ, m.n1)
    : (lerp(RUN_TQ, m.n1) + (power ? 0 : 9 * clamp((IDLE_NP - m.np) / (IDLE_NP - 26), 0, 1)))
      // The erratic fire at MAX reads 84 to 153% torque; ESTIMATE: the same swing at idle.
      * (erratic ? 1.18 + 0.28 * Math.sin(m.t * 0.7) + 0.07 * Math.sin(m.t * 2.3) : 1);
  m.tq = toward(m.tq, tqT, 1.2, dt);
  if (m.tq < 0.05) m.tq = 0;

  // The accessory gearbox turns the oil pumps and the hydraulic pump. Hydraulic pressure
  // holds at 3010 psi down to about 23% N1, falls with N1, and once the pump has stopped
  // bleeds off slowly.
  const oilP = lerp(OIL_PSI, m.n1);
  m.oil = Math.max(0, toward(m.oil, oilP, oilP > m.oil ? 0.5 : 3, dt));
  m.oilT = toward(m.oilT, m.lit ? IDLE_OIL_T + (MAX_OIL_T - IDLE_OIL_T) * up : AMB, m.lit ? 0.006 : 0.004, dt);   // 17 °C through the start clip, 67 °C warm
  const hydT = lerp(HYD, m.n1);
  m.hyd = Math.max(0, toward(m.hyd, hydT, hydT > m.hyd ? 3 : m.n1 > 8 ? 2 : 0.035, dt));

  // OIL PX (NATOPS Figure 1-10): red at or below 15 psi, or 15 to 40 psi at idle for 5
  // seconds; amber at 15 to 40 psi at idle; red at or below 40 psi above idle.
  const aboveIdle = m.running && m.pcl === 'max';
  m.oilLowT = !aboveIdle && m.oil > 15 && m.oil < 40 ? m.oilLowT + dt : 0;
  // CHK ENG (red): out of start mode, ITT at or above 870 °C, or 821 °C for 20 seconds.
  m.ittHighT = !m.seq && m.itt >= 821 ? m.ittHighT + dt : 0;
}

// What the page draws, rounded so a settled engine stops committing.
function snapshot(m) {
  const tcd = AMB + 330 * Math.pow(m.n1 / 100, 1.6);
  const hot = Math.max(tcd, m.itt);
  const aboveIdle = m.running && m.pcl === 'max';
  const oil = Math.round(m.oil);
  return {
    pcl: m.pcl, sw: m.sw, ignSw: m.ignSw, seq: m.seq, fuel: m.fuel, fuel2: !!m.fuel2, lit: m.lit,
    starter: m.starter, ign: m.ign, gen: m.gen,
    fault: m.fault, failed: m.failed, fire: m.fire,
    n1: Math.round(m.n1), itt: Math.round(m.itt), np: Math.round(m.np), tq: Math.round(m.tq),
    ff: Math.round(m.ff / 5) * 5,
    oil, oilT: Math.round(m.oilT), hyd: Math.round(m.hyd / 10) * 10,
    cAxial: tempColor(AMB + (tcd - AMB) * 0.75),
    cImp: tempColor(AMB + (tcd - AMB) * 0.9),
    cAnn: tempColor(tcd),
    cComb: tempColor(m.tComb),
    cCt: tempColor(hot),
    cPt: tempColor(Math.max(tcd, m.itt - 60)),
    cExh: tempColor(Math.max(AMB, m.itt - 150)),
    raw: needleValues(m),
    lit6: {
      chkEng: !m.seq && m.lit && (m.itt >= 870 || m.ittHighT > 20 || m.tq > 131 || m.np > 106 || m.n1 > 105),
      // The generator is off for a start; QUICK START leaves it on line.
      gen: !m.gen || m.starter || m.n1 < STARTER_OUT_N1,
      fuelPx: !m.fuel || m.n1 < IDLE_N1 - 1,
      oilPx: aboveIdle ? oil <= 40 : oil <= 15 || m.oilLowT >= 5,
      oilPxAmber: !aboveIdle && oil > 15 && oil < 40,
      stReady: m.pcl === 'start' && !m.abort,
      ignSel: m.ign,
      boost: m.starter,
    },
  };
}
// The needles' values as the model has them, for the frame loop: a needle moves
// smoothly between the whole numbers the counters show.
const needleValues = m => ({
  tq: m.tq, oil: m.oil, itt: m.itt, oilT: m.oilT, n1: m.n1, hyd: m.hyd,
});

const sameSnap = (a, b) => Object.keys(a).every(k => (
  k === 'raw' ? true : k === 'lit6' ? MSGS.every(x => a.lit6[x.key] === b.lit6[x.key]) : a[k] === b[k]
));

const C_AMB = tempColor(AMB);

// ─────────────────────────────────────────────────────────────────────────────
//  Main component
// ─────────────────────────────────────────────────────────────────────────────
function T6BEngineDiagram() {
  const model = useRef(null);
  if (!model.current) model.current = newModel();
  const [s, setS] = useState(() => snapshot(model.current));
  const [infoKey, setInfoKey] = useState(null);
  const closeInfo = useCallback(() => setInfoKey(null), []);
  const [hover, setHover] = useState(null);
  const [popup, setPopup] = useState(null);
  const closePopup = useCallback(() => setPopup(null), []);
  const svgEl = useRef(null);

  const parts = useMemo(() => ({
    open: k => setInfoKey(k),
    link: id => setPopup(id),
    name: (k, at) => setHover(k ? { title: ENGINE_INFO[k]?.short ?? ENGINE_INFO[k]?.title ?? '', ...at } : null),
  }), []);

  // A control changes the model, then the page is told at once.
  const act = useCallback(fn => {
    const m = model.current;
    fn(m);
    setS(snapshot(m));
  }, []);

  useEffect(() => {
    // The model steps every frame and the needles follow it; the rest of the page
    // (counters, colours, messages) is committed at most 20 times a second.
    const COMMIT = 1 / 20;
    let raf, last = performance.now(), acc = 0, shown = null;
    const tick = now => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const m = model.current;
      step(m, dt);
      const el = svgEl.current;
      if (el) {
        const v = needleValues(m);
        DIALS.forEach(d => {
          const n = el.querySelector(`[data-needle="${d.key}"]`);
          if (n) n.setAttribute('transform', `rotate(${dialAngle(d, v[d.key]).toFixed(2)} ${d.cx} ${d.cy})`);
        });
      }
      acc += dt;
      if (acc < COMMIT) return;
      acc = 0;

      // Every timeline takes its rate from the spool, the air or the fuel that drives
      // it. One a node has lost (a remount) is given back here.
      const rates = { n1: m.n1 / IDLE_N1, np: m.np / IDLE_NP, air: m.n1 / IDLE_N1, fuel: m.fuel ? 1 : 0 };
      if (el) el.querySelectorAll(`.${ANIM}`).forEach(n => {
        const rate = rates[n.dataset.g] ?? 0;
        const as = n.getAnimations();
        if (as.length === 0) attach(n, rate);
        else as[0].playbackRate = rate;
      });

      const next = snapshot(m);
      if (!shown || !sameSnap(shown, next)) { shown = next; setS(next); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ── Controls ──
  const setPcl = p => act(m => {
    if (p === m.pcl) return;
    if (p === 'off') {
      if (m.seq) abortStart(m, m.fuel ? 'manual' : null);
      if (m.lit) m.ignT = IGN_CUT_S;      // IGN SEL lights at the cutoff
      m.fuel = false; m.lit = false; m.failed = false; m.pcl = 'off';
    } else if (p === 'start') {
      if (m.lit) return;      // the cutoff gate stops the PCL at IDLE
      m.pcl = 'start'; m.abort = null;
    } else if (p === 'max') {
      if (m.lit && !m.seq) m.pcl = 'max';
    } else if (m.pcl === 'max' || (m.pcl === 'start' && m.running) || (m.sw === 'manual' && !m.lit)) {
      if (m.pcl === 'max') m.ignT = IGN_REDUCE_S;   // and on a quick power reduction
      m.seq = false; m.pcl = 'idle';
    }
  });

  const setSw = v => act(m => {
    if (v === 'auto') {
      if (m.seq) { abortStart(m, m.fuel ? 'manual' : null); return; }   // reselecting AUTO/RESET aborts
      if (m.lit) return;
      if (m.pcl !== 'start' || m.abort) return;      // no ST READY, no auto start
      Object.assign(m, { sw: 'norm', seq: true, seqT: 0, fuel: false, fuelT: 0, hot: [0, 0, 0], gen: false });
    } else if (v === 'manual') {
      if (m.lit || m.seq) return;
      m.sw = 'manual';
    } else {
      m.sw = 'norm';
    }
  });

  // Straight to a running engine at ground idle, generator on line, for looking at one
  // without the start.
  const quickStart = () => act(m => {
    Object.assign(m, newModel(), {
      fault: m.fault, fire: m.fire, t: m.t, ignSw: m.ignSw,
      pcl: 'idle', fuel: true, fuel2: true, lit: true, litT: 60, running: true, gen: true,
      n1: IDLE_N1, np: IDLE_NP, tq: IDLE_TQ, ff: IDLE_FF, itt: IDLE_ITT, tComb: IDLE_ITT + 400,
      soak: 0.6 * (IDLE_ITT - AMB), oil: IDLE_OIL_PSI, oilT: IDLE_OIL_T, hyd: HYD_PSI,
    });
  });

  const quickShutdown = () => act(m => {
    Object.assign(m, newModel(), { fault: m.fault, fire: m.fire, t: m.t, ignSw: m.ignSw });
  });

  const armFault = f => act(m => { m.fault = m.fault === f ? null : f; });
  const failEngine = () => act(m => {
    if (m.lit && !m.seq) { m.fuel = false; m.lit = false; m.failed = true; }
  });

  const info = infoKey && ENGINE_INFO[infoKey];

  return (
    <DiagramShell
      keyframes={KEYFRAMES}
      briefing={{
        verbatim: ENGINE_VERBATIM, numbers: ENGINE_NUMBERS, eicas: ENGINE_EICAS, eps: ENGINE_EPS,
        sortMemoryFirst: true, conditionalSteps: true, valueMinWidth: 190,
      }}
      sims={[
        { active: s.fault === 'hot',     onClick: () => armFault('hot'),     label: 'Hot Start',  kind: 'caution', col: 1, row: 1 },
        { active: s.fault === 'hung',    onClick: () => armFault('hung'),    label: 'Hung Start', kind: 'caution', col: 2, row: 1 },
        { active: s.fault === 'nostart', onClick: () => armFault('nostart'), label: 'No Start',   kind: 'caution', col: 3, row: 1 },
        { active: s.failed,              onClick: failEngine,                label: 'Engine Failure', kind: 'warn', col: 1, row: 2 },
        { active: !!s.fire, onClick: () => act(m => { m.fire = m.fire ? null : ['false', 'itt', 'erratic'][Math.floor(Math.random() * 3)]; }),
          label: 'Fire', kind: 'warn', col: 2, row: 2 },
      ]}
    >
      <>
        {info?.items?.length > 0 && <InfoModal {...info} onClose={closeInfo} theme={C} />}
        {popup && <SystemPopup id={popup} engine={s} onClose={closePopup} />}

        <svg ref={svgEl} viewBox={`0 0 ${VB_W} ${VB_H}`} width="100%" style={{ display: 'block' }}
          onMouseLeave={() => setHover(null)}>
        <PartCtx.Provider value={parts}>
          <defs>
            <linearGradient id="engAxialTemp" gradientUnits="userSpaceOnUse" x1={630} x2={546} y1={0} y2={0}>
              <stop offset="0" stopColor={C_AMB} />
              <stop offset="1" stopColor={s.cAxial} />
            </linearGradient>
          </defs>

          {/* ══════════════ CASING ══════════════ */}
          {/* The line to the top nozzle. On a start its fuel arrives later than the bottom
              nozzle's. */}
          <path d={FUEL_TOP} fill="none" stroke={C.fuelLine} strokeWidth={3} strokeLinejoin="round" />
          {s.fuel2 && <Dashes d={FUEL_TOP} g="fuel" w={1.3} dash="6 5" p={11} ms={520} />}
          <path d={outline(CASING)} fill={C.engineFill} stroke={C.engineStroke} strokeWidth={1.6} strokeLinejoin="round" />

          {/* ══════════════ GAS PATH ══════════════ */}
          {/* Painted rear to front. The annulus goes down before the combustion
              chamber it surrounds, so the chamber's own wall is the line between them. */}
          <g stroke={C.engineStroke} strokeWidth={0.9} strokeLinejoin="round">
            <path d={both(G_INLET)} fill={C_AMB} />
            <path d={both(G_AXIAL)} fill="url(#engAxialTemp)" />
            <path d={both(G_IMPELLER)} fill={s.cImp} />
            <path d={both(G_ANNULUS)} fill={s.cAnn} />
            <path d={both(G_COMB)} fill={s.cComb} stroke={C.text} strokeWidth={1.2} />
            <path d={both(G_CT)} fill={s.cCt} />
            <path d={both(G_PT)} fill={s.cPt} />
            <path d={both(G_EXHAUST)} fill={s.cExh} />
          </g>
          {/* The inlet screen, across the mouth of the plenum */}
          {[1, -1].map(sg => (
            <line key={sg} x1={642} y1={CY - sg * 124} x2={672} y2={CY - sg * 124}
              stroke={C.text} strokeWidth={2.2} strokeDasharray="2 2" />
          ))}

          {AIR_FLOW}
          {(s.fire === 'itt' || s.fire === 'erratic') && FLAMES}
          {ARROWS}
          {ROTORS}

          {/* ══════════════ FUEL AND IGNITION ══════════════ */}
          {/* Fuel leaves the FMU on the accessory gearbox and runs forward outside the
              casing to the nozzles in the chamber's forward end. */}
          <path d={`M 800,${FMU.y + FMU.h} V 396 H 446 V ${CY + 130}`} fill="none" stroke={C.fuelLine} strokeWidth={3} />
          {s.fuel && <Dashes d={`M 800,${FMU.y + FMU.h} V 396 H 446 V ${CY + 130}`} g="fuel" w={1.3} dash="6 5" p={11} ms={520} />}
          {/* Two of the 14 nozzles that ring the gas generator case: the section cuts
              one at the top and one at the bottom. Each comes in through the case from
              the side and protrudes into the combustion chamber. The tubes that join
              them run round the case, out of the plane of the drawing. */}
          {[1, -1].map(sg => {
            const y = r => CY + sg * r;
            return (
              <Named key={sg} k="fuelnozzle" x={438} y={Math.min(y(104), y(132))} w={16} h={28} r={3}>
                <path d={`M 440,${y(130)} V ${y(112)} L 446,${y(106)} L 452,${y(112)} V ${y(130)} Z`}
                  fill={C.box} stroke={C.text} strokeWidth={1.1} strokeLinejoin="round" />
                {(sg === 1 ? s.fuel : s.fuel2) && (
                  <path d={`M 446,${y(105)} L 439,${y(93)} M 446,${y(105)} L 446,${y(91)} M 446,${y(105)} L 453,${y(93)}`}
                    stroke={C.fuelLine} strokeWidth={1.2} strokeDasharray="2 2" />
                )}
              </Named>
            );
          })}

          {/* The 4 o'clock igniter, through the casing into the chamber, and its exciter */}
          <Named k="igniter" x={470} y={CY + 108} w={20} h={40} r={3}>
            <rect x={478} y={CY + 108} width={4} height={28} fill={C.box} stroke={C.text} strokeWidth={1} />
            <rect x={470} y={CY + 136} width={20} height={12} rx={2} fill={C.box} stroke={C.text} strokeWidth={1.1} />
            {s.ign && (
              <path d={`M 480,${CY + 98} l 2.5,5 5,1 -4,3.5 1,5.5 -4.5,-3 -4.5,3 1,-5.5 -4,-3.5 5,-1 Z`}
                fill={C.signalLive} stroke={C.text} strokeWidth={0.6} />
            )}
          </Named>

          {/* ══════════════ POWER SECTION ══════════════ */}
          <Named k="rgb" x={RGB.x} y={CY - RGB.r} w={RGB.w} h={RGB.r * 2} r={4}>
            <rect x={RGB.x} y={CY - RGB.r} width={RGB.w} height={RGB.r * 2} rx={4}
              fill={C.metalFill} stroke={C.text} strokeWidth={1.2} />
            {RGB_GEARS}
            <Lbl x={RGB.x + RGB.w / 2} y={CY - 60} lines={['REDUCTION GEAR BOX', 'TWO-STAGE PLANETARY']} size={7.5} lh={9.5} />
          </Named>
          <Named k="propshaft" x={44} y={CY - 22} w={52} h={44} r={3} />
          <Named k="piu" x={124} y={CY - 98} w={28} h={16} r={2}>
            <rect x={124} y={CY - 98} width={28} height={16} rx={2} fill={C.box} stroke={C.text} strokeWidth={1.2} />
            <text x={138} y={CY - 90} style={{ ...T.sym, fontSize: 7 }}>PIU</text>
          </Named>
          <Named k="pma" x={166} y={CY - 98} w={28} h={16} r={2}>
            <rect x={166} y={CY - 98} width={28} height={16} rx={2} fill={C.box} stroke={C.text} strokeWidth={1.2} />
            <text x={180} y={CY - 90} style={{ ...T.sym, fontSize: 7 }}>PMA</text>
          </Named>
          <Named k="torqueprobe" x={226} y={CY - 110} w={16} h={28} r={3}>
            <path d={`M 229,${CY - 82} L 233,${CY - 108} L 240,${CY - 107} L 237,${CY - 82} Z`}
              fill={C.box} stroke={C.text} strokeWidth={1.1} strokeLinejoin="round" />
          </Named>
          <Named k="chipdetector" x={166} y={CY + 82} w={24} h={16} r={2}>
            <rect x={166} y={CY + 82} width={24} height={14} rx={2} fill={C.box} stroke={C.text} strokeWidth={1.1} />
            <path d={`M 173,${CY + 82} v -6 M 183,${CY + 82} v -6`} stroke={C.text} strokeWidth={1.8} />
          </Named>

          {/* ══════════════ ACCESSORY SECTION ══════════════ */}
          <Named k="agb" x={AGB.x} y={CY - AGB.r} w={AGB.w} h={AGB.r * 2} r={8}>
            <rect x={AGB.x} y={CY - AGB.r} width={AGB.w} height={AGB.r * 2} rx={8}
              fill={C.metalFill} stroke={C.text} strokeWidth={1.3} />
            {AGB_GEARS}
          </Named>
          <Named k="startergen" x={SG.x} y={SG.y} w={SG.w} h={SG.h} r={4}>
            <rect x={SG.x} y={SG.y} width={SG.w} height={SG.h} rx={4}
              fill={s.starter ? C.cautionTint : C.box} stroke={C.text} strokeWidth={1.2} />
            <Lbl x={SG.x + SG.w / 2} y={SG.y + 20} lines={['STARTER/', 'GENERATOR']} size={7.5} lh={9} />
          </Named>
          <Named k="fmu" x={FMU.x} y={FMU.y} w={FMU.w} h={FMU.h} r={4}>
            <rect x={FMU.x} y={FMU.y} width={FMU.w} height={FMU.h} rx={4} fill={C.box} stroke={C.text} strokeWidth={1.2} />
            <Lbl x={FMU.x + FMU.w / 2} y={FMU.y + 20} lines={['FMU AND', 'FUEL PUMP']} size={7.5} lh={9} />
          </Named>

          {/* ══════════════ LINKS TO THE OTHER SYSTEMS ══════════════ */}
          <SysLink id="prop" x={26} y={CY + 34} w={66} lines={['TO PROPELLER', 'SYSTEM']} to={`M 59,${CY + 34} V ${CY + 22}`} />
          <SysLink id="elec" x={800} y={118} w={70} lines={['TO ELECTRICAL', 'SYSTEM']} to={`M 830,140 V ${SG.y}`} />
          <SysLink id="oil" x={668} y={CY + 114} w={62} lines={['TO OIL', 'SYSTEM']} to={`M 705,${CY + 114} V ${CY + AGB.r}`} />
          <SysLink id="hyds" x={736} y={CY + 114} w={62} lines={['TO HYDRAULIC', 'SYSTEM']} to={`M 750,${CY + 114} V ${CY + AGB.r}`} />
          <SysLink id="fuel" x={806} y={FMU.y + FMU.h + 12} w={44} lines={['TO FUEL', 'SYSTEM']} to={`M 828,${FMU.y + FMU.h + 12} V ${FMU.y + FMU.h}`} />

          {/* P3 bleed port, off the compressor discharge */}
          <Named k="p3bleed" x={500} y={CY - 136} w={14} h={14} r={2}>
            <rect x={503} y={CY - 133} width={8} height={10} fill={s.cAnn} stroke={C.text} strokeWidth={1} />
            <text x={507} y={CY - 141} style={{ ...T.mini, fontSize: 7 }}>P3</text>
          </Named>

          {/* ══════════════ CLICK TARGETS ON THE GAS PATH ══════════════ */}
          {[1, -1].map(sg => {
            const top = r => (sg > 0 ? CY - r : CY + r);
            const band = (r0, r1) => ({ y: Math.min(top(r0), top(r1)), h: Math.abs(r1 - r0) });
            return (
              <g key={sg}>
                <Named k="compressorinlet" x={632} {...band(30, 124)} w={40} r={4} />
                <Named k="airinlet" x={622} {...band(126, 150)} w={44} r={4} />
                <Named k="combustionchamber" x={440} {...band(80, 112)} w={74} r={4} />
                <Named k="exhaustcase" x={268} {...band(42, 134)} w={116} r={4} />
              </g>
            );
          })}
          <Named k="axialcompressor" x={548} y={CY - 76} w={82} h={152} r={4} />
          <Named k="centrifugalcompressor" x={518} y={CY - 84} w={28} h={168} r={4} />
          <Named k="compressorturbine" x={444} y={CY - 78} w={20} h={156} r={4} />
          <Named k="powerturbine" x={388} y={CY - 80} w={32} h={160} r={4} />

          {/* Where ITT is read: in the gas between the compressor turbine and the power
              turbines, all the way round. */}
          <Named k="itt" x={424} y={CY - 62} w={20} h={124} r={3}>
            {[1, -1].map(sg => (
              <g key={sg}>
                <path d={`M 434,${CY + sg * 8} V ${CY + sg * 54}`} stroke={C.text} strokeWidth={1.4} />
                <circle cx={434} cy={CY + sg * 57} r={3.4} fill={C.box} stroke={C.text} strokeWidth={1.3} />
              </g>
            ))}
            <text x={434} y={CY} style={{ ...T.sym, fontSize: 7.5 }}>ITT</text>
          </Named>

          {/* ══════════════ CONTROL ══════════════ */}
          {/* What the PMU commands on a start: the starter, the igniters and the fuel.
              A run is live while the PMU is commanding it; in MANUAL the starter
              turns without it. */}
          <El d={`M ${PMU.x + PMU.w},${PMU.y + 8} H 860 V ${SG.y + SG.h / 2} H ${SG.x + SG.w}`} live={s.seq && s.starter} />
          <El d={`M ${PMU.x + PMU.w},${PMU.y + 16} H 853 V ${FMU.y + FMU.h / 2} H ${FMU.x + FMU.w}`} live={s.fuel} />
          <El d={`M ${PMU.x + 20},${PMU.y} V 403 H 480 V ${CY + 148}`} live={s.ign} />
          <El d={`M ${PCL_X + PCL_W - 4},${CTL_Y + 16} V ${PMU.y + 8} H ${PMU.x}`} live={s.pcl !== 'off'} />
          {/* The STARTER switch: AUTO/RESET asks the PMU for a start; MANUAL engages the
              starter itself, which is why it works with the PMU off. */}
          <El d={`M ${STR_X + STR_W},${CTL_Y + 29} H ${STR_X + STR_W + 12} V ${PMU.y + 17} H ${PMU.x}`} live={s.seq} />
          <El d={`M ${STR_X + STR_W},${CTL_Y + 89} H ${STR_X + STR_W + 22} V 441 H 868 V ${SG.y + SG.h - 10} H ${SG.x + SG.w}`}
            live={s.sw === 'manual'} />
          <Named k="pmu" x={PMU.x} y={PMU.y} w={PMU.w} h={PMU.h} r={2}>
            <rect x={PMU.x} y={PMU.y} width={PMU.w} height={PMU.h} rx={2} fill={C.box} stroke={C.text} strokeWidth={1.1} />
            <text x={PMU.x + PMU.w / 2} y={PMU.y + 8} style={{ ...T.sym, fontSize: 6.5 }}>POWER MANAGEMENT</text>
            <text x={PMU.x + PMU.w / 2} y={PMU.y + 16.5} style={{ ...T.sym, fontSize: 6.5 }}>UNIT (PMU)</text>
          </Named>

          {/* ══════════════ COCKPIT ══════════════ */}
          <Named k="edm" x={GP.x} y={GP.y} w={GP.w} h={GP.h} r={5}>
            <EicasDisplay v={s} />
          </Named>

          <Stack x={PCL_X} w={PCL_W} title="PCL" onPick={setPcl} options={[
            { label: 'MAX',   val: 'max',   on: s.pcl === 'max' },
            { label: 'IDLE',  val: 'idle',  on: s.pcl === 'idle' },
            { label: 'START', val: 'start', on: s.pcl === 'start' },
            { label: 'OFF',   val: 'off',   on: s.pcl === 'off' },
          ]} />
          <Stack x={STR_X} w={STR_W} title="STARTER" onPick={setSw} options={[
            { label: 'AUTO/RESET', val: 'auto',   on: s.seq },
            { label: 'NORM',       val: 'norm',   on: !s.seq && s.sw === 'norm' },
            { label: 'MANUAL',     val: 'manual', on: s.sw === 'manual' },
          ]} />
          <Stack x={STR_X} y={IGN_Y} w={STR_W} title="IGNITION" onPick={v => act(m => { m.ignSw = v; })} options={[
            { label: 'ON',   val: 'on',   on: s.ignSw === 'on' },
            { label: 'NORM', val: 'norm', on: s.ignSw === 'norm' },
          ]} />
          <Named k="ignitionswitch" x={STR_X + 10} y={IGN_Y - 3} w={STR_W - 20} h={16} r={3} />
          <Named k="pcl" x={PCL_X + 4} y={CTL_Y - 3} w={PCL_W - 24} h={16} r={3} />
          <Named k="starterswitch" x={STR_X + 10} y={CTL_Y - 3} w={STR_W - 20} h={16} r={3} />

          {[['QUICK START', quickStart, 0], ['QUICK SHUTDOWN', quickShutdown, 30]].map(([label, fn, dy]) => (
            <g key={label} className="dgm-hot" onClick={fn}>
              <rect x={QS.x} y={QS.y + dy} width={QS.w} height={QS.h} rx={3} fill={C.boxAlt} stroke={C.accentInk} strokeWidth={1.1} />
              <text x={QS.x + QS.w / 2} y={QS.y + dy + QS.h / 2} style={{ ...T.sym, fontSize: 8, letterSpacing: '0.08em', fill: C.accentInk }}>
                {label}
              </text>
            </g>
          ))}

          <Named k="fire" x={FL.x - 4} y={FL.y - 4} w={FL.w + 8} h={FL.h + 8} r={5}>
            <FireLight on={!!s.fire} />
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

export default T6BEngineDiagram;
