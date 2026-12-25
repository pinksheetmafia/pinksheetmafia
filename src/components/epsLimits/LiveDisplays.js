import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import Cdu from '../bi/Cdu';
import { Dcp } from '../bi/Dcp';
import Pfd from '../bi/Pfd';
import { avRead } from '../bi/avionics';
import Fgp from '../bi/Fgp';
import { fgsRead } from '../bi/fgs';
import { fmsRead, fmsRoute } from '../bi/fms';
import { mapPlaces } from '../bi/fmsDb';
import { FMS_FRAME } from '../bi/fmsStarts';
import { deckBugs, deckCtx, deckNow, sharedAvionics } from '../T44C/t44cAvionicsStore';
import { LIVE_CHECKS } from '../T44C/t44cAvionicsChecks';

// The cockpit poster's live displays: where a region lists `live` boxes, the Instrument Sim's own
// PFD (bi/Pfd.js) and CDU (bi/Cdu.js) are drawn over the painted ones at exactly their size, lit
// and working (T44C/t44cAvionicsStore.js: parked, the FMS cold). Small, a display is a picture:
// the poster's targets over it answer the checklist as they always have. A click on it also
// enlarges it within its panel's picture, where its keys work: the CDU over the whole picture, a
// PFD to the picture's height with its DCP (bi/Dcp.js) beside it, on the side the aircraft has it.
// The flight guidance panel (bi/Fgp.js) stays the poster's while small, its proportions not being
// the painted panel's, and is the working one enlarged; its modes show on both PFDs.
// A click anywhere else, or Escape, puts it back.
//
// Loaded only when a poster has live displays, so the other schools' pages do not carry the FMS.

const NO_ENGINE = { subscribe: () => () => {}, getSnapshot: () => null };
const NAMES = { pilot: 'the pilot\'s PFD', copilot: 'the copilot\'s PFD', cdu: 'the FMS', fgp: 'the flight guidance panel' };
const vars = ([l, t, w, h], p) => ({ [`--${p}l`]: `${l * 100}%`, [`--${p}t`]: `${t * 100}%`, [`--${p}w`]: `${w * 100}%`, [`--${p}h`]: `${h * 100}%` });

function LivePfd({ side, store, st, engine, open }) {
  const av = st.av[side];
  const s = st.s;
  const t = store.clock();
  const crs = side === 'pilot' ? st.crs1 : st.crs2;
  const read = avRead(av, s, crs, t, 0, 0, { frame: FMS_FRAME }, null);
  const fgs = fgsRead(st.fgs, deckNow(st), deckBugs(st));
  const ctx = deckCtx(st);
  // Parked, the instruments read a parked aircraft.
  const shown = { ...s, ias: 0, vs: 0, vsi: 0, nose: 0, bank: 0, accel: 0 };
  const hdg = st.hdg;
  const key = (id) => {
    // The ET key runs the engine model's clock too, so the stopwatch beside the PFD agrees.
    if (id === 'L4' && av.menu !== 'refs' && engine && engine.toggleClock) engine.toggleClock();
    store.av(side, { type: 'key', id });
  };
  return (
    <Pfd
      s={shown}
      fgs={side === 'copilot' && !st.fd2 ? { ...fgs, bars: null } : fgs}
      et={read.et}
      hdgBug={hdg}
      course={crs}
      iasBug={st.spd}
      altBug={st.alt}
      nav={read.nav}
      brgs={read.brgs}
      av={{ ...read.pfd, key: open ? key : () => {} }}
      track={ctx.track}
      wind={null}
      min={read.min}
      route={fmsRoute(st.fms, ctx)}
      places={mapPlaces(FMS_FRAME)}
      wow
      cross={side === 'copilot'}
      altQuiet={!!st.altQuiet}
    />
  );
}

export default function LiveDisplays({ region, engine, open, onOpen, onClose, apiRef, onSpot, view, onLive, onHintSpot }) {
  const [store] = useState(sharedAvionics);
  const st = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const e = engine || NO_ENGINE;
  // The displays the model has put out (EP recognition's failed current limiter).
  const darkKey = useSyncExternalStore(e.subscribe, () => ((e.getSnapshot() || {}).screens || []).join('|'));
  const dark = darkKey.split('|');

  // What the poster's own targets do to a display: an elapsed time key runs that PFD's ET.
  useEffect(() => {
    if (!apiRef) return undefined;
    apiRef.current = { et: (id) => { if (id === 'pilot' || id === 'copilot') store.et(id); } };
    return () => { apiRef.current = null; };
  }, [apiRef, store]);

  useEffect(() => {
    if (!open) return undefined;
    const esc = (ev) => { if (ev.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open, onClose]);

  // A step answered by the displays' state (T44C/t44cAvionicsChecks.js): each of its pieces is
  // pressed for the student once its check is met. One region does this, the one with the PFDs,
  // so a piece is pressed once.
  const watcher = region.live.some((d) => d.kind === 'pfd');
  const { stepId = null, wants = [], wantsInOrder = false, hint = null, hintAt = 0 } = view || {};
  const seen = useRef({ step: null, pressed: new Map(), first: null });
  const press = useRef(onLive);
  press.current = onLive;
  useEffect(() => {
    if (!watcher) return;
    const mem = seen.current;
    if (mem.step !== stepId) {
      mem.step = stepId;
      mem.pressed = new Map();
      mem.first = wants[0] || null;
      store.clearMarks();
      return;
    }
    // The control wheel's disconnect, clicked on the page, takes the autopilot off.
    if (mem.first === 'Control Wheel' && !wants.includes('Control Wheel')) store.wheel();
    mem.first = wants[0] || null;
    const due = wantsInOrder ? wants.slice(0, 1) : wants;
    const name = due.find((w) => LIVE_CHECKS[w] && !LIVE_CHECKS[w](st));
    // Once for each list of pieces the drill hands down: the next list is without it.
    if (!name || mem.pressed.get(name) === wants) return;
    mem.pressed.set(name, wants);
    if (press.current) press.current(name);
  }, [watcher, stepId, wants, wantsInOrder, st, store]);

  // Hint on such a piece. On the FMS it is what is missing, as a message on the CDU, which is
  // ringed; elsewhere the poster's own target for the control is ringed (`onHintSpot`).
  const lack = hint && LIVE_CHECKS[hint] ? LIVE_CHECKS[hint](st) : null;
  const hintSpot = watcher && lack && lack.spot ? lack.spot : null;
  const tellSpot = useRef(onHintSpot);
  tellSpot.current = onHintSpot;
  useEffect(() => {
    if (watcher && tellSpot.current) tellSpot.current(hintSpot);
  }, [watcher, hintSpot, hintAt]);
  const lackHere = lack && region.live.some((d) => d.id === lack.at) ? lack : null;
  const fmsText = lackHere && lackHere.at === 'cdu' ? lackHere.text : null;
  useEffect(() => {
    // Once nothing is missing, or the step is another, the message goes.
    if (watcher || fmsText) store.hintFms(fmsText);
  }, [watcher, fmsText, hintAt, store]);
  // The drill's Reset puts the displays back as the aircraft is found.
  const resets = view ? view.resets : 0;
  const lastReset = useRef(resets);
  useEffect(() => {
    if (watcher && lastReset.current !== resets) store.reset();
    lastReset.current = resets;
  }, [watcher, resets, store]);
  // The ringed display is brought into view, as a hinted control is.
  const lackAt = lackHere ? lackHere.at : null;
  useEffect(() => {
    const frame = probe.current && probe.current.parentElement;
    const el = lackAt && frame && frame.querySelector('.epl-live--hint');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [lackAt, hintAt]);

  // A control worked on the enlarged flight guidance panel is a press of the poster's own target
  // for it (the display's `controls`, the panel's ids to the targets'), as a click on the painted
  // one is. A knob answers on its first turn each time the panel is brought up, not on every
  // click of a run.
  const answered = useRef(new Set());
  useEffect(() => { answered.current = new Set(); }, [open]);
  const spotFor = (d, id) => (d.controls && onSpot && d.controls[id]) || null;
  const turn = (d, name, by) => {
    store.turn(name, by);
    const spot = spotFor(d, name);
    if (spot && !answered.current.has(name)) {
      answered.current.add(name);
      onSpot(spot);
    }
  };
  const pressFgp = (d, id, by) => {
    store.fgs(id, by);
    const spot = spotFor(d, id);
    if (spot) onSpot(spot);
  };

  // The DCP is laid out in its own pixels; the panel's picture sets its scale.
  const probe = useRef(null);
  const [frameH, setFrameH] = useState(0);
  useLayoutEffect(() => {
    const frame = probe.current && probe.current.parentElement;
    if (!frame || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setFrameH(frame.clientHeight));
    ro.observe(frame);
    setFrameH(frame.clientHeight);
    return () => ro.disconnect();
  }, []);

  // The enlarged unit takes the keyboard, so the CDU can be typed on.
  const opened = useRef(null);
  useEffect(() => {
    if (!open || !opened.current) return undefined;
    const target = opened.current.querySelector('.bi-cdu') || opened.current;
    target.focus({ preventScroll: true });
    // Put back, it gives the keyboard up.
    return () => { if (target.contains(document.activeElement)) document.activeElement.blur(); };
  }, [open]);

  return (
    <>
      <span ref={probe} hidden />
      {open && <button type="button" className="epl-live-scrim" aria-label="Put the display back" title="Put the display back" onClick={onClose} />}
      {region.live.map((d) => {
        const isOpen = open === d.id;
        const out = d.screen && dark.includes(d.screen);
        return (
          <React.Fragment key={d.id}>
            <div
              ref={isOpen ? opened : null}
              tabIndex={isOpen ? -1 : undefined}
              className={`epl-live epl-live--${d.kind}${isOpen ? ' epl-live--open' : ''}${lackHere && lackHere.at === d.id && !isOpen ? ' epl-live--hint' : ''}`}
              style={{ ...vars(d.box, ''), ...vars(d.open, 'o') }}
            >
              {d.kind === 'pfd' && <LivePfd side={d.id} store={store} st={st} engine={engine} open={isOpen} />}
              {d.kind === 'cdu' && <Cdu view={fmsRead(st.fms, deckCtx(st))} onKey={isOpen ? store.key : () => {}} />}
              {/* The flight guidance panel is the poster's until it is enlarged. */}
              {d.kind === 'fgp' && isOpen && <Fgp st={st.fgs} onPress={(id, by) => pressFgp(d, id, by)} onHdgSync={() => store.fgs('SYNC')} knobs={{ values: st, onTurn: (name, by) => turn(d, name, by) }} />}
              {out && <span className="epl-live-dark" aria-hidden="true" />}
              {!isOpen && (
                <button type="button" className="epl-live-grow" aria-label={`Enlarge ${NAMES[d.id]}`} title={`Enlarge ${NAMES[d.id]}`} onClick={() => onOpen(d.id)} />
              )}
            </div>
            {isOpen && d.dcp && frameH > 0 && (
              <div className="epl-live-dcp" style={{ ...vars(d.dcp, ''), '--k': (frameH * d.dcp[3]) / 540 }}>
                <Dcp av={st.av[d.id]} dispatch={(a) => store.av(d.id, a)} slew={false} />
              </div>
            )}
          </React.Fragment>
        );
      })}
    </>
  );
}
