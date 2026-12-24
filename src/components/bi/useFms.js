import { useCallback, useRef, useState } from 'react';
import { fmsGuide, fmsKey, fmsStep, setRnavPlates } from './fms';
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
  // The FMS's reading for the aircraft `a` (fms.js fmsGuide).
  const guide = useCallback((a) => fmsGuide(live.current, fns.current.ctxOf(a)), []);
  return { st, live, key, tick, guide, set: apply };
}
