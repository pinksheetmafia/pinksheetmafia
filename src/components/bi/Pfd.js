import React, { useEffect, useRef, useState } from 'react';
import { CardHints, HINT_COLOR } from '../inav/Hsi';
import { fmt3, norm360 } from '../inav/inavModel';
import { VMO, issOf } from './biModel';
import { baroFeet } from './avionics';

// The T-44C PFD: the layout is NATOPS Figures 20.3-2 to 20.3-7, the colours the cockpit poster's,
// the HSI in its 360 degree format. Decluttered only as far as the aircraft's can be: no flight
// director, bearing pointers OFF, traffic, terrain and radar off, no V speeds or minimums. What
// cannot be turned off is drawn: the airspeed and altitude bugs, the heading bug, the drift angle
// pointer, the NAV source, the keys' legends and the bottom line. There is no NONE among the NAV
// sources, so no source is VOR1 with nothing received: boxed in red, without its deviation bar,
// scale or TO/FROM (NATOPS 20.3.1.1.2 f.1), and the course pointer still set by CRS. An instrument face, so it is dark in both themes. The pitch scale is drawn
// wider than the aircraft's, so that half a degree can be seen.

const SKY = '#0a5cff';
const EARTH = '#c17a41';
const NAVY = '#0b0f5c';
const CYAN = '#19a7f0';
const GREEN = '#4be04b';
const RED = '#ff2a2a';
const YELLOW = '#f3d51c';
const MAGENTA = '#ff2fa8';
const MAGENTA_DARK = '#a3166b';
const W = '#ffffff';

const RAD = Math.PI / 180;
const at = (deg, r) => [r * Math.sin(deg * RAD), -r * Math.cos(deg * RAD)];
const seg = (deg, r1, r2) => { const [a, b] = at(deg, r1); const [c, d] = at(deg, r2); return `M${a} ${b}L${c} ${d}`; };

// The ADI.
const CX = 300;
const CY = 205;
// A degree of pitch. The pattern trainers' scale is wider than the aircraft's, so that half a
// degree can be seen; with the avionics (`av`) it is the aircraft's, measured off the cockpit
// poster's PFD: the 20° lines just inside the roll scale, their figures cut by the ladder's round
// window.
const PX = 10;
const PX_TRUE = 5.9;
const ladderOf = (px) => {
  const out = [];
  for (let p = -300; p <= 300; p += 25) {
    const deg = p / 10;
    if (deg !== 0) {
      const w = p % 100 === 0 ? 30 : p % 50 === 0 ? 18 : 8;
      const y = -deg * px;
      out.push(<path key={p} d={`M${-w} ${y}H${w}`} stroke={W} strokeWidth={2} />);
      if (p % 100 === 0) out.push(<text key={`n${p}`} x={w + 8} y={y} className="bi-pfd-m" dominantBaseline="central">{Math.abs(deg)}</text>);
    }
  }
  return out;
};
const LADDER = ladderOf(PX);
const LADDER_TRUE = ladderOf(PX_TRUE);
// The roll scale's radius. With the aircraft's pitch scale it is the aircraft's too (the cockpit
// poster's PFD): its index at the top of the instrument, the slip indicator's foot about 22°
// above the horizon, and the ladder's round window ending just under that.
const ROLL_R = 135;
const ROLL_R_TRUE = 154;
const rollScaleOf = (r) => (
  <g>
    <path d={[10, 20, 30, 60].flatMap((d) => [d, -d]).map((d) => seg(d, r, r + (Math.abs(d) >= 30 ? 16 : 10))).join('')} stroke={W} strokeWidth={2.5} />
    {[45, -45].map((d) => <path key={d} d={`M0 ${-r}l-6 -11h12Z`} transform={`rotate(${d})`} fill="none" stroke={W} strokeWidth={2} />)}
    <path d={`M0 ${-r}l-7 -12h14Z`} fill="none" stroke={W} strokeWidth={2} />
  </g>
);
const ROLL_SCALE = rollScaleOf(ROLL_R);
const ROLL_SCALE_TRUE = rollScaleOf(ROLL_R_TRUE);

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// The flight director's command bars (NATOPS §20.3 item 2, the integrated V-bars; magenta as on the
// cockpit poster), drawn under the aircraft symbol and resting on it where the command is met: `fd` { bank, nose }, the bars'
// own place (they follow the command at the aircraft's pace), moved by how far the aircraft is from it.
function VBars({ fd, nose, bank, px = PX }) {
  const dy = clamp((nose - fd.nose) * px, -90, 90);
  const turn = clamp(fd.bank - bank, -35, 35);
  return (
    <g transform={`translate(0 ${dy}) rotate(${turn})`}>
      {/* As the cockpit poster draws them: a thin magenta wedge along each wing's top edge, a
          little past its tip, the end squared off with a small shaded facet. */}
      {[1, -1].map((k) => (
        <g key={k} transform={`scale(${k} 1)`}>
          <path d="M4 -1L101 20L101 29L4 1Z" fill={MAGENTA} stroke="#111" strokeWidth={1} strokeLinejoin="round" />
          <path d="M101 20L101 29L92 25Z" fill={MAGENTA_DARK} stroke="#111" strokeWidth={0.8} strokeLinejoin="round" />
        </g>
      ))}
    </g>
  );
}
function Adi({ nose, bank, fd, real = false }) {
  const px = real ? PX_TRUE : PX;
  const rr = real ? ROLL_R_TRUE : ROLL_R;
  return (
    <g>
      <clipPath id="bi-adi"><rect x={150} y={40} width={300} height={330} /></clipPath>
      <clipPath id="bi-ladder">{real ? <circle cx={CX} cy={CY} r={ROLL_R_TRUE - 27} /> : <rect x={CX - 75} y={CY - 112} width={150} height={240} />}</clipPath>
      <g clipPath="url(#bi-adi)">
        <g transform={`translate(${CX} ${CY}) rotate(${-bank}) translate(0 ${nose * px})`}>
          <rect x={-600} y={-900} width={1200} height={900} fill={SKY} />
          <rect x={-600} y={0} width={1200} height={900} fill={EARTH} />
          <path d="M-600 0H600" stroke={W} strokeWidth={2.5} />
        </g>
        <g clipPath="url(#bi-ladder)">
          <g transform={`translate(${CX} ${CY}) rotate(${-bank}) translate(0 ${nose * px})`}>{real ? LADDER_TRUE : LADDER}</g>
        </g>
        <g transform={`translate(${CX} ${CY})`}>
          {real ? ROLL_SCALE_TRUE : ROLL_SCALE}
          {/* The roll pointer, and the slip/skid trapezoid under it (always centred here). */}
          <g transform={`rotate(${-bank})`}>
            <path d={`M0 ${-rr + 1}l-9 16h18Z`} fill={W} />
            <path d={`M-9 ${-rr + 20}h18l2 5h-22Z`} fill={W} />
          </g>
          {/* The flight director under the aircraft symbol, so the symbol is always seen whole. */}
          {fd && <VBars fd={fd} nose={nose} bank={bank} px={px} />}
          <path d="M0 0L-96 27H-50ZM0 0L96 27H50Z" fill="#111" stroke={W} strokeWidth={2} strokeLinejoin="round" />
          <path d="M-128 -3h26v6h-26ZM102 -3h26v6h-26Z" fill="#111" stroke="#f3d51c" strokeWidth={1.5} />
        </g>
      </g>
    </g>
  );
}

// The flight guidance's mode band across the top of the ADI (Fig. 20.5-2, laid out as on the cockpit
// poster): lateral modes left and vertical right, active green above and armed white below; AP or
// YD between, the couple arrow under it. `fgs` is fgs.js's fgsRead.
const AP_COLOR = { green: GREEN, red: RED, yellow: YELLOW };
function ModeBand({ fgs }) {
  const { lat, vert, latArmed, armed = [], ap, arrow, half } = fgs;
  // An armed mode white; one that cannot capture (invalid data, or VNAV with no FMS) yellow and
  // lined through (§20.5.1.3.9 item 3, §20.5.1.3.20 item 4).
  const armedSpan = (m, i) => (
    <tspan key={m.text} dx={i ? 8 : 0} fill={m.bad ? YELLOW : W} className={m.bad ? 'bi-pfd-lined' : undefined}>{m.text}</tspan>
  );
  return (
    <g className="bi-pfd-s">
      {lat && <text x={238} y={25} textAnchor="middle" fill={GREEN} className={lat.flash ? 'bi-pfd-flash' : undefined}>{lat.text}</text>}
      {latArmed && <text x={238} y={40} textAnchor="middle">{armedSpan(latArmed, 0)}</text>}
      {half && <text x={238} y={latArmed ? 55 : 40} textAnchor="middle" fill={W}>1/2 BANK</text>}
      {ap && <text x={300} y={25} textAnchor="middle" fill={AP_COLOR[ap.color]} className={ap.flash ? 'bi-pfd-flash' : undefined}>{ap.text}</text>}
      {arrow && <text x={300} y={40} textAnchor="middle" fill={W}>{arrow}</text>}
      {vert && <text x={352} y={25} textAnchor="middle" fill={GREEN} className={vert.flash ? 'bi-pfd-flash' : undefined}>{vert.text}{vert.value && <tspan fill={CYAN} dx={5}>{vert.value}</tspan>}</text>}
      {armed.length > 0 && <text x={352} y={40} textAnchor="middle">{armed.map(armedSpan)}</text>}
    </g>
  );
}

// The vertical deviation display on a localizer (NATOPS §20.3, Fig. 20.3-3 item 11): a centre
// mark and two dots above and below at the ADI's right edge, the diamond where the glidepath is
// (above: fly up). `gs` is dots, or null where it is not valid: a red GS in its place.
const GS_DOT = 26;
// The FMS's deviation pointer: a hollow four-pointed star, as the map's waypoints.
const FMS_CROSS = 'M0 -11L3 -3L11 0L3 3L0 11L-3 3L-11 0L-3 -3Z';
// The FMS's lateral deviation, on a strip at the foot of the attitude indicator (the avionics
// trainer's PFD): two dots either side and the hollow green star where the leg is (right: fly right).
const LAT_DOT = 30;
function LateralDev({ dots, color = GREEN }) {
  const y = 356;
  return (
    <g>
      <rect x={CX - 78} y={y - 11} width={156} height={22} fill="#1b1d21" />
      {[-2, -1, 1, 2].map((k) => <circle key={k} cx={CX + k * LAT_DOT} cy={y} r={3.5} fill="none" stroke={W} strokeWidth={1.5} />)}
      <path d={FMS_CROSS} transform={`translate(${CX + Math.max(-2, Math.min(2, dots)) * LAT_DOT} ${y}) scale(0.9)`} fill="#000" stroke={color} strokeWidth={2} />
    </g>
  );
}
function Glideslope({ gs, fms, color = GREEN }) {
  const x = 434;
  if (gs == null) return <text x={x} y={CY} className="bi-pfd-m" textAnchor="middle" dominantBaseline="central" fill={RED}>GS</text>;
  // The FMS's vertical deviation (its path, or an approach's glidepath) is a hollow green star on the
  // same scale, as the avionics trainer draws it.
  if (fms) {
    return (
      <g>
        {[-2, -1, 1, 2].map((k) => <circle key={k} cx={x} cy={CY + k * GS_DOT} r={4} fill="none" stroke={W} strokeWidth={1.5} />)}
        <path d={`M${x - 9} ${CY}h18`} stroke={W} strokeWidth={2} />
        <path d={FMS_CROSS} transform={`translate(${x} ${CY - gs * GS_DOT})`} fill="none" stroke={color} strokeWidth={2} />
      </g>
    );
  }
  return (
    <g>
      {[-2, -1, 1, 2].map((k) => <circle key={k} cx={x} cy={CY + k * GS_DOT} r={4} fill="none" stroke={W} strokeWidth={1.5} />)}
      <path d={`M${x - 9} ${CY}h18`} stroke={W} strokeWidth={2} />
      <path d="M0 -10L8 0L0 10L-8 0Z" transform={`translate(${x} ${CY - gs * GS_DOT})`} fill="none" stroke={GREEN} strokeWidth={2.5} />
    </g>
  );
}

// The airspeed tape: 80 knots high, a line every 5, a number every 20.
// Within this much above the impending stall speed the readout is yellow; at or below it, red.
const NEAR_STALL = 5;

// `vspeeds`, those set ON in REFS: a cyan line and its letter (Fig. 20.3-4 items 12 to 15).
const VLETTER = { VT: 'T', V2: '2', VR: 'R', V1: '1' };
// White flags at the flap limits (drawn as the cockpit poster's APP: a white pointer at the scale,
// then the word): APP at the approach flap limit, DN at the full flap limit (NATOPS §4.4.1.7, as
// T44C/t44cData.js keeps them: 174 and 140 KIAS). The gear's 155 has no flag.
const SPEED_FLAGS = [{ label: 'APP', v: 174 }, { label: 'DN', v: 140 }];
// The scale begins at 40 knots, and below that the readout is dashes (the cockpit poster's PFD,
// parked).
const IAS_FLOOR = 40;
function Airspeed({ ias: real, accel, bug, iss, vspeeds }) {
  const PXK = 3.4;
  const ias = Math.max(IAS_FLOOR, real);
  const y = (k) => CY - (k - ias) * PXK;
  const ks = [];
  for (let k = Math.max(IAS_FLOOR, Math.ceil((ias - 42) / 5) * 5); k <= ias + 42; k += 5) ks.push(k);
  const trend = accel * 10;
  return (
    <g>
      <clipPath id="bi-ias"><rect x={40} y={CY - 136} width={110} height={272} /></clipPath>
      <rect x={40} y={CY - 136} width={62} height={272} fill={NAVY} />
      <g clipPath="url(#bi-ias)">
        {ks.map((k) => (
          <g key={k}>
            <path d={`M${k % 10 ? 94 : 88} ${y(k)}H102`} stroke={W} strokeWidth={2} />
            {k % 20 === 0 && <text x={84} y={y(k)} className="bi-pfd-m" textAnchor="end" dominantBaseline="central">{k}</text>}
          </g>
        ))}
        {/* With weight on wheels (`wow`) there is no low speed cue, and the readout is not red
            for it. */}
        {/* The low speed cue: a red and black checkerboard column from the foot of the tape up to
            the impending stall speed. */}
        {y(iss) < CY + 136 && (
          <g>
            <rect x={94} y={y(iss)} width={8} height={CY + 136 - y(iss)} fill="#000" />
            {Array.from({ length: Math.ceil((CY + 136 - y(iss)) / 4) }, (_, i) => (
              <rect key={i} x={i % 2 ? 98 : 94} y={y(iss) + i * 4} width={4} height={4} fill={RED} />
            ))}
          </g>
        )}
        {/* The high speed cue: the same column from the maximum operating speed up. */}
        {y(VMO) > CY - 136 && (
          <g>
            <rect x={94} y={CY - 136} width={8} height={y(VMO) - CY + 136} fill="#000" />
            {Array.from({ length: Math.ceil((y(VMO) - CY + 136) / 4) }, (_, i) => (
              <rect key={i} x={i % 2 ? 98 : 94} y={y(VMO) - (i + 1) * 4} width={4} height={4} fill={RED} />
            ))}
          </g>
        )}
        <path d={`M102 ${CY - 136}V${CY + 136}`} stroke={W} strokeWidth={2} />
        {SPEED_FLAGS.map((f) => (
          <g key={f.label}>
            <path d={`M102 ${y(f.v)}l7 -4v8Z`} fill={W} />
            <text x={111} y={y(f.v) + 1} className="bi-pfd-flag" dominantBaseline="central" fill={W}>{f.label}</text>
          </g>
        ))}
        {vspeeds && vspeeds.map((v) => (
          <g key={v.id}>
            <path d={`M102 ${y(v.v)}h12`} stroke={CYAN} strokeWidth={2.5} />
            <text x={117} y={y(v.v)} className="bi-pfd-s" dominantBaseline="central" fill={CYAN}>{VLETTER[v.id]}</text>
          </g>
        ))}
        {Math.abs(trend) >= 1 && <path d={`M108 ${CY}V${CY - trend * PXK}M102 ${CY - trend * PXK}h12`} stroke={MAGENTA} strokeWidth={3.5} fill="none" />}
      </g>
      <path d={`M104 ${Math.max(CY - 136, Math.min(CY + 136, y(bug)))}l13 -9h18v18h-18Z`} fill="none" stroke={CYAN} strokeWidth={2.5} />
      <path d={`M44 ${CY - 151}l12 -8h14v16h-14Z`} fill="none" stroke={CYAN} strokeWidth={2} />
      <text x={78} y={CY - 145} className="bi-pfd-m" fill={CYAN}>{bug}</text>
      {/* The readout's window, as the cockpit poster's: low over the tens, tall over the units'
          drum, then the pointer. */}
      <path d={`M34 ${CY - 13}H64V${CY - 21}H90V${CY - 8}L101 ${CY}L90 ${CY + 8}V${CY + 21}H64V${CY + 13}H34Z`} fill="#222" stroke={W} strokeWidth={2} />
      <text x={86} y={CY + 1} className="bi-pfd-l" textAnchor="end" dominantBaseline="central" fill={real < IAS_FLOOR ? W : ias <= iss || ias > VMO ? RED : ias <= iss + NEAR_STALL ? YELLOW : W}>{real < IAS_FLOOR ? '- - -' : Math.round(ias)}</text>
    </g>
  );
}

// An altitude as the aircraft writes it: the thousands large, the rest small.
const feet = (f) => (
  <>
    {f >= 1000 && <tspan className="bi-pfd-l">{Math.floor(f / 1000)}</tspan>}
    <tspan className="bi-pfd-m">{f >= 1000 ? String(f % 1000).padStart(3, '0') : f}</tspan>
  </>
);

// The altitude tape (NATOPS Figure 20.3-5): a mark and a number every 100 feet and nothing between,
// the readout's last two digits on a drum, the preselect bug right of the numbers. At the minimums
// (`alert`) the bug and the preselect readout over the tape turn yellow and blink.
function Altitude({ alt, bug, alert, vnavAlt, baro = 29.92 }) {
  const bugColor = alert ? YELLOW : CYAN;
  const blink = alert ? 'bi-pfd-flash' : undefined;
  const PXF = 0.58;
  const DRUM = 18 / 20; // px a foot
  const y = (f) => CY - (f - alt) * PXF;
  const fs = [];
  for (let f = Math.ceil((alt - 260) / 100) * 100; f <= alt + 260; f += 100) fs.push(f);
  const near = Math.max(0, Math.round(alt / 20) * 20);
  const by = Math.max(CY - 136, Math.min(CY + 136, y(bug)));
  return (
    <g>
      <clipPath id="bi-alt"><rect x={452} y={CY - 136} width={84} height={272} /></clipPath>
      <clipPath id="bi-drum"><rect x={453} y={CY - 25} width={64} height={50} /></clipPath>
      <rect x={452} y={CY - 136} width={84} height={272} fill={NAVY} />
      <g clipPath="url(#bi-alt)">
        {/* At zero and below the tape is the ground's colour (the cockpit poster's PFD). */}
        {y(0) < CY + 136 && <rect x={452} y={y(0)} width={84} height={CY + 136 - y(0)} fill={EARTH} />}
        {fs.map((f) => (
          <g key={f}>
            <path d={`M515 ${y(f)}H530`} stroke={W} strokeWidth={2} />
            <text x={512} y={y(f) + 6} textAnchor="end">{feet(Math.abs(f) % 1000 || Math.abs(f))}</text>
          </g>
        ))}
      </g>
      <path d={`M452 ${CY - 26}H517V${CY - 8}L527 ${CY}L517 ${CY + 8}V${CY + 26}H452Z`} fill="#222" stroke={W} strokeWidth={2} />
      <g clipPath="url(#bi-drum)">
        {[-40, -20, 0, 20, 40].filter((d) => near + d >= 0).map((d) => (
          <text key={near + d} x={513} y={CY - (near + d - alt) * DRUM + 6} className="bi-pfd-m" textAnchor="end">{String((near + d) % 100).padStart(2, '0')}</text>
        ))}
      </g>
      <text x={493} y={CY + 6} textAnchor="end">
        {near >= 1000 && <tspan className="bi-pfd-l">{Math.floor(near / 1000)}</tspan>}
        <tspan className="bi-pfd-m">{Math.floor((near % 1000) / 100)}</tspan>
      </text>
      {/* Green hatching where a leading figure is not shown: the ten thousands, and under 1,000
          feet the thousands too (the cockpit poster's PFD). */}
      {near < 10000 && <path d={`M455 ${CY + 7}l5 -14M459 ${CY + 7}l5 -14M463 ${CY + 7}l5 -14`} stroke={GREEN} strokeWidth={2} />}
      {near < 1000 && <path d={`M469 ${CY + 7}l5 -14M473 ${CY + 7}l5 -14M477 ${CY + 7}l5 -14`} stroke={GREEN} strokeWidth={2} />}
      <g clipPath="url(#bi-alt)">
        <path d={`M516 ${by - 24}H533V${by - 13}L524 ${by}L533 ${by + 13}V${by + 24}H516`} fill="none" stroke={bugColor} strokeWidth={2.5} className={blink} />
      </g>
      <text x={522} y={CY - 145} textAnchor="end" fill={bugColor} className={blink}>{feet(bug)}</text>
      {/* The FMS's next altitude, magenta, over the preselect (the avionics trainer's PFD). */}
      {vnavAlt != null && <text x={590} y={CY - 168} className="bi-pfd-m" textAnchor="end" fill={MAGENTA}>{vnavAlt}</text>}
      <text x={533} y={366} className="bi-pfd-m" textAnchor="end" fill={CYAN}>{`${baro.toFixed(2)}IN`}</text>
    </g>
  );
}

// The VSI: its needle turns about a point off the screen to the right, and every mark is drawn
// toward that point, so the needle lies along them. Angles measured off the poster's.
const VS_PIVOT = 680;
const VS_AT = [[0, 0], [500, 13.2], [1000, 26.8], [2000, 38.4], [4000, 46.3]];
const vsAngle = (v) => {
  const a = Math.min(4000, Math.abs(v));
  const i = Math.max(1, VS_AT.findIndex(([f]) => a <= f));
  const [f0, d0] = VS_AT[i - 1];
  const [f1, d1] = VS_AT[i];
  return Math.sign(v) * (d0 + ((a - f0) / (f1 - f0)) * (d1 - d0));
};
// The stretch of the line through the pivot between two x's.
const vsLine = (v, x0, x1) => {
  const m = Math.tan(vsAngle(v) * RAD);
  return `M${x0} ${CY - (VS_PIVOT - x0) * m}L${x1} ${CY - (VS_PIVOT - x1) * m}`;
};
const vsY = (v, x) => CY - (VS_PIVOT - x) * Math.tan(vsAngle(v) * RAD);
const VS_SCALE = [1, -1].flatMap((k) => [[500, 556, 568], [1000, 558, 576], [2000, 560, 577], [4000, 561, 578]].map(([f, x0, x1]) => (
  <g key={f * k}>
    <path d={vsLine(f * k, x0, x1)} stroke={W} strokeWidth={2} />
    {f !== 500 && <text x={546} y={vsY(f * k, x0)} className="bi-pfd-s" dominantBaseline="central">{f / 1000}</text>}
  </g>
)));
// `path`: the VNAV path's rate, a magenta circle on the scale (the avionics trainer).
function Vsi({ vs, path = null }) {
  const shown = Math.round(Math.abs(vs) / 100) * 100;
  return (
    <g>
      <clipPath id="bi-vsi"><rect x={543} y={CY - 150} width={46} height={300} /></clipPath>
      <rect x={543} y={CY - 150} width={46} height={300} fill={NAVY} />
      {VS_SCALE}
      <path d={`M545 ${CY}H576`} stroke={W} strokeWidth={4} />
      <path d={vsLine(vs, 556, 600)} clipPath="url(#bi-vsi)" stroke={GREEN} strokeWidth={4} />
      {path != null && <circle cx={566} cy={vsY(path, 566)} r={5} fill="none" stroke={MAGENTA} strokeWidth={2} clipPath="url(#bi-vsi)" />}
      {shown > 0 && <text x={589} y={372} className="bi-pfd-m" textAnchor="end" fill={GREEN}>{shown}</text>}
    </g>
  );
}

// The HSI, in either FORMAT (NATOPS §20.3.1.3.1: the 360° compass rose, or the 120° arc). The
// rose turns about the aircraft at HY. The arc (Fig. 20.3-12, upper) is a larger card about the
// aircraft low on the screen: its line and marks across what fits between the side legends (the
// figure's own shows about 100° of its 120°), numbered every 30°,
// and the pointers cut off at its radius and the bottom line.
const HDG_SHOWN = 5000; // ESTIMATE
const ADI_FOOT = 370; // the foot of the attitude indicator (its clip, y 40 to 370)
const HY = 552;
const R = 148;
// The arc, as the cockpit poster's right PFD draws it: 120 degrees across, its marks and
// numbers outside the line, the range ring whole above the bottom line.
const AY = 622;
const RA = 200;
const ARC_HALF = 60;
const ARC_FOOT = 724;
const NAMES = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
const ROSE = (() => {
  const out = [];
  for (let d = 0; d < 360; d += 5) out.push(<path key={d} d={seg(d, R, R - (d % 10 ? 9 : 16))} stroke={W} strokeWidth={2} />);
  for (let d = 0; d < 360; d += 30) {
    out.push(<text key={`n${d}`} y={-R + 30} transform={`rotate(${d})`} className="bi-pfd-l" textAnchor="middle" dominantBaseline="central">{NAMES[d] || d / 10}</text>);
  }
  return out;
})();
// The arc's marks for a heading: drawn in the card's own turn, so only those in view.
function ArcCard({ hdg }) {
  const out = [];
  const lo = Math.ceil((hdg - ARC_HALF) / 5) * 5;
  for (let d = lo; d <= hdg + ARC_HALF; d += 5) {
    const n = norm360(d);
    out.push(<path key={n} d={seg(n, RA, RA + (n % 10 ? 6 : 10))} stroke={W} strokeWidth={2} />);
    if (n % 30 === 0 && Math.abs(d - hdg) <= ARC_HALF - 3) {
      out.push(<text key={`n${n}`} y={-RA - 21} transform={`rotate(${n})`} className="bi-pfd-l" textAnchor="middle" dominantBaseline="central">{NAMES[n] || n / 10}</text>);
    }
  }
  return out;
}
const FIXED = (
  <g fill="none" stroke={W} strokeWidth={2}>
    {[45, 135, 225, 315].map((d) => <path key={d} d={`M0 ${-R - 4}l-7 -12h14Z`} transform={`rotate(${d})`} />)}
    <path d={[90, 180, 270].map((d) => seg(d, R + 3, R + 16)).join('')} />
  </g>
);
const TFC_R = R * 0.5;
// As the cockpit poster's PFD draws it: a mark through the ring every 30°, longer at the four
// quarters, a second set of short marks inside at six tenths of it, and beside the ring the
// distance it stands for. ESTIMATE: that the figure is half the selected range (the poster's 5
// with nothing to say which range it had).
const TWELVE = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
const TFC_MARKS = (
  <g fill="none" stroke="#a9cfe8" strokeWidth={1.5}>
    <circle r={TFC_R} />
    <path d={TWELVE.map((d) => seg(d, TFC_R - (d % 90 ? 5 : 8), TFC_R + (d % 90 ? 5 : 8))).join('')} />
    <path d={TWELVE.map((d) => seg(d, TFC_R * 0.56, TFC_R * 0.64)).join('')} />
  </g>
);
function TfcRing({ range }) {
  const [x, y] = at(-68, TFC_R + 13);
  return (
    <g>
      {TFC_MARKS}
      <text x={x} y={y} className="bi-pfd-m" textAnchor="middle" dominantBaseline="central" fill={W}>{range / 2}</text>
    </g>
  );
}
const ARC_FIXED = (() => {
  const [x1, y1] = at(-ARC_HALF, RA);
  const [x2, y2] = at(ARC_HALF, RA);
  return (
    <g fill="none" stroke={W} strokeWidth={2}>
      <path d={`M${x1} ${y1}A${RA} ${RA} 0 0 1 ${x2} ${y2}`} strokeWidth={3} />
    </g>
  );
})();
// What the arc's pointers and map are drawn within: its circle, cut off above the bottom line.
const ARC_CLIP = (() => {
  const dy = ARC_FOOT - AY;
  const dx = Math.sqrt(RA * RA - dy * dy);
  return `M${300 - dx} ${ARC_FOOT}A${RA} ${RA} 0 1 1 ${300 + dx} ${ARC_FOOT}Z`;
})();

const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// The map format with the FMS (the avionics trainer's PFD): the flight plan drawn to scale about
// the aircraft, heading up, inside the arc; `range` NM at the arc and a ring at half of it. The
// active leg, the TO waypoint and its name are green; the other legs and waypoints white; the
// missed approach (its hold too) cyan until it is flown; a hold white, green once it is the
// active leg; a modification not yet executed dashed white (the avionics trainer). Under the plan, every
// airport of the data base is a magenta circle and every navaid a cyan one, each with its ident
// (`places`, fmsDb's mapPlaces), but one that is a waypoint of the plan. The second flight plan
// is dashed cyan under the active one (ESTIMATE: from memory of the aircraft, no recording). `route` is fms.js
// fmsRoute's, in the frame the aircraft `s` is flown in.
const STAR = 'M0 -9L2.5 -2.5L9 0L2.5 2.5L0 9L-2.5 2.5L-9 0L-2.5 -2.5Z';
const NAVAID = 'M-7 0L-3.5 -6H3.5L7 0L3.5 6H-3.5Z';
// The aircraft on the map: a plan view in outline, broader than the compass formats' line symbol.
const MAP_AIRCRAFT = 'M0 -24C3 -24 4.5 -18 4.5 -12V-5L24 6V11L4.5 6V15L11 20V24L0 21L-11 24V20L-4.5 15V6L-24 11V6L-4.5 -5V-12C-4.5 -18 -3 -24 0 -24Z';
function RouteMap({ route, places, s, range, plain = false, color = GREEN }) {
  const k = RA / range;
  const xy = (p) => [(p.x - s.x) * k, -(p.y - s.y) * k];
  const near = (p) => Math.hypot(p.x - s.x, p.y - s.y) < range * 1.6;
  const onPlan = new Set(route ? route.points.map((p) => p.id) : []);
  // The display menu's airports and navaids (fms.js fmsRoute's `apts`, `navs`).
  const shows = (p) => !route || (p.kind === 'apt' ? route.apts : route.navs);
  // Off the FMS the arc shows the airports about it as small white circles, and no plan.
  if (plain) {
    return (
      <g fill="none" stroke={W} strokeWidth={2}>
        {(places || []).filter((p) => shows(p) && p.kind === 'apt' && near(p.at)).map((p) => {
          const [x, y] = xy(p.at);
          return <circle key={p.id} cx={x.toFixed(1)} cy={y.toFixed(1)} r={4} />;
        })}
      </g>
    );
  }
  return (
    <g>
      {(places || []).filter((p) => shows(p) && near(p.at) && !onPlan.has(p.id)).map((p) => {
        const [x, y] = xy(p.at);
        const color = p.kind === 'apt' ? MAGENTA : CYAN;
        return (
          <g key={`${p.kind}${p.id}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${s.hdg})`}>
            {p.kind === 'apt' ? <circle r={6} fill="none" stroke={color} strokeWidth={2} /> : <path d={NAVAID} fill="none" stroke={color} strokeWidth={2} />}
            <text x={11} y={5} className="bi-pfd-s" fill={color}>{p.id}</text>
          </g>
        );
      })}
      {route && route.sec && route.sec.lines.map((l, n) => (
        <polyline key={`s${n}`} points={l.pts.map((p) => xy(p).map((v) => v.toFixed(1)).join(',')).join(' ')} fill="none" stroke={CYAN} strokeWidth={2} />
      ))}
      {route && route.sec && route.sec.points.filter((p) => near(p.at) && !onPlan.has(p.id)).map((p, n) => {
        const [x, y] = xy(p.at);
        return (
          <g key={`s${p.id}${n}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${s.hdg})`}>
            <path d={STAR} fill="none" stroke={CYAN} strokeWidth={2} />
            <text x={12} y={5} className="bi-pfd-s" fill={CYAN}>{p.id}</text>
          </g>
        );
      })}
      {route && route.lines.map((l, n) => (
        <polyline
          key={n}
          points={l.pts.map((p) => xy(p).map((v) => v.toFixed(1)).join(',')).join(' ')}
          fill="none"
          stroke={l.mod ? W : l.kind === 'active' ? color : l.kind === 'missed' ? CYAN : W}
          strokeWidth={2}
          strokeDasharray={l.mod ? '7 5' : undefined}
        />
      ))}
      {/* A FIX INFO fix, cyan: a small circle round the reference, a dashed line to a small
          white circle on the plan; a distance fix is a dashed circle of that radius. */}
      {route && (route.fixes || []).map((x, n) => {
        const [rx, ry] = xy(x.ref);
        const [fx, fy] = x.at ? xy(x.at) : [0, 0];
        return (
          <g key={`fix${n}`} fill="none" strokeWidth={2}>
            {x.radius
              ? <circle cx={rx} cy={ry} r={x.radius * k} stroke={CYAN} strokeDasharray="5 4" />
              : <path d={`M${rx.toFixed(1)} ${ry.toFixed(1)}L${fx.toFixed(1)} ${fy.toFixed(1)}`} stroke={CYAN} strokeDasharray="5 4" />}
            {!x.radius && <circle cx={rx} cy={ry} r={7} stroke={CYAN} />}
            {x.at && <circle cx={fx} cy={fy} r={5} stroke={W} />}
          </g>
        );
      })}
      {route && route.points.filter((p) => near(p.at)).map((p, n) => {
        const [x, y] = xy(p.at);
        const ink = p.to ? color : W;
        return (
          <g key={`${p.id}${n}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${s.hdg})`}>
            <path d={STAR} fill="none" stroke={ink} strokeWidth={2} />
            <text x={12} y={5} className="bi-pfd-s" fill={ink}>{p.id}</text>
            {route.alts && p.alt && <text x={12} y={21} className="bi-pfd-s" fill={MAGENTA}>{`/${p.alt.a}${p.alt.d}`}</text>}
          </g>
        );
      })}
      {route && route.tod && near(route.tod) && (
        <g transform={`translate(${xy(route.tod).map((v) => v.toFixed(1)).join(' ')}) rotate(${s.hdg})`}>
          <circle r={5} fill="none" stroke={MAGENTA} strokeWidth={2} />
          <text x={12} y={5} className="bi-pfd-s" fill={MAGENTA}>TOD</text>
        </g>
      )}
    </g>
  );
}

// The course pointer with no valid source: its head and its tail.
const courseOf = (r) => `M0 ${-r + 4}l10 26h-20ZM0 ${-r + 30}V-76M0 76V${r - 4}`;

// With a valid source (NATOPS Fig. 20.3-7 items 3, 9, 10 and 14; the poster's spacing): two white
// dots either side of the aircraft, the lateral deviation bar the pointer's centre part, slid across
// them, and the TO/FROM triangle pointing along the course toward the station.
const DOT = 32; // px a dot
const DEV_DOTS = [-2, -1, 1, 2].map((d) => <circle key={d} cx={d * DOT} r={4} fill="none" stroke={W} strokeWidth={2} />);
function CoursePointer({ nav, r = R, color = GREEN }) {
  const dots = Math.max(-2, Math.min(2, nav.dots));
  return (
    <g transform={`rotate(${nav.crs})`}>
      <path d={courseOf(r)} fill="none" stroke={color} strokeWidth={3} />
      {nav.dots != null && (
        <g>
          {DEV_DOTS}
          <path d={`M${dots * DOT} -72V72`} stroke={color} strokeWidth={4} />
          <path d={nav.to ? 'M0 -60l10 18h-20Z' : 'M0 60l10 -18h-20Z'} fill="none" stroke={color} strokeWidth={2.5} />
        </g>
      )}
    </g>
  );
}

// A bearing pointer (item 12): head toward the station, tail opposite, each a chevron on the
// rose's outer half; the #1 a single bar, the #2 a double, coloured as the poster's (magenta, cyan).
const BRG_COLOR = [MAGENTA, CYAN];
function BearingPointer({ n, bearing, r = R }) {
  const bars = n === 0 ? [0] : [-4, 4];
  const head = bars.map((x) => `M${x} ${-r + 6}V${-r * 0.5}M${x} ${r * 0.5}V${r - 6}`).join('');
  return (
    <g transform={`rotate(${bearing})`} stroke={BRG_COLOR[n]} strokeWidth={2.5} fill="none">
      <path d={head} />
      <path d={`M-11 ${-r * 0.7}L0 ${-r * 0.82}L11 ${-r * 0.7}M-11 ${r * 0.88}L0 ${r * 0.76}L11 ${r * 0.88}`} />
    </g>
  );
}
// Its legend at the lower left (Fig. 20.3-12 items 3 and 4): the source icon and letter, the distance,
// and the station; no distance or station when it is the active NAV source's own.
function BearingLegend({ n, brg, y }) {
  const icon = n === 0 ? 'M8 0V-14M2 -9L8 -15L14 -9' : 'M5 0V-14M11 0V-14M1 -9L8 -16L15 -9';
  return (
    <g>
      <text x={14} y={y} className="bi-pfd-m" fill={BRG_COLOR[n]}>{brg.letter}</text>
      <path d={icon} transform={`translate(28 ${y})`} stroke={BRG_COLOR[n]} strokeWidth={2} fill="none" />
      {brg.dist != null && <text x={48} y={y} className="bi-pfd-m" fill={BRG_COLOR[n]}>{brg.dist.toFixed(1)}</text>}
      {brg.ident && <text x={14} y={y + 18} className="bi-pfd-m" fill={BRG_COLOR[n]}>{brg.ident}</text>}
    </g>
  );
}

// `nav`, when a source is received: { source, freq, crs, ident, dist, dots, to }. `brgs`: the two
// bearing pointers, each null (OFF) or { letter, bearing, dist, ident }. `track`, the ground track,
// sets the drift angle pointer; `wind` ({ from, kt }) is shown from 7 knots (item 5).
// `hints` and the rest are the navigation trainer's hints, drawn as on the Primary HSI
// (inav/Hsi.js CardHints): `radial` the aircraft's radial, `arcLo` the 20° arc's low edge, and
// the leads' figures under the distance. `min` lights the boxed MIN (NATOPS §20.3, Fig. 20.3-4
// item 3).
// `av`, on the navigation pages, is the avionics (avionics.js): the line select keys drawn on a
// bezel and pressed through `av.key`, the NAV/BRG and REFS menus (§20.3.1.1.1 items 5 and 6,
// Fig. 20.3-12), FORMAT, ET (Fig. 20.3-7 item 1) and the BARO MIN under the altimeter setting.
const NO_HINTS = {};
// The keys as the figure spaces them (Fig. 20.3-7): L4 by ET, just over the bottom line.
const KEY_ROWS = [512, 581, 650, 719];
const DIM = '#8a8f96';
const textW = (s) => s.length * 10 + 10;

// A menu annunciator: its name boxed (Fig. 20.3-12 items 2 and 8; the REFS boxes of Fig. 20.3-4).
function Annunciator({ x, y, text, end }) {
  const w = textW(text);
  const bx = end ? x - w : x;
  return (
    <g>
      <rect x={bx} y={y - 14} width={w} height={19} fill="none" stroke={W} strokeWidth={1.5} />
      <text x={bx + 4} y={y} className="bi-pfd-s" fill={W}>{text}</text>
    </g>
  );
}

// A NAV/BRG list, its first line by its key: white, the selection in the colour of what it sets
// (a pointer's own colour; the NAV source cyan, ON), what the site does not have (FMS, ADF)
// greyed, and the one white box where MENU ADV is (§20.3.1.3.1).
function NavList({ items, x, y, side, icon, color = CYAN }) {
  const left = side === 'L';
  return (
    <g>
      {icon}
      {left && <text x={6} y={y} className="bi-pfd-s" fill={W}>&lt;</text>}
      {items.map((it, n) => {
        const yy = y + n * 18;
        const w = textW(it.label);
        return (
          <g key={it.id}>
            {it.cursor && <rect x={x - 5} y={yy - 15} width={w - 2} height={19} fill="none" stroke={W} strokeWidth={1.5} />}
            <text x={x} y={yy} className="bi-pfd-s" fill={it.off ? DIM : it.on ? color : W}>{it.label}</text>
            {n === 0 && !left && <text x={x + w} y={yy} className="bi-pfd-s" fill={W}>&gt;</text>}
          </g>
        );
      })}
    </g>
  );
}
const ICON_1 = 'M8 0V-14M2 -9L8 -15L14 -9';
const ICON_2 = 'M5 0V-14M11 0V-14M1 -9L8 -16L15 -9';

// A REFS value (Figs. 20.3-4 and 20.3-5): its name by its key, the value under it, white OFF and
// cyan ON, boxed where MENU ADV is or while it is being set. While MENU ADV sets it the value
// flashes cyan, the box steady.
function RefLine({ r }) {
  const left = r.key[0] === 'L';
  const y = KEY_ROWS[Number(r.key[1]) - 1];
  const value = r.v == null ? '---' : String(r.v);
  const vx = left ? 22 : 586;
  const w = textW(value);
  const bx = left ? vx - 4 : vx - w + 4;
  return (
    <g>
      <text x={left ? 6 : 586} y={y - 2} className="bi-pfd-s" textAnchor={left ? 'start' : 'end'} fill={W}>{left ? `< ${r.label}` : `${r.label} >`}</text>
      {(r.cursor || r.edit) && <rect x={bx} y={y + 3} width={w} height={19} fill="none" stroke={W} strokeWidth={1.5} />}
      <text x={vx} y={Math.min(y + 18, 740)} className={`bi-pfd-s${r.edit ? ' bi-pfd-flash' : ''}`} textAnchor={left ? 'start' : 'end'} fill={r.on || r.edit ? CYAN : W}>{value}</text>
    </g>
  );
}
// The weather radar's self-test (NATOPS §20.6.2.2.2): six arcs in green, yellow, red and
// magenta across the scan, 62° either side (§20.6.2.11.1), the fifth red and magenta on alternate
// scans. Each scan begins with the arcs gone and paints them together from right to left (the
// avionics trainer). On the scan whose fifth
// arc takes the outermost's colour the two read as one, so the pattern shows six lines, then five,
// at the same size (the FTI's Before Takeoff radar test: both are verified on each PFD). The arcs
// touch. ESTIMATE: the order of the colours (the fourth must differ from the fifth on both scans,
// the sixth is the magenta the fifth joins), the radii, and the times (two seconds blank, three
// to paint, one shown); no figure on
// hand shows the pattern.
const TEST_SCAN = 62;
const GRN = '#2fc34a';
const YEL = '#f1d53a';
const MAG = '#e64fd6';
const TEST_SIX = [GRN, YEL, RED, YEL, RED, MAG];
const TEST_FIVE = [GRN, YEL, RED, YEL, MAG, MAG];
function RadarTest({ r }) {
  const band = r / 9.5;
  const arcAt = (k) => {
    const rr = band * (k + 2.9);
    const dx = rr * Math.sin(TEST_SCAN * RAD);
    const dy = rr * Math.cos(TEST_SCAN * RAD);
    return `M${-dx} ${-dy}A${rr} ${rr} 0 0 1 ${dx} ${-dy}`;
  };
  const arcs = (colours, cls) => (
    <g className={cls}>
      {colours.map((c, k) => <path key={k} d={arcAt(k)} stroke={c} pathLength={1} />)}
    </g>
  );
  return (
    <g fill="none" strokeWidth={band + 0.5}>
      {arcs(TEST_SIX, 'bi-rdr-sweep')}
      {arcs(TEST_FIVE, 'bi-rdr-sweep bi-rdr-sweep--alt')}
    </g>
  );
}

// A line of the RADAR menu that is toggled (NATOPS §20.3.1.1.1 items 7g, 7j and 7k): its name by
// its key and both its settings under it, the one it is at cyan, the other white; the white box
// round the pair where MENU ADV is.
function RadarLine({ r }) {
  if (!r.opts) return <RefLine r={r} />;
  const left = r.key[0] === 'L';
  const y = KEY_ROWS[Number(r.key[1]) - 1];
  const [a, b] = r.opts;
  const wa = a.length * 10 + 8;
  const w = wa + b.length * 10 + 8;
  const x0 = left ? 22 : 586 - w + 8;
  return (
    <g>
      <text x={left ? 6 : 586} y={y - 2} className="bi-pfd-s" textAnchor={left ? 'start' : 'end'} fill={W}>{left ? `< ${r.label}` : `${r.label} >`}</text>
      {r.cursor && <rect x={x0 - 4} y={y + 3} width={w} height={19} fill="none" stroke={W} strokeWidth={1.5} />}
      <text x={x0} y={y + 18} className="bi-pfd-s" fill={r.v === a ? CYAN : W}>{a}</text>
      <text x={x0 + wa} y={y + 18} className="bi-pfd-s" fill={r.v === b ? CYAN : W}>{b}</text>
    </g>
  );
}

function Key({ side, row, onKey }) {
  const id = `${side}${row + 1}`;
  const press = () => onKey(id);
  const kd = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(); } };
  return (
    <rect
      x={side === 'L' ? -42 : 612}
      y={KEY_ROWS[row] - 15}
      width={30}
      height={22}
      rx={3}
      className="bi-pfd-key"
      role="button"
      tabIndex={0}
      aria-label={`Line select key ${id}`}
      onClick={press}
      onKeyDown={kd}
    />
  );
}
export default function Pfd({ s, fgs, et, hdgBug, course, iasBug, altBug, nav, brgs = [], track, wind, hints = NO_HINTS, task, radial, arcLo, min, onSlew, av, route = null, places = null, vnavAlt = null, wow = false, cross = false, altQuiet = false }) {
  // The map is the arc with the flight plan in it, where the page has the FMS.
  const map = !!av && av.format === 'map';
  const arc = map || (!!av && av.format === 'arc');
  // The arc has a range, a ring at half of it and the airports about it, FMS or not (the
  // avionics trainer), on a page with the RANGE knob.
  const ranged = arc && !!av.fms;
  const fmsNav = !!nav && !!nav.fms;
  // The FMS's data is green on the pilot's PFD and yellow on the copilot's (`cross`), whose
  // side it is not.
  const navInk = cross && fmsNav ? YELLOW : GREEN;
  const vdev = nav && (nav.gs !== undefined ? nav.gs : nav.vdev);
  const cr = arc ? RA : R;
  const cy = arc ? AY : HY;
  const menu = av ? av.menu : null;
  // With `onSlew` (paused, on the navigation page) the compass card is grabbed and turned as a
  // knob, as on the Primary trainer's HSI; a finger elsewhere on the PFD scrolls the page.
  const svg = useRef(null);
  const drag = useRef(null);
  const card = useRef(null);
  const angleAt = (e) => {
    const pt = svg.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.current.getScreenCTM().inverse());
    return Math.atan2(p.x - 300, cy - p.y) / RAD;
  };
  const down = (e) => {
    if (!onSlew || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { a0: angleAt(e), h0: s.hdg };
  };
  const move = (e) => {
    if (!drag.current || !onSlew || !e.isPrimary) return;
    onSlew(norm360(drag.current.h0 - (angleAt(e) - drag.current.a0)));
  };
  const up = (e) => { if (e.isPrimary) drag.current = null; };
  const canSlew = !!onSlew;
  useEffect(() => {
    const el = card.current;
    if (!el || !canSlew) return undefined;
    const hold = (e) => e.preventDefault();
    el.addEventListener('touchstart', hold, { passive: false });
    return () => el.removeEventListener('touchstart', hold);
  }, [canSlew]);
  // A heading bug just set reads HDG and the figure in cyan at the top of the HSI's black, centred
  // over the card's 10:30 mark, for
  // HDG_SHOWN ms after it last moved. Not when the PFD first draws it.
  const [hdgShown, setHdgShown] = useState(false);
  const lastBug = useRef(hdgBug);
  useEffect(() => {
    if (lastBug.current === hdgBug) return undefined;
    lastBug.current = hdgBug;
    setHdgShown(true);
    const t = setTimeout(() => setHdgShown(false), HDG_SHOWN);
    return () => clearTimeout(t);
  }, [hdgBug]);
  const hdg = fmt3(s.hdg);
  const drift = track == null ? 0 : ((track - s.hdg + 540) % 360) - 180;
  return (
    <svg ref={svg} viewBox={av ? '-52 0 704 750' : '0 0 600 750'} className={av ? 'bi-pfd bi-pfd--keys' : 'bi-pfd'} role="img" aria-label={`PFD: ${Math.round(s.ias)} knots, ${Math.round(s.alt / 10) * 10} feet, heading ${hdg}`}>
      {av && <rect x={-52} width={704} height={750} rx={18} className="bi-pfd-bezel" />}
      {av && [0, 1, 2, 3].map((r) => <Key key={`L${r}`} side="L" row={r} onKey={av.key} />)}
      {av && [0, 1, 2, 3].map((r) => <Key key={`R${r}`} side="R" row={r} onKey={av.key} />)}
      <rect width={600} height={750} rx={14} fill="#000" />
      <rect x={150} y={12} width={300} height={30} fill={NAVY} />
      {fgs && <ModeBand fgs={fgs} />}
      <Adi nose={s.nose} bank={s.bank} fd={fgs && fgs.bars} real={!!av} />
      <Airspeed ias={s.ias} accel={s.accel} bug={iasBug} iss={wow ? -1000 : issOf(s)} vspeeds={av ? av.vspeeds : null} />
      <Altitude alt={s.alt + (av && av.baro ? baroFeet(av.baro) : 0)} bug={altBug} alert={!!min && !altQuiet && !wow} vnavAlt={vnavAlt} baro={av && av.baro ? av.baro : undefined} />
      <Vsi vs={s.vsi} path={nav && nav.vfpm != null ? nav.vfpm : null} />
      {nav && vdev !== undefined && <Glideslope gs={vdev} fms={fmsNav} color={navInk} />}
      {fmsNav && !nav.invalid && nav.dots != null && <LateralDev dots={nav.dots} color={navInk} />}
      {/* Not with weight on wheels: the cockpit poster's PFD, parked below its minimum, has no
          MIN. */}
      {min && !wow && (
        <g>
          <rect x={398} y={CY + 96} width={44} height={22} fill="#000" stroke={YELLOW} strokeWidth={1.5} />
          <text x={420} y={CY + 108} className="bi-pfd-m" textAnchor="middle" dominantBaseline="central" fill={YELLOW}>MIN</text>
        </g>
      )}
      {arc && <clipPath id="bi-arc-clip"><path d={ARC_CLIP} /></clipPath>}
      <g clipPath={arc ? 'url(#bi-arc-clip)' : undefined}>
      <g transform={`translate(300 ${cy})`}>
        {!arc && FIXED}
        {/* The traffic ring inside the rose, with its range (the cockpit poster's PFD), while TFC
            is on. */}
        {!arc && av && av.tfc && <TfcRing range={av.range} />}
        <g
          ref={card}
          transform={`rotate(${-s.hdg})`}
          className={onSlew ? 'inav-hsi-card--slew' : undefined}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          {onSlew && <circle r={cr} fill="transparent" />}
          {!arc && ROSE}
          {map && <RouteMap route={route} places={places} s={s} range={av.range} color={cross ? YELLOW : GREEN} />}
          {ranged && !map && <RouteMap plain route={route} places={places} s={s} range={av.range} color={cross ? YELLOW : GREEN} />}
          <CardHints under hints={hints} arcLo={arcLo} r={cr} arcInside />
          {brgs.map((b, n) => b && <BearingPointer key={n} n={n} bearing={b.bearing} r={cr} />)}
          {map ? null : nav && !nav.invalid ? <CoursePointer nav={nav} r={cr} color={navInk} /> : <path d={courseOf(cr)} transform={`rotate(${nav ? nav.crs : course})`} fill="none" stroke={navInk} strokeWidth={3} />}
          {task && <CardHints hints={hints} s={s} task={task} course={nav ? nav.crs : course} radial={radial} hdg={s.hdg} r={cr} />}
          {!arc && <path d={`M-12 ${-cr - 1}v-11h6l6 7l6 -7h6v11Z`} transform={`rotate(${hdgBug})`} fill={CYAN} />}
        </g>
        {/* The drift angle pointer: under the lubber line with no drift. */}
        {!arc && <circle cy={-cr + 8} r={6} transform={`rotate(${drift})`} fill="none" stroke={GREEN} strokeWidth={2} />}
        {arc && av.radar && av.radar.test && <RadarTest r={RA} />}
        {map ? <path d={MAP_AIRCRAFT} transform="scale(0.85)" fill="#000" stroke={W} strokeWidth={2.5} strokeLinejoin="round" /> : <path d="M0 -22V20M-22 4L0 -6L22 4M-9 18L0 13L9 18" stroke={W} strokeWidth={3} fill="none" />}
        {ranged && (
          <g>
            <circle r={RA / 2} fill="none" stroke={W} strokeWidth={1.5} />
            <text x={-RA / 2 - 6} y={-4} className="bi-pfd-s" textAnchor="end">{av.range / 2}</text>
          </g>
        )}
      </g>
      </g>
      {/* The arc itself, its marks, the heading bug and the drift pointer: outside the line, so
          never cut off with what is inside it. */}
      {arc && (
        <g transform={`translate(300 ${AY})`}>
          {ARC_FIXED}
          <g transform={`rotate(${-s.hdg})`}>
            <ArcCard hdg={s.hdg} />
            {hdgBug != null && Math.abs(((hdgBug - s.hdg + 540) % 360) - 180) <= ARC_HALF - 2 && <path d={`M-12 ${-RA - 1}v-11h6l6 7l6 -7h6v11Z`} transform={`rotate(${hdgBug})`} fill={CYAN} />}
          </g>
          <g transform={`rotate(${drift})`} fill="none" stroke={GREEN} strokeWidth={2}>
            <path d={`M0 ${-RA}v-5`} />
            <circle cy={-RA - 10} r={5} />
          </g>
        </g>
      )}
      {ranged && <text x={300 - RA * Math.sin(ARC_HALF * RAD) - 18} y={AY - RA * Math.cos(ARC_HALF * RAD) + 22} className="bi-pfd-s" textAnchor="end">{av.range}</text>}
      {hdgShown && hdgBug != null && (
        <text x={300 - (cr + 16) * Math.SQRT1_2} y={ADI_FOOT + 18} className="bi-pfd-m" textAnchor="middle" fill={CYAN}>{`HDG ${fmt3(hdgBug)}`}</text>
      )}
      <path d={`M268 371H332V396H310L300 ${cy - cr - 1}L290 396H268Z`} fill="#000" stroke={W} strokeWidth={2} />
      <text x={300} y={384} className="bi-pfd-l" textAnchor="middle" dominantBaseline="central">{hdg}</text>
      {/* The keys' legends and the bottom line, laid out as on the poster. */}
      {!menu && (
        <g>
          <text x={586} y={av ? KEY_ROWS[0] + 6 : 516} className="bi-pfd-m" textAnchor="end" fill={CYAN}>FORMAT &gt;</text>
          <text x={572} y={av ? KEY_ROWS[1] + 6 : 590} className="bi-pfd-m" textAnchor="end" fill={av && av.radar && av.radar.on ? CYAN : W}>RDR</text>
          {/* The radar's mode and tilt, with its overlay: on the arc and the map. */}
          {arc && av.radar && av.radar.on && (
            <g fill={CYAN}>
              <text x={572} y={KEY_ROWS[1] + 24} className="bi-pfd-s" textAnchor="end">{`${av.radar.mode}${av.radar.gcs ? ' GCS' : ''}`}</text>
              <text x={572} y={KEY_ROWS[1] + 40} className="bi-pfd-s" textAnchor="end">{av.radar.tilt}</text>
            </g>
          )}
          <text x={586} y={av ? KEY_ROWS[2] + 6 : 656} className="bi-pfd-m" textAnchor="end" fill={!av || av.tfc ? CYAN : W}>TFC &gt;</text>
          <text x={456} y={695} className="bi-pfd-m">SAT</text>
          <text x={556} y={695} className="bi-pfd-m" textAnchor="end">9°C</text>
          <text x={456} y={714} className="bi-pfd-m">ISA +</text>
          <text x={556} y={714} className="bi-pfd-m" textAnchor="end">10°C</text>
        </g>
      )}
      {menu === 'navbrg' && (
        <g>
          <Annunciator x={14} y={490} text="NAV SOURCE" />
          <NavList items={av.lists.source} x={22} y={KEY_ROWS[0]} side="L" />
          <Annunciator x={590} y={490} text="BRG SOURCE" end />
          <NavList items={av.lists.brg1} x={520} y={KEY_ROWS[0]} side="R" color={MAGENTA} icon={<path d={ICON_1} transform={`translate(498 ${KEY_ROWS[0]})`} stroke={MAGENTA} strokeWidth={2} fill="none" />} />
          <NavList items={av.lists.brg2} x={520} y={KEY_ROWS[2]} side="R" color={CYAN} icon={<path d={ICON_2} transform={`translate(496 ${KEY_ROWS[2]})`} stroke={CYAN} strokeWidth={2} fill="none" />} />
        </g>
      )}
      {menu === 'radar' && (
        <g>
          <Annunciator x={14} y={490} text="RADAR" />
          <NavList items={av.radar.modes} x={22} y={KEY_ROWS[0]} side="L" />
          <Annunciator x={590} y={490} text="RADAR" end />
          {av.radar.lines.map((r) => <RadarLine key={r.id} r={r} />)}
        </g>
      )}
      {menu === 'refs' && (
        <g>
          <Annunciator x={14} y={490} text="REFS" />
          <Annunciator x={590} y={490} text="REFS" end />
          {av.refs.map((r) => <RefLine key={r.id} r={r} />)}
        </g>
      )}
      {av && av.minimum && <text x={533} y={390} className="bi-pfd-s" textAnchor="end" fill={CYAN}>{`MIN ${av.minimum.v} ${av.minimum.kind}`}</text>}
      {nav && !nav.invalid ? (
        // The active course display (Fig. 20.3-12 item 5): source and frequency, course, station, distance.
        <g>
          <text x={14} y={414} className="bi-pfd-l" dominantBaseline="central" fill={navInk}>{nav.source}<tspan className="bi-pfd-m" dx={10}>{nav.freq}</tspan></text>
          {nav.holding && <text x={70} y={398} className="bi-pfd-s">HOLD</text>}
          <text x={14} y={438} className="bi-pfd-s" fill={navInk}>{`${fmsNav ? 'DTK' : 'CRS'} ${fmt3(nav.crs)}`}</text>
          <text x={14} y={454} className={`bi-pfd-s${nav.alert ? ' bi-pfd-flash' : ''}`} fill={navInk}>{nav.ident}</text>
          {nav.dist != null && <text x={14} y={470} className="bi-pfd-s" fill={navInk}>{`${nav.dist.toFixed(1)}NM`}</text>}
          {/* The leads' figures in the hint yellow, under the distance they are read against. */}
          {hints.leadDme != null && !menu && (
            <>
              <text x={14} y={490} className="bi-pfd-s" fill={HINT_COLOR}>{`SRT ${hints.leadDme.full.toFixed(1)} nm`}</text>
              <text x={14} y={506} className="bi-pfd-s" fill={HINT_COLOR}>{`½ ${hints.leadDme.half.toFixed(1)} nm`}</text>
            </>
          )}
          {hints.leadRadial != null && !menu && (
            <>
              <text x={14} y={490} className="bi-pfd-s" fill={HINT_COLOR}>{`SRT R-${fmt3(hints.leadRadial.full)} ▲`}</text>
              <text x={14} y={506} className="bi-pfd-s" fill={HINT_COLOR}>{`½ R-${fmt3(hints.leadRadial.half)} △`}</text>
            </>
          )}
        </g>
      ) : (
        // No valid source: boxed in red (§20.3.1.1.2 f.1), its frequency, and the course still set.
        <g>
          {/* The FMS with no leg to fly keeps its own colour, unboxed (ESTIMATE: no figure shows it
              flagged). */}
          {!fmsNav && <rect x={14} y={400} width={64} height={26} fill="none" stroke={RED} strokeWidth={2} />}
          {fmsNav
            ? <text x={14} y={414} className="bi-pfd-l" dominantBaseline="central" fill={navInk}>FMS</text>
            : <text x={46} y={414} className="bi-pfd-m" textAnchor="middle" dominantBaseline="central" fill={RED}>{nav ? nav.source : 'VOR1'}</text>}
          {nav && nav.freq && <text x={86} y={414} className="bi-pfd-m" dominantBaseline="central" fill={GREEN}>{nav.freq}</text>}
          <text x={14} y={446} className="bi-pfd-s" fill={navInk}>{`CRS ${fmt3(nav ? nav.crs : course)}`}</text>
        </g>
      )}
      {wind && wind.kt >= 7 && (
        <g>
          <path d="M0 -14V14M-6 6L0 14L6 6" transform={`translate(186 420) rotate(${wind.from - s.hdg})`} stroke={W} strokeWidth={2.5} fill="none" />
          <text x={198} y={412} className="bi-pfd-s">{Math.round(wind.kt)}</text>
        </g>
      )}
      {menu !== 'refs' && menu !== 'radar' && brgs.map((b, n) => b && <BearingLegend key={n} n={n} brg={b} y={(av ? 632 : 644) + n * (av ? 36 : 40)} />)}
      {!menu && (
        // PRESET (L2): with the avionics, the NAV source MENU ADV scrolls to and MENU SET or L2
        // makes active (§20.3.1.3.1 step 4); without, the FMS, which is not here.
        <g>
          <text x={8} y={av ? KEY_ROWS[1] - 4 : 586} className="bi-pfd-m"><tspan fill={CYAN}>&lt; </tspan>PRESET</text>
          <rect x={20} y={av ? KEY_ROWS[1] + 2 : 593} width={av ? textW(av.preset) + 6 : 56} height={22} fill="none" stroke={CYAN} strokeWidth={1.5} />
          <text x={av ? 26 : 48} y={av ? KEY_ROWS[1] + 19 : 610} className="bi-pfd-m" textAnchor={av ? 'start' : 'middle'} fill={CYAN}>{av ? av.preset : 'FMS'}</text>
        </g>
      )}
      {menu !== 'refs' && <text x={8} y={av ? KEY_ROWS[3] + 5 : 719} className="bi-pfd-m" fill={CYAN}>&lt; ET</text>}
      {menu !== 'refs' && et != null && <text x={64} y={av ? KEY_ROWS[3] + 5 : 719} className="bi-pfd-m">{clock(et)}</text>}
      {menu !== 'refs' && <text x={12} y={740} className="bi-pfd-m">COM1 <tspan fill={GREEN}>140.32</tspan></text>}
      <text x={150} y={740} className="bi-pfd-m">ATC 1 1200</text>
      <text x={270} y={740} className="bi-pfd-m">{`UTC ${new Date().toISOString().slice(11, 16)}`}</text>
      <text x={386} y={740} className="bi-pfd-m">RAT</text>
      <text x={488} y={740} className="bi-pfd-m" textAnchor="end">12°C</text>
    </svg>
  );
}
