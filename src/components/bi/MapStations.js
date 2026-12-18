import React from 'react';
import { CRP_FRAME, inFrame } from './approachModel';
import { NAVDATA, navaidIn } from './navdb';
import { MAGVAR } from './plates';

// The stations the radios can tune, from the CIFP (navdata.js): a VOR's or a TACAN's symbol, its
// ident and frequency or channel. Localizer DMEs are left out (the localizer is drawn by its
// approach). `frame` is the frame drawn in (CRP's by default); `north` turns CRP's frame to the
// navigation trainer's (CRP's 9°); `skip` an ident another layer draws (NavMap draws CRP);
// `near`, `reach` keep it to stations within `reach` NM of a point.
const STATIONS = Object.values(NAVDATA.navaids).filter((n) => !(n.kind === 'DME' && /^I/.test(n.ident)));

export default function MapStations({ frame = CRP_FRAME, north = MAGVAR, fs, skip = ['CRP'], near, reach = 60 }) {
  return (
    <g>
      {STATIONS.filter((n) => !skip.includes(n.ident)).map((n) => {
        const st = navaidIn(frame, n.ident);
        const p = frame === CRP_FRAME ? inFrame({ ...st.at, hdg: 0 }, 2 * MAGVAR - north) : st.at;
        if (near && Math.hypot(p.x - near.x, p.y - near.y) > reach) return null;
        const r = fs * 0.5;
        const vor = n.kind.startsWith('VOR');
        const label = vor ? `${n.ident} ${Number(n.freq).toFixed(1)}` : `${n.ident} ${n.chan}`;
        return (
          <g key={n.ident} transform={`translate(${p.x} ${-p.y})`}>
            {vor
              ? <path d={`M${r} 0L${r / 2} ${-r * 0.87}H${-r / 2}L${-r} 0L${-r / 2} ${r * 0.87}H${r / 2}Z`} className="inav-map-fix" vectorEffect="non-scaling-stroke" />
              : <path d={`M${-r} ${-r * 0.3}L0 ${-r}L${r} ${-r * 0.3}L${r * 0.6} ${r * 0.8}H${-r * 0.6}Z`} className="inav-map-fix" vectorEffect="non-scaling-stroke" />}
            <text x={r * 1.4} y={fs * 0.35} className="inav-map-ident" fontSize={fs} strokeWidth={fs * 0.25}>{label}</text>
          </g>
        );
      })}
    </g>
  );
}
