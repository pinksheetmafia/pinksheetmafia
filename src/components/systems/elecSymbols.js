// ─────────────────────────────────────────────────────────────────────────────
//  Schematic symbols for the electrical diagrams (the T-6B's and the T-44C's): box, bus
//  bar, switch, relay, panel outline, EICAS readout, wire, crossover hop, ground, circuit
//  breaker, current limiter, breaker list, shunt and the failure X. Moved here unchanged
//  from the T-6B diagram when the T-44C's was drawn, so the two share one copy.
// ─────────────────────────────────────────────────────────────────────────────
import { useContext, createContext } from 'react';
import { createPortal } from 'react-dom';
import { HotRing } from './Hot';
import { THEME, DIAGRAM_FONT } from './diagramTheme';
import { El } from './Notation';

// ── Colors: shared THEME + electrical bus colors ─────────────────────
export const ELEC_COLORS = {
  hot: '#b07800', bat: '#1565c0', gen: '#b83838', avi: '#6a3db8', aux: '#007070',
  wire: THEME.wireLive,
};

const C = { ...THEME, ...ELEC_COLORS };
const FONT = DIAGRAM_FONT;

// ── Clickable component box ──────────────────────────────────────────
export function Box({ x, y, w, h, rx = 3, id, sel, onSel, hi, children }) {
  const active = id && sel === id;
  const color  = hi ?? C.bat;
  return (
    <g className={id ? 'dgm-hot' : undefined} onClick={id ? () => onSel(id) : undefined}>
      <rect x={x} y={y} width={w} height={h} rx={rx}
        fill={active ? `${color}22` : C.box}
        stroke={active ? color : C.stroke}
        strokeWidth={active ? 0.9 : 0.5} />
      {children}
      {id && <HotRing x={x} y={y} w={w} h={h} r={rx + 2} out={2} />}
    </g>
  );
}

// ── Colored bus bar ──────────────────────────────────────────────────
export function Bus({ x, y, w, label, color, id, sel, onSel }) {
  const active = id && sel === id;
  return (
    <g className={id ? 'dgm-hot' : undefined} onClick={id ? () => onSel(id) : undefined}>
      <rect x={x} y={y} width={w} height={10} rx={2} fill={color} opacity={active ? 1 : 0.88} />
      {active && <rect x={x-1} y={y-1} width={w+2} height={12} rx={2} fill="none" stroke={color} strokeWidth={1} opacity={0.7} />}
      <text x={x + w / 2} y={y + 5}
        style={{ fontFamily: FONT, fontSize: 6.5, fontWeight: 700, fill: '#04080e',
          textAnchor: 'middle', dominantBaseline: 'central', letterSpacing: '0.04em' }}>
        {label}
      </text>
      {id && <HotRing x={x} y={y} w={w} h={10} r={3} out={1.5} />}
    </g>
  );
}

// ── Switch — lifting arm symbol ───────────────────────────────────────
export function Sw({ x, y, isOn = false, onToggle, isLive = false}) {
  const color = isOn & isLive ? C.wire : C.wireDead;
  const mid   = y + 9;
  const lc    = x + 4;
  const rc    = x + 24;
  return (
    <g className={onToggle ? 'dgm-hot' : undefined} onClick={onToggle}>
      <circle cx={lc} cy={mid} r={1.8} fill={color} />
      <circle cx={rc} cy={mid} r={1.8} fill={color} />
      {isOn
        ? <line x1={lc} y1={mid} x2={rc} y2={mid}   stroke={color} strokeWidth={1.2} />
        : <line x1={lc} y1={mid} x2={rc} y2={mid-9} stroke={color} strokeWidth={1.2} />
      }
    </g>
  );
}

// ── Relay — box with wire separated on both sides ─────────────────────
// OFF: wire terminates at box walls with visible internal gap
// ON:  gap bridges, box tinted live-wire color
// live: controls color/animation — defaults to isOn if not provided
export function Rly({ x, y, label, isOn = false, live, onToggle }) {
  const powered = live !== undefined ? live : isOn;
  const color = powered ? C.wire : C.wireDead;
  const mid   = y + 9;
  const bx    = x, bw = 16, bh = 12; // relay box

  return (
    // Only the relays wired to a handler are clickable — several are drawn purely as
    // schematic state, and a pointer cursor on those promised detail that never opened.
    <g className={onToggle ? 'dgm-hot' : undefined} onClick={onToggle}>
      {/* Background cover — masks any wire passing behind the relay */}
      <rect x={bx - 1} y={mid - bh/2 - 1} width={bw + 2} height={bh + 2} rx={1} fill={C.bg} />
      {/* Relay box */}
      <rect x={bx} y={mid - bh/2} width={bw} height={bh} rx={1}
        fill={powered ? `${C.wire}1a` : C.box} stroke={color} strokeWidth={0.7} />
      {/* Left wire — stops at box left wall */}
      <line x1={x} y1={mid} x2={x+4} y2={mid} stroke={color} strokeWidth={1} />
      {/* Bridge line when ON */}
      {isOn && (
        <line x1={bx+4} y1={mid} x2={bx+bw-4} y2={mid} stroke={color} strokeWidth={1} />
      )}
      {!isOn && (
        <line x1={bx+4} y1={mid-3} x2={bx+bw-4} y2={mid-3} stroke={color} strokeWidth={1} />
      )}
      {/* Right wire — starts at box right wall */}
      <line x1={bx+bw-4} y1={mid} x2={bx+bw} y2={mid} stroke={color} strokeWidth={1} />
      {/* Label below */}
      <text x={x+bw/2} y={y-1}
        style={{ fontFamily: FONT, fontSize: 5.5, fill: color,
          textAnchor: 'middle', dominantBaseline: 'central', letterSpacing: '0.03em' }}>
        {Array.isArray(label)
          ? label.map((line, i) => <tspan key={i} x={x+bw/2} dy={i === 0 ? -(label.length - 1) * 7 : 7}>{line}</tspan>)
          : label}
      </text>
      {onToggle && <HotRing x={bx} y={mid - bh/2} w={bw} h={bh} r={2} out={2} />}
    </g>
  );
}

// ── Panel dashed outline ─────────────────────────────────────────────
export function Panel({ x, y, w, h, label }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={5}
        fill="none" stroke={C.stroke} strokeWidth={0.5} strokeDasharray="5 3" />
      <text x={x + w / 2} y={y - 5}
        style={{ fontFamily: FONT, fontSize: 7.5, fill: C.muted,
          textAnchor: 'middle', dominantBaseline: 'central', letterSpacing: '0.09em' }}>
        {label}
      </text>
    </g>
  );
}

// ── EICAS electrical display ─────────────────────────────────────────
// x,y: top-left. on=false → blank (powered off). amps/volts are numbers.
export function EICASDisplay({ x, y, w = 82, h = 38, on = true, amps = 0, volts = 0 }) {
  const DG = '#ffffff'; // display green
  const sign = amps >= 0 ? '+' : '−';
  const ampsStr = `${sign}${Math.abs(Math.round(amps))} AMPS`;
  const voltsStr = `${volts.toFixed(1)} VOLTS`;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={2}
        fill="#000" stroke={C.bat} strokeWidth={0.7} />
      {on && (
        <>
          <text x={x + w / 2} y={y + h * 0.36}
            style={{ fontFamily: FONT, fontSize: 9, fontWeight: 700, fill: DG,
              textAnchor: 'middle', dominantBaseline: 'central', letterSpacing: '0.06em' }}>
            {ampsStr}
          </text>
          <text x={x + w / 2} y={y + h * 0.72}
            style={{ fontFamily: FONT, fontSize: 8, fontWeight: 700, fill: DG,
              textAnchor: 'middle', dominantBaseline: 'central', letterSpacing: '0.06em' }}>
            {voltsStr}
          </text>
        </>
      )}
    </g>
  );
}

// ── Wire segment ─────────────────────────────────────────────────────
// d: SVG path string, e.g. "M 10 20 L 50 20 L 50 80"
// Live: the shared signal run (Notation `El`), as on every other diagram. Dead: a solid
// faint line rather than El's dashes, so on this page, where wires are the subject,
// an unpowered wire reads as a plain conductor and only power moves.
export function Wire({ d, live = false, reverse = false, dim = false }) {
  if (!live) return <path d={d} stroke={C.stroke} strokeWidth={1.5} fill="none" opacity={0.5} />;
  return <El d={d} live rev={reverse} dim={dim} />;
}

// ── Wire crossover hop ───────────────────────────────────────────────
// Place on the wire that jumps OVER the other.
// x,y: center of the crossing point
// dir: 'h' = horizontal wire hopping (arc bulges up)
//      'v' = vertical wire hopping (arc bulges right)
// live: match to the Wire's live prop
export const HopLayerContext = createContext(null);

// rev: the wire under the hop carries current right to left (the arc is drawn left to right).
export function HopShape({ x, y, dir = 'h', live = false, dim = false, rev = false, r = 5 }) {
  const arc = dir === 'h'
    ? `M ${x - r} ${y} A ${r} ${r} 0 0 1 ${x + r} ${y}`
    : `M ${x} ${y - r} A ${r} ${r} 0 0 1 ${x} ${y + r}`;
  if (!live) return <path d={arc} fill="none" stroke={C.stroke} strokeWidth={1.5} opacity={0.35} />;
  return <El d={arc} live rev={rev} dim={dim} />;
}

export function Hop(props) {
  const hopLayer = useContext(HopLayerContext);
  const shape = <HopShape {...props} />;
  return hopLayer ? createPortal(shape, hopLayer) : shape;
}

// ── Ground symbol — x,y is the tip (top of stem) ────────────────────
export function Ground({ x, y }) {
  return (
    <g>
      <line x1={x - 8} y1={y}   x2={x + 8} y2={y}   stroke={C.stroke} strokeWidth={1} />
      <line x1={x - 5.5} y1={y + 4} x2={x + 5.5} y2={y + 4} stroke={C.stroke} strokeWidth={1} />
      <line x1={x - 3} y1={y + 8} x2={x + 3} y2={y + 8} stroke={C.stroke} strokeWidth={1} />
    </g>
  );
}

// ── Circuit breaker symbol ───────────────────────────────────────────
// x,y: center of the crossing point (same as Hop).
// The arc + T lifts upward when open, leaving the terminal circles behind.
// rev: as on Hop, current runs right to left through the breaker.
export function CB({ x, y, isOpen = false, live = false, dim = false, rev = false, onToggle, label, legend = false}) {
  const r        = 5;
  const lift     = isOpen ? 4 : 0;
  const arcLive  = live && !isOpen;
  const arcColor   = legend || arcLive ? C.muted : C.stroke;
  const arcOpacity = (legend || arcLive) ? 1 : 0.35;
  const arc  = `M ${x - r} ${y-2} A ${r} ${r} 0 0 1 ${x + r} ${y-2}`;
  const topY = y - r - 2;
  const tStem = 3;
  const tBar  = 6;
  const cr = 2;
  return (
    // Same gate as Sw and Rly: a breaker is only a click target when it has a handler
    // (the legend copy and the fixed breakers do not).
    <g className={onToggle ? 'dgm-hot' : undefined} onClick={onToggle}>
      {/* Arc + T — translate upward when open */}
      <g style={{ transform: `translateY(${-lift}px)`, transition: 'transform 0.18s ease' }}>
        {arcLive
          ? <El d={arc} live rev={rev} dim={dim} />
          : <path d={arc} fill="none" stroke={arcColor} strokeWidth={1.5} opacity={arcOpacity} />}
        <line x1={x} y1={topY} x2={x} y2={topY - tStem}
          stroke={arcColor} strokeWidth={1} opacity={arcOpacity} />
        <line x1={x - tBar/2} y1={topY - tStem} x2={x + tBar/2} y2={topY - tStem}
          stroke={arcColor} strokeWidth={1} opacity={arcOpacity} />
      </g>
      {/* Solid background circles — full opacity fill to mask wires */}
      <circle cx={x - r} cy={y} r={cr} fill={C.bg} stroke="none" />
      <circle cx={x + r} cy={y} r={cr} fill={C.bg} stroke="none" />
      {/* Stroked rings on top with controlled opacity */}
      <circle cx={x - r} cy={y} r={cr} fill="none"
        stroke={arcColor} strokeWidth={0.8} strokeOpacity={arcOpacity} />
      <circle cx={x + r} cy={y} r={cr} fill="none"
        stroke={arcColor} strokeWidth={0.8} strokeOpacity={arcOpacity} />
      {/* Optional label below — string or string[] */}
      {label && (Array.isArray(label) ? label : [label]).map((line, i) => (
        <text key={i} x={x} y={y + cr + 7 + i * 7}
          style={{ fontFamily: FONT, fontSize: 5.5, fill: C.muted,
            textAnchor: 'middle', dominantBaseline: 'central', letterSpacing: '0.04em' }}>
          {line}
        </text>
      ))}
    </g>
  );
}

// ── Current limiter symbol ───────────────────────────────────────────
// Placed on a vertical wire: circle → down-triangle → up-triangle → circle
export function Limiter({ cx, cy, color = C.muted }) {
  const r = 2;
  const s = 9;
  const h = s * Math.sqrt(3) / 2; // ≈ 7.79
  const gap = 1.5;
  const tcY = cy - h/2 - gap - r;
  const bcY = cy + h/2 + gap + r;
  const dtY = cy - h/2 - gap;     // down-triangle base y
  const utY = cy + h/2 + gap;     // up-triangle base y
  return (
    <g>
      <circle cx={cx} cy={tcY} r={r} fill={C.bg} stroke={color} strokeWidth={0.8} />
      <polygon points={`${cx-s/2},${dtY} ${cx+s/2},${dtY} ${cx},${cy}`}
        fill={C.bg} stroke={color} strokeWidth={0.8} />
      <polygon points={`${cx-s/2},${utY} ${cx+s/2},${utY} ${cx},${cy}`}
        fill={C.bg} stroke={color} strokeWidth={0.8} />
      <circle cx={cx} cy={bcY} r={r} fill={C.bg} stroke={color} strokeWidth={0.8} />
    </g>
  );
}

// ── CB item list (1 or 2 columns) ────────────────────────────────────
export function CBList({ x, y, items, cols = 2, colW = 148, rowH = 9, color, extraH = 0, live = false, id, sel, onSel }) {
  const perCol = Math.ceil(items.length / cols);
  const totalH = perCol * rowH;
  const totalW = cols * colW;
  const active = id && sel === id;
  return (
    <g className={id ? 'dgm-hot' : undefined} onClick={id ? () => onSel(id) : undefined}>
      {color && (
        <rect x={x - 3} y={y - 2} width={totalW + 6} height={totalH + 4 + extraH} rx={2}
          fill={live ? `${color}33` : `${color}0d`} stroke={active ? color : color} strokeWidth={active ? 1 : 0.5} opacity={active ? 1 : 0.7} />
      )}
      {items.map((item, i) => {
        const col = i < perCol ? 0 : 1;
        const row = col === 0 ? i : i - perCol;
        return (
          <text key={i} x={x + col * colW + 3} y={y + row * rowH + 5}
            style={{ fontFamily: FONT, fontSize: 6.5, fill: C.muted,
              textAnchor: 'start', dominantBaseline: 'central' }}>
            {item}
          </text>
        );
      })}
      {id && <HotRing x={x - 3} y={y - 2} w={totalW + 6} h={totalH + 4 + extraH} r={4} out={2} />}
    </g>
  );
}

// ── Shunt symbol ─────────────────────────────────────────────────────
// Horizontal: [+□]──[thin rect]──[□−]  with "SHUNT" label above
export function Shunt({ cx, cy, color = C.muted }) {
  const sqS  = 6;     // square side
  const rectW = 8;   // skinny middle rectangle width
  const rectH = 4;    // skinny middle rectangle height
  const gap  = 0;     // gap between elements
  const lsX  = cx - rectW / 2 - gap - sqS;  // left square left edge
  const rsX  = cx + rectW / 2 + gap;         // right square left edge
  return (
    <g>
      <text x={cx} y={cy - sqS / 2 - 5}
        style={{ fontFamily: FONT, fontSize: 6, fill: color,
          textAnchor: 'middle', dominantBaseline: 'central', letterSpacing: '0.1em' }}>
        SHUNT
      </text>
      {/* Left terminal square with + */}
      <rect x={lsX} y={cy - sqS / 2} width={sqS} height={sqS}
        fill={C.bg} stroke={color} strokeWidth={0.6} />
      <text x={lsX + sqS / 2} y={cy}
        style={{ fontFamily: FONT, fontSize: 8, fill: color,
          textAnchor: 'middle', dominantBaseline: 'central' }}>
        +
      </text>
      {/* Middle skinny rectangle */}
      <rect x={cx - rectW / 2} y={cy - rectH / 2} width={rectW} height={rectH}
        fill={C.bg} stroke={color} strokeWidth={0.6} />
      {/* Right terminal square with − */}
      <rect x={rsX} y={cy - sqS / 2} width={sqS} height={sqS}
        fill={C.bg} stroke={color} strokeWidth={0.6} />
      <text x={rsX + sqS / 2} y={cy}
        style={{ fontFamily: FONT, fontSize: 8, fill: color,
          textAnchor: 'middle', dominantBaseline: 'central' }}>
        −
      </text>
    </g>
  );
}

// ── Red X failure overlay ─────────────────────────────────────────────
export function RedX({ cx, cy, size = 14 }) {
  const h = size / 2;
  return (
    <g opacity={0.55}>
      <line x1={cx - h} y1={cy - h} x2={cx + h} y2={cy + h} stroke={C.warningText} strokeWidth={2} strokeLinecap="round" />
      <line x1={cx + h} y1={cy - h} x2={cx - h} y2={cy + h} stroke={C.warningText} strokeWidth={2} strokeLinecap="round" />
    </g>
  );
}
