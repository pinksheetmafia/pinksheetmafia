import React, { useCallback, useEffect, useRef, useState } from 'react';

// Zoom for the navigation maps (site feedback, 2026-12-17): − and + beside Hide map, a step of √2
// a press, and a pinch over the map, a trackpad's (a wheel event with ctrlKey; Safari's gesture
// events) or two fingers on a touch screen, from twice as far out to eight times in. A pinch zooms
// about the point under it, and zoomed in the map is dragged to look about (the user: anywhere,
// not only round the aircraft); two fingers pan it as they pinch. A plain scroll or one finger
// still scrolls the page, and a drag on the aircraft while paused still moves it. Back at the
// usual scale the map takes its own centre again; a new task or a jump the student did not make
// puts it back on the aircraft (`recentre`). Not saved.
const MIN = 0.5;
const MAX = 8;
const STEP = Math.SQRT2;
const clampZoom = (z) => Math.min(MAX, Math.max(MIN, z));
// How fast a trackpad pinch zooms: a wheel's deltaY of 100 is about a doubling.
const WHEEL = 0.007;

export function useMapZoom() {
  // `centre` is in the map's own drawing units (the svg's viewBox), null for the map's own.
  const [view, setView] = useState({ zoom: 1, centre: null });
  const live = useRef(view);
  live.current = view;
  const host = useRef(null);
  const off = useRef(null);

  const svgOf = () => host.current && host.current.querySelector('svg.inav-map');
  // The map's centre now, in its units: the one set, else read off the viewBox.
  const centreNow = () => {
    if (live.current.centre) return live.current.centre;
    const svg = svgOf();
    if (!svg) return null;
    const [x, y, w, h] = svg.getAttribute('viewBox').split(' ').map(Number);
    return { x: x + w / 2, y: y + h / 2 };
  };
  const toMap = (cx, cy) => {
    const svg = svgOf();
    const m = svg && svg.getScreenCTM();
    if (!m) return null;
    const pt = svg.createSVGPoint();
    pt.x = cx;
    pt.y = cy;
    const p = pt.matrixTransform(m.inverse());
    return { x: p.x, y: p.y, perPx: 1 / m.a };
  };
  // Zoom by `f` keeping the point under (cx, cy) where it is; with no point, about the centre.
  const zoomBy = useCallback((f, cx, cy) => {
    const z0 = live.current.zoom;
    const z1 = clampZoom(z0 * f);
    if (z1 === z0) return;
    if (z1 <= 1) {
      live.current = { zoom: z1, centre: null };
    } else {
      const c0 = centreNow();
      const p = cx == null ? null : toMap(cx, cy);
      const centre = c0 && p ? { x: p.x + (c0.x - p.x) * (z0 / z1), y: p.y + (c0.y - p.y) * (z0 / z1) } : c0;
      live.current = { zoom: z1, centre };
    }
    setView(live.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const panBy = (dx, dy, perPx) => {
    const c = centreNow();
    if (!c) return;
    live.current = { ...live.current, centre: { x: c.x - dx * perPx, y: c.y - dy * perPx } };
    setView(live.current);
  };

  // A callback ref, since the map comes and goes with Hide map. React's wheel and touch listeners
  // are passive, so they could not stop the page zooming: these are added by hand.
  const ref = useCallback((el) => {
    if (off.current) off.current();
    off.current = null;
    host.current = el;
    if (!el) return;
    const onWheel = (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomBy(Math.exp(-e.deltaY * WHEEL), e.clientX, e.clientY);
    };
    // Safari on a Mac pinches with gesture events.
    let gestureFrom = 1;
    const onGestureStart = (e) => { e.preventDefault(); gestureFrom = e.scale || 1; };
    const onGestureChange = (e) => {
      e.preventDefault();
      zoomBy((e.scale || 1) / gestureFrom, e.clientX, e.clientY);
      gestureFrom = e.scale || 1;
    };
    // Two fingers: zoom about their midpoint, and pan as it moves.
    let pinch = null;
    const two = (t) => ({
      d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY),
      x: (t[0].clientX + t[1].clientX) / 2,
      y: (t[0].clientY + t[1].clientY) / 2,
    });
    const onTouchStart = (e) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        pinch = two(e.touches);
      }
    };
    const onTouchMove = (e) => {
      if (e.touches.length !== 2 || !pinch) return;
      e.preventDefault();
      const now = two(e.touches);
      const p = toMap(now.x, now.y);
      if (p && live.current.zoom > 1) panBy(now.x - pinch.x, now.y - pinch.y, p.perPx);
      if (pinch.d > 0 && now.d > 0) zoomBy(now.d / pinch.d, now.x, now.y);
      pinch = now;
    };
    const onTouchEnd = (e) => { if (e.touches.length < 2) pinch = null; };
    // A mouse drag on the map, zoomed in, looks about; never on the aircraft or a button.
    let drag = null;
    const onDown = (e) => {
      if (e.pointerType === 'touch' || e.button !== 0 || live.current.zoom <= 1) return;
      if (e.target.closest('button, .inav-map-plane--drag')) return;
      const p = toMap(e.clientX, e.clientY);
      if (!p) return;
      drag = { x: e.clientX, y: e.clientY, perPx: p.perPx, id: e.pointerId };
      el.setPointerCapture(e.pointerId);
      el.classList.add('inav-map-dragging');
    };
    const onMove = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      panBy(e.clientX - drag.x, e.clientY - drag.y, drag.perPx);
      drag.x = e.clientX;
      drag.y = e.clientY;
    };
    const onUp = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      el.classList.remove('inav-map-dragging');
    };
    const opts = { passive: false };
    const on = [
      ['wheel', onWheel, opts], ['gesturestart', onGestureStart, opts], ['gesturechange', onGestureChange, opts],
      ['touchstart', onTouchStart, opts], ['touchmove', onTouchMove, opts], ['touchend', onTouchEnd], ['touchcancel', onTouchEnd],
      ['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onUp],
    ];
    on.forEach(([type, fn, o]) => el.addEventListener(type, fn, o));
    off.current = () => on.forEach(([type, fn, o]) => el.removeEventListener(type, fn, o));
  }, [zoomBy]); // eslint-disable-line react-hooks/exhaustive-deps

  // Zoomed in, the map shows it can be dragged.
  useEffect(() => {
    if (host.current) host.current.classList.toggle('inav-map-pannable', view.zoom > 1);
  }, [view.zoom]);

  // Zoomed in, the map back on the aircraft (the user: whenever the task changes or the aircraft
  // is put somewhere other than by the student). Read off the drawn aircraft, so call it after
  // the render that moved it.
  const recentre = useCallback(() => {
    if (live.current.zoom <= 1) return;
    const plane = host.current && host.current.querySelector('.inav-map-plane');
    if (!plane) return;
    const b = plane.getBoundingClientRect();
    const p = toMap(b.left + b.width / 2, b.top + b.height / 2);
    if (!p) return;
    live.current = { ...live.current, centre: { x: p.x, y: p.y } };
    setView(live.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Called with the change that moves the aircraft or sets a task: the map follows once that
  // render is drawn.
  const [jumps, setJumps] = useState(0);
  const jumped = useCallback(() => setJumps((n) => n + 1), []);
  useEffect(() => { if (jumps) recentre(); }, [jumps, recentre]);

  return { zoom: view.zoom, centre: view.centre, zoomBy, jumped, ref };
}

export function ZoomButtons({ z }) {
  const { zoom, zoomBy } = z;
  return (
    <>
      <button type="button" className="inav-btn inav-btn--small" aria-label="Zoom out" title="Zoom out (or pinch)" disabled={zoom <= MIN + 1e-6} onClick={() => zoomBy(1 / STEP)}>−</button>
      <button type="button" className="inav-btn inav-btn--small" aria-label="Zoom in" title="Zoom in (or pinch)" disabled={zoom >= MAX - 1e-6} onClick={() => zoomBy(STEP)}>+</button>
    </>
  );
}
