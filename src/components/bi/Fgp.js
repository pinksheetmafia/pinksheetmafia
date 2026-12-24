import React, { useEffect, useRef, useState } from 'react';

// The flight guidance panel (NATOPS §20.5.1.1.1), drawn from the cockpit poster's
// (public/images/t44c-main.webp): every button, knob and label where the poster has it, the panel
// squeezed across, over the PFD as on the glareshield. The pilot's FD button is there without its
// CRS knob (the copilot's, which works a director not drawn here, is left out), and the SPEED knob is left out; HDG and ALT are push buttons only. Its buttons work
// the flight guidance (fgs.js).
//
// With `knobs` it is the whole panel, as the cockpit poster's page brings it up: the copilot's FD
// and both CRS knobs, the SPEED knob, and every knob turned by a − and a + (held, it runs on) with
// what it has set in small figures under it, since there the PFD is small. `knobs` is
// `{ values: { crs1, spd, hdg, alt, crs2 }, onTurn(name, by) }`.
// Hardware, so its colours are its own in both themes.

const W = 420;
// The whole panel runs on to the copilot's FD and CRS2, past the YD/AP DISC bar.
const W_FULL = 452;
const H = 86;
// The poster's x from the pilot's FD to the YD/AP DISC bar, 110 to 2230 px, to this drawing's.
const X = (px) => 10 + (px - 110) * ((W - 20) / 2120);

const TOP = 13; // the upper labels
const BTN = [17, 33]; // the upper buttons' top and bottom
const MID = 47; // the middle labels
const LOW = [51, 67]; // the lower buttons
const KNOB_Y = 65; // the knobs' centre

const BUTTONS = [
  { px: 165, label: 'FD', id: 'FD' },
  { px: 343, label: 'VS', id: 'VS' },
  { px: 853, label: 'FLC', id: 'FLC' },
  { px: 1040, label: 'NAV', id: 'NAV' },
  { px: 1229, label: 'HDG', id: 'HDG' },
  { px: 1417, label: 'APPR', id: 'APPR' },
  { px: 1605, label: 'ALT', id: 'ALT' },
  { px: 1793, label: 'YD', id: 'YD' },
  { px: 2055, label: 'AP', id: 'AP' },
];
const LOWER = [
  { px: 343, label: 'VNAV', id: 'VNAV' },
  { px: 1040, label: '1/2 BANK', id: 'HALF', small: true }, // a size down, to fit its column
  { px: 1793, label: 'CPL', id: 'CPL' },
];
const RULES = [250, 752, 947, 1512].map(X);
const BARS = [1703].map(X);

// A button presses in while held and springs back.
function Button({ x, y0, y1, label, onPress }) {
  const [down, setDown] = useState(false);
  const up = () => setDown(false);
  return (
    <rect
      x={x - 9} y={y0 + (down ? 1 : 0)} width={18} height={y1 - y0} rx={2}
      className={`bi-fgp-btn bi-fgp-press${down ? ' bi-fgp-btn--down' : ''}`}
      role="button" aria-label={label}
      onPointerDown={() => setDown(true)} onPointerUp={up} onPointerLeave={up} onClick={onPress}
    />
  );
}

// The pitch wheel: a click on its upper half rolls it down (nose down, DOWN is at the top), on its
// lower half up, a step of VS or pitch each (`onRoll`, -1 or +1). Its ridges turn a step each click.
const WHEEL_TOP = 6;
const WHEEL_H = H - 12;
const RIDGE = 6.4;
// `turn` counts the clicks it has turned (fgs.js), by mouse or key.
function Wheel({ x, turn, onRoll }) {
  const roll = (by) => onRoll(by);
  const ridges = [];
  for (let i = -1; i <= Math.ceil(WHEEL_H / RIDGE) + 1; i += 1) {
    const y = WHEEL_TOP + 3 + i * RIDGE + (((turn * RIDGE) / 3) % RIDGE + RIDGE) % RIDGE;
    if (y > WHEEL_TOP + 2 && y < WHEEL_TOP + WHEEL_H - 2) ridges.push(<path key={i} d={`M${x - 4} ${y}h8`} className="bi-fgp-rule" />);
  }
  return (
    <g>
      <rect x={x - 5} y={WHEEL_TOP} width={10} height={WHEEL_H} rx={5} className="bi-fgp-wheel" />
      {ridges}
      <rect
        x={x - 7} y={WHEEL_TOP} width={14} height={WHEEL_H / 2} fill="transparent" className="bi-fgp-press"
        role="button" aria-label="Pitch wheel, roll down" onClick={() => roll(-1)}
      />
      <rect
        x={x - 7} y={WHEEL_TOP + WHEEL_H / 2} width={14} height={WHEEL_H / 2} fill="transparent" className="bi-fgp-press"
        role="button" aria-label="Pitch wheel, roll up" onClick={() => roll(1)}
      />
    </g>
  );
}

// The HDG and ALT knobs, as push buttons only (the knobs are not turned here). HDG's
// PUSH SYNC sets the heading bug to the heading (`onPush`); ALT's PUSH CANCEL cancels the altitude
// alert's aural and visual warnings (NATOPS §20.5.1.1.1 item 10), and the site has no alert.
function Knob({ x, label, push, onPush }) {
  const [down, setDown] = useState(false);
  const up = () => setDown(false);
  const cy = KNOB_Y + (down ? 1 : 0);
  return (
    <g
      className="bi-fgp-press" role="button" aria-label={`${label} knob, PUSH ${push}${onPush ? '' : ' (not working yet)'}`}
      onPointerDown={() => setDown(true)} onPointerUp={up} onPointerLeave={up} onClick={onPush}
    >
      <text x={x} y={MID} className="bi-fgp-text bi-fgp-text--knob" textAnchor="middle">{label}</text>
      <circle cx={x} cy={cy} r={14} className="bi-fgp-knob" />
      <circle cx={x} cy={cy} r={10} className={`bi-fgp-knob-cap${down ? ' bi-fgp-btn--down' : ''}`} />
      <text x={x} y={cy - 1.5} className="bi-fgp-push" textAnchor="middle">PUSH</text>
      <text x={x} y={cy + 5} className="bi-fgp-push" textAnchor="middle">{push}</text>
    </g>
  );
}

// A knob as a − and a + under its name, what it has set in small figures under them. A key held
// runs on. `onPush`, where the knob has a push the site works (HDG's PUSH SYNC), is on the figures.
const FULL_KNOBS = [
  { px: 165, name: 'crs1', label: 'CRS1', deg: true },
  { px: 853, name: 'spd', label: 'SPEED' },
  { px: 1229, name: 'hdg', label: 'HDG', deg: true },
  { px: 1605, name: 'alt', label: 'ALT' },
  { px: 2301, name: 'crs2', label: 'CRS2', deg: true },
];
function Turn({ x, sign, label, onTurn }) {
  const timer = useRef(null);
  const [down, setDown] = useState(false);
  const stop = () => { clearTimeout(timer.current); clearInterval(timer.current); timer.current = null; setDown(false); };
  useEffect(() => () => { clearTimeout(timer.current); clearInterval(timer.current); }, []);
  const start = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    stop();
    setDown(true);
    onTurn();
    timer.current = setTimeout(() => { timer.current = setInterval(onTurn, 80); }, 400);
  };
  return (
    <g className="bi-fgp-press" role="button" aria-label={label} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}>
      <rect x={x - 6.5} y={LOW[0] + (down ? 1 : 0)} width={13} height={14} rx={2} className={`bi-fgp-btn${down ? ' bi-fgp-btn--down' : ''}`} />
      <text x={x} y={LOW[0] + 10.5 + (down ? 1 : 0)} className="bi-fgp-sign" textAnchor="middle">{sign}</text>
    </g>
  );
}
function TurnKnob({ k, value, onTurn, onPush }) {
  const x = X(k.px);
  const shown = k.deg ? `${String(value).padStart(3, '0')}°` : String(value);
  return (
    <g>
      <text x={x} y={MID} className="bi-fgp-text bi-fgp-text--knob" textAnchor="middle">{k.label}</text>
      <Turn x={x - 7.5} sign="−" label={`${k.label} down`} onTurn={() => onTurn(k.name, -1)} />
      <Turn x={x + 7.5} sign="+" label={`${k.label} up`} onTurn={() => onTurn(k.name, 1)} />
      <text
        x={x} y={LOW[0] + 24} textAnchor="middle"
        className={`bi-fgp-value${onPush ? ' bi-fgp-press' : ''}`}
        role={onPush ? 'button' : undefined} aria-label={onPush ? `${k.label} ${shown}, push to sync` : `${k.label} ${shown}`}
        onClick={onPush}
      >
        {shown}
      </text>
    </g>
  );
}

// `st` is the flight guidance (fgs.js), `onPress(id, by)` presses its buttons.
export default function Fgp({ st, onPress, onHdgSync, knobs = null }) {
  const { disc } = st;
  const bar = X(2055);
  const w = knobs ? W_FULL : W;
  return (
    <svg viewBox={`0 0 ${w} ${H}`} className="bi-fgp" aria-label="Flight guidance panel">
      <rect x={1} y={1} width={w - 2} height={H - 2} rx={5} className="bi-fgp-face" />
      {RULES.map((x) => <path key={x} d={`M${x} 4V${H - 4}`} className="bi-fgp-rule" />)}
      {BARS.map((x) => <path key={x} d={`M${x} 8V${H - 12}`} className="bi-fgp-bar" />)}
      {BUTTONS.map((b) => (
        <g key={b.id}>
          <text x={X(b.px)} y={TOP} className="bi-fgp-text" textAnchor="middle">{b.label}</text>
          <Button x={X(b.px)} y0={BTN[0]} y1={BTN[1]} label={b.label} onPress={() => onPress(b.id)} />
        </g>
      ))}
      {LOWER.map((b) => (
        <g key={b.px}>
          <text x={X(b.px)} y={MID} className={`bi-fgp-text${b.small ? ' bi-fgp-text--small' : ''}`} textAnchor="middle">{b.label}</text>
          <Button x={X(b.px)} y0={LOW[0]} y1={LOW[1]} label={b.label} onPress={() => onPress(b.id)} />
        </g>
      ))}
      {!knobs && <Knob x={X(1229)} label="HDG" push="SYNC" onPush={onHdgSync} />}
      {!knobs && <Knob x={X(1605)} label="ALT" push="CANCEL" />}
      {knobs && FULL_KNOBS.map((k) => (
        <TurnKnob key={k.name} k={k} value={knobs.values[k.name]} onTurn={knobs.onTurn} onPush={k.name === 'hdg' ? onHdgSync : undefined} />
      ))}
      {/* The copilot's FD, past the bar that parts it from the autopilot's section. */}
      {knobs && (
        <g>
          <path d={`M${X(2209)} 8V${H - 12}`} className="bi-fgp-bar" />
          <text x={X(2301)} y={TOP} className="bi-fgp-text" textAnchor="middle">FD</text>
          <Button x={X(2301)} y0={BTN[0]} y1={BTN[1]} label="FD, copilot" onPress={() => onPress('FD2')} />
        </g>
      )}
      {/* The pitch wheel, and DOWN / UP beside it. */}
      <Wheel x={X(490)} turn={st.wheel || 0} onRoll={(by) => onPress('WHEEL', by)} />
      <text x={X(640)} y={TOP} className="bi-fgp-text" textAnchor="middle">DOWN</text>
      <path d={`M${X(640)} 18V${H - 18}M${X(640) - 4} 24l4 -6l4 6M${X(640) - 4} ${H - 24}l4 6l4 -6`} className="bi-fgp-arrow" />
      <text x={X(640)} y={H - 7} className="bi-fgp-text" textAnchor="middle">UP</text>
      {/* The YD/AP DISC bar: a click drops it, disengaging the autopilot and yaw damper, and another
          raises it (item 8). */}
      <text x={bar} y={MID} className={`bi-fgp-text${knobs ? ' bi-fgp-text--small' : ''}`} textAnchor="middle">YD/AP DISC ▼</text>
      {/* Behind it a red and white striped flag, shown once the bar is down (as in the
          sim). */}
      <defs>
        <pattern id="bi-fgp-stripes" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={3} height={6} className="bi-fgp-stripe-red" />
          <rect x={3} width={3} height={6} className="bi-fgp-stripe-white" />
        </pattern>
      </defs>
      <rect x={bar - 24} y={LOW[0]} width={48} height={LOW[1] - LOW[0] + 4} rx={2} fill="url(#bi-fgp-stripes)" />
      <rect
        x={bar - 24} y={LOW[0] + (disc ? 8 : 0)} width={48} height={LOW[1] - LOW[0] + 4} rx={2}
        className={`bi-fgp-btn bi-fgp-press${disc ? ' bi-fgp-btn--down' : ''}`}
        role="switch" aria-checked={disc} aria-label="YD/AP DISC bar"
        onClick={() => onPress('DISC')}
      />
    </svg>
  );
}
