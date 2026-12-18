import React, { useMemo, useRef } from 'react';
import { CHARTS, DashScale, Haloed, chartOf, dashScale, unturned } from '../inav/NavMap';
import SECTIONAL_IMAGE from '../inav/sectionalImage';
import { NAVDATA, navaidIn } from './navdb';

// The approaches' map: an airport's frame (navdb.js: NM about the airport, magnetic north up, or
// true north up), an FAA chart under it (IFR low or the VFR sectional; NavMap's CHARTS) (the FAA's tiles, and over them, near Corpus
// Christi, the site's seamless join of its two charts that the Primary trainer uses), the plate's
// lines (children), the track and the aircraft. The Primary trainer's NavMap is CRP's alone.

const ASPECT = 1.8;
const RAD = Math.PI / 180;
const sv = (p) => `${p.x.toFixed(3)},${(-p.y).toFixed(3)}`;
const CRP = NAVDATA.navaids.CRP;

// A chart's web-mercator tiles over a box `half` NM about the frame's origin, placed in
// true-north NM about it; the least zoom giving about 1½ chart pixels a screen pixel, within the
// service's levels.
const PX_PER_NM_9 = 6.87;
function chartTiles(f, E, c0, kind) {
  const need = 458 / E;
  const [lo, hi] = CHARTS[kind].levels;
  let z = hi;
  for (let l = lo; l <= hi; l += 1) {
    if (PX_PER_NM_9 * 2 ** (l - 9) >= need) { z = l; break; }
  }
  const n = 2 ** z;
  const half = Math.hypot(E * ASPECT, E) + 1;
  // The map's centre in true-north NM, then in degrees.
  const cx = c0.x * f.cv + c0.y * f.sv;
  const cy = -c0.x * f.sv + c0.y * f.cv;
  const lat = f.lat0 + cy / 60;
  const lon = f.lon0 + cx / 60 / f.cos0;
  const tileX = (lo) => Math.floor(((lo + 180) / 360) * n);
  const tileY = (la) => {
    const r = la * RAD;
    return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  };
  const lonOf = (x) => (x / n) * 360 - 180;
  const latOf = (y) => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) / RAD;
  const dLon = half / 60 / f.cos0;
  const dLat = half / 60;
  const tiles = [];
  for (let x = tileX(lon - dLon); x <= tileX(lon + dLon); x += 1) {
    for (let y = tileY(lat + dLat); y <= tileY(lat - dLat); y += 1) {
      const west = (lonOf(x) - f.lon0) * 60 * f.cos0;
      const east = (lonOf(x + 1) - f.lon0) * 60 * f.cos0;
      const north = (latOf(y) - f.lat0) * 60;
      const south = (latOf(y + 1) - f.lat0) * 60;
      tiles.push({ key: `${z}/${y}/${x}`, x: west, y: -north, w: east - west, h: north - south });
    }
  }
  return tiles;
}

function Chart({ f, E, c0, turn, kind }) {
  const tiles = useMemo(() => chartTiles(f, E, c0, kind), [f, E, c0, kind]);
  // The CRP image, centred on CRP, in true-north NM about the frame's origin.
  const ix = (CRP.lon - f.lon0) * 60 * f.cos0;
  const iy = (CRP.lat - f.lat0) * 60;
  const near = CHARTS[kind].image && Math.hypot(ix, iy) < 80;
  return (
    <g transform={`rotate(${turn})`} className="inav-map-chart">
      {tiles.map((t) => (
        <image key={t.key} href={`${CHARTS[kind].url}/${t.key}`} x={t.x} y={t.y} width={t.w + 0.01} height={t.h + 0.01} preserveAspectRatio="none" />
      ))}
      {near && (
        <image
          href={SECTIONAL_IMAGE.src}
          x={ix - SECTIONAL_IMAGE.halfE}
          y={-iy - SECTIONAL_IMAGE.halfN}
          width={2 * SECTIONAL_IMAGE.halfE}
          height={2 * SECTIONAL_IMAGE.halfN}
          preserveAspectRatio="none"
        />
      )}
    </g>
  );
}

// Radials every 10° and rings every 5 NM about a station, its radials turned by its declination.
function Spiderweb({ f, id, E, up, far }) {
  const st = navaidIn(f, id);
  if (!st) return null;
  const turn = (st.decl == null ? f.magvar : st.decl) - f.magvar;
  const reach = far || E * ASPECT * 1.5;
  const major = [];
  const minor = [];
  const labels = [];
  for (let r = 10; r <= 360; r += 10) {
    const a = (r + turn) * RAD;
    const line = <line key={`r${r}`} x1={0} y1={0} x2={reach * Math.sin(a)} y2={-reach * Math.cos(a)} vectorEffect="non-scaling-stroke" />;
    if (r % 30 === 0) {
      major.push(line);
      const lx = E * 0.9 * Math.sin(a);
      const ly = -E * 0.9 * Math.cos(a);
      labels.push(<text key={`t${r}`} x={lx} y={ly} transform={`rotate(${up} ${lx} ${ly})`} className="inav-web-label" fontSize={E * 0.05} strokeWidth={E * 0.014} textAnchor="middle" dominantBaseline="central">{String(r).padStart(3, '0')}</text>);
    } else minor.push(line);
  }
  for (let d = 5; d <= reach; d += 5) {
    major.push(<circle key={`d${d}`} r={d} fill="none" vectorEffect="non-scaling-stroke" />);
    if (d < E) labels.push(<text key={`dt${d}`} x={0.3} y={-d - 0.3} transform={`rotate(${up} 0 ${-d})`} className="inav-web-label" fontSize={E * 0.045} strokeWidth={E * 0.014}>{d}</text>);
  }
  return (
    <g transform={`translate(${st.at.x} ${-st.at.y})`}>
      <Haloed kind="web-minor">{minor}</Haloed>
      <Haloed kind="web">{major}</Haloed>
      {labels}
    </g>
  );
}

// `frame` the airport's; `center` and `extent` (half the height, NM) the plate's box, grown in
// 5 NM steps when the aircraft leaves it; `spider` a station's ident, or null.
export default function ApchMap({ frame: f, center: c0, extent, s, track, showTrack, chart, spider, trueNorth, aircraft, onMove, label, children, zoom = 1, centre = null }) {
  const kind = chartOf(chart);
  const svg = useRef(null);
  const dragging = useRef(false);
  const fit = useMemo(() => {
    const d = Math.max(Math.abs(s.y - c0.y) + 1.5, (Math.abs(s.x - c0.x) + 1.5) / ASPECT);
    return d > extent ? Math.ceil(d / 5) * 5 : extent;
  }, [s, c0, extent]);
  const up = trueNorth ? f.magvar : 0;
  // Zoomed as NavMap is, about `centre` (drawing units) when one is set, else the plate's.
  const E = fit / zoom;
  const Wd = E * ASPECT;
  const vc = centre || { x: c0.x, y: -c0.y };
  const toWorld = (e) => {
    const pt = svg.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.current.getScreenCTM().inverse());
    const a = -up * RAD;
    return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: -(p.x * Math.sin(a) + p.y * Math.cos(a)) };
  };
  const ps = E * 0.1;
  return (
    <DashScale.Provider value={dashScale(zoom)}>
    <svg ref={svg} viewBox={`${vc.x - Wd} ${vc.y - E} ${2 * Wd} ${2 * E}`} className={kind ? 'inav-map inav-map--chart' : 'inav-map'} role="img" aria-label={label}>
      <rect x={vc.x - Wd - E} y={vc.y - 2 * E} width={2 * Wd + 2 * E} height={4 * E} className="inav-map-bg" />
      {kind && <Chart f={f} E={E} c0={centre ? unturned(centre, up) : c0} turn={up - f.magvar} kind={kind} />}
      <g transform={`rotate(${up})`}>
        {spider && <Spiderweb f={f} id={spider} E={E} far={(Wd + Math.hypot(vc.x, vc.y)) * 3} up={-up} />}
        {children}
        {showTrack && track.length > 1 && (
          <Haloed kind="track">
            <polyline points={track.map(sv).join(' ')} fill="none" vectorEffect="non-scaling-stroke" />
          </Haloed>
        )}
      </g>
      <g
        transform={`rotate(${up}) translate(${s.x} ${-s.y}) rotate(${s.hdg}) scale(${ps})`}
        className={onMove ? 'inav-map-plane inav-map-plane--drag' : 'inav-map-plane'}
        onPointerDown={(e) => { if (!onMove) return; e.currentTarget.setPointerCapture(e.pointerId); dragging.current = true; }}
        onPointerMove={(e) => { if (dragging.current && onMove) onMove(toWorld(e)); }}
        onPointerUp={() => { dragging.current = false; }}
        onPointerCancel={() => { dragging.current = false; }}
      >
        <circle r={1.3} fill="transparent" />
        {aircraft}
      </g>
      {kind && <text x={vc.x - Wd + E * 0.03} y={vc.y + E * 0.96} className="inav-map-credit" fontSize={E * 0.035} strokeWidth={E * 0.01}>{CHARTS[kind].credit}</text>}
    </svg>
    </DashScale.Provider>
  );
}
