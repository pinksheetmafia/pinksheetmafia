import { useCallback, useRef, useState } from 'react';
import { fmsKey, fmsNav, fmsStep, fmsVnav, setRnavPlates } from './fms';
import { rnavPlateOf } from './plates';

// The FMS offers an RNAV (GPS) approach only where its plate has been read (plates.js).
setRnavPlates((key) => !!rnavPlateOf(key));

// The FMS on a page (fms.js): its state, a key pressed, a step of the flight, and what the PFD and
// the flight guidance fly. `ctxOf(a)` is the page's: the frame the aircraft `a` is flown in, its
// groundspeed and track, whether it is parked, the altitude preselect and the vertical mode.
// `onOut` takes what the TUNE page sends to the radios.
export default function useFms(init, ctxOf, onOut) {
  const [st, setSt] = useState(init);
  const live = useRef(st);
  const fns = useRef({});
  fns.current = { ctxOf, onOut };
  const apply = useCallback((n) => {
    let next = n;
    if (next.out.length) {
      if (fns.current.onOut) next.out.forEach(fns.current.onOut);
      next = { ...next, out: [] };
    }
    if (next !== live.current) {
      live.current = next;
      setSt(next);
    }
  }, []);
  const key = useCallback((k, a) => apply(fmsKey(live.current, k, fns.current.ctxOf(a))), [apply]);
  const tick = useCallback((a, dt) => apply(fmsStep(live.current, fns.current.ctxOf(a), dt)), [apply]);
  // The FMS's reading for the aircraft `a`: the NAV source's and the vertical path's. The path's
  // deviation rides on the reading for the PFD's pointer: a dot is about 50 ft (the avionics
  // trainer), on an approach's final the glidepath's own. `vfpm` is the path's rate, the magenta
  // circle on the vertical speed scale.
  const guide = useCallback((a) => {
    const ctx = fns.current.ctxOf(a);
    const nav = fmsNav(live.current, ctx);
    const vnav = fmsVnav(live.current, ctx);
    if (nav.gs == null && vnav && vnav.tod != null && vnav.tod < 3) nav.vdev = Math.max(-2, Math.min(2, -vnav.dev / 50));
    if (nav.gsDeg != null) nav.vfpm = -Math.max(ctx.gs || 0, 60) * 101.27 * Math.tan(nav.gsDeg * Math.PI / 180);
    else if (vnav && vnav.tod != null && vnav.tod < 3) nav.vfpm = vnav.fpm;
    return { nav, vnav };
  }, []);
  return { st, live, key, tick, guide, set: apply };
}
