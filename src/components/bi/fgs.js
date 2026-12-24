import { angleDiff } from '../inav/inavModel';
import { LIMITS, RATES, clamp, holdNose, stallOf, tasOf, vsNose } from './biModel';

// The flight guidance system behind the FGP (NATOPS §20.5.1.1.1 and Fig. 20.5-2), pure. It reads
// the aircraft and the bugs and gives the flight director's commands, { bank, nose }, which the
// autopilot flies in place of the AOB and nose buttons. Torque stays the pilot's: the T-44C has no
// autothrottle, so a level-off keeps the power it had and the airspeed goes where that power takes
// it.
//
// What NATOPS gives: each button's mode, what arms and captures, and the annunciations. NAV and
// APPR fly the active NAV source without the FMS (§20.5.1.1.1 d and g,
// §20.5.1.3.9 and .10): pushed, they arm on it (white) while HDG or ROLL flies, capture it (green)
// by an all-angle capture, then track the course; a front-course localizer under APPR then arms
// the glideslope (GS white) and captures it (GS green). Changing the NAV source or its frequency
// drops them. With the FMS as the NAV source (fms.js `fmsNav`) the same two buttons fly its flight
// plan: FMS, or APPR FMS, steered on the miles off the leg and, in a hold's turns, the turn's own
// bank. VNAV needs the FMS as the NAV source; without it, pushed, it shows the yellow lined VNAV
// NATOPS gives for VNAV not valid (§20.5.1.3.20 item 4). With it the vertical modes are the VNAV
// ones (§20.5.1.3.20; the names as the avionics trainer's mode band shows them): VPTCH, VVS and
// VFLC, the path to the FMS's next altitude armed (PATH) and flown (VPATH), that altitude armed
// (ALTV) and held (VALTV) where it comes before the preselect, and on an approach under APPR the
// glidepath armed (GP) and flown (VGP). What NATOPS does not give is how hard the modes fly, or
// when a path captures; those are marked ESTIMATE. The bank limit is a choice: 27°, half that
// with 1/2 BANK.

export const BANK_LIMIT = 27; // a choice, not NATOPS's
const HDG_GAIN = 1.5; // ESTIMATE: degrees of bank a degree of heading to go
const ROLL_LEVEL = 6; // ESTIMATE: ROLL mode holds the bank it found, or wings level under this
const CAPTURE = 6; // ESTIMATE: fpm a foot from the preselected altitude, so 1,000 fpm starts at 167 ft
// Within this of the preselected altitude a climb, descent or pitch hold captures it even if flying
// away from it, and the ALT button goes to it rather than holding where it is (100 ft:
// ALT goes to the set altitude when close enough; PTCH turns into ALTS near it).
const CAPTURE_NEAR = 100;
const HOLD_RATE = 1000; // ESTIMATE: the most fpm ALT and ALTS use to hold
const TRACKED = 20; // ESTIMATE: ALTS CAP becomes ALTS within this many feet
const GA_PITCH = 7; // ESTIMATE: the go-around's nose up
const WHEEL_VS = 100; // ESTIMATE: fpm a click of the pitch wheel in VS
const WHEEL_PITCH = 0.5; // ESTIMATE: degrees a click of it otherwise
export const FLASH = 5; // seconds a new active mode flashes (Fig. 20.5-2 notes)
export const NAV_FLASH = 10; // seconds a NAV or approach capture flashes (§20.5.1.3.9 item 3)
// Tracking a course: the track off the course a dot off it asks for (so the gain tightens toward
// the station, as a dot narrows; a localizer's dot is a quarter of a VOR's), at most INTERCEPT;
// the drift angle (from the aircraft's own path) laid off into the wind; a slow trim for what is
// left. The capture is worked in miles, since a dot is a different distance at every range: it
// leads the turn by its radius at the bank limit, once the needle is off the peg. The glidepath is
// flown in feet: its rate for the groundspeed, a correction a foot off it, and a trim. All
// ESTIMATE.
const DOT_HDG = { VOR: 12, LOC: 35 }; // degrees of track a dot off the course
const INTERCEPT = 45;
const DOT_TRIM = 1.5; // degrees a dot-second
// Inside this range of the station a dot stops narrowing for the steering (gain scheduling, as an
// autopilot does): without it the gain per mile grew without end toward the antenna and the
// aircraft rolled full bank each way close in.
const NEAR = { VOR: 6, LOC: 5 }; // NM
const DOT_LEAD = 6; // seconds ahead the needle is read, from how fast it moves (damping)
const DOT_RATE_LAG = 1; // seconds its rate is smoothed over
const TRIM_MOST = 15;
const CAPTURE_DOTS = 2.4; // the needle off the peg
// A VOR or the FMS captures by a dot and a half of deflection, whatever the distance (the
// avionics trainer: at 18 DME the VOR captured at 1.3 dots with the FMS, over 2 dots, still armed).
const CAPTURE_AT = 1.5;
const ROLL_IN = 3; // seconds the roll into the capture turn takes
const GS_FT_GAIN = 5; // fpm a foot off the glidepath
const GS_TRIM = 0.6; // fpm a foot-second
const GS_TRIM_MOST = 400;
const GS_CAPTURE_FT = 40; // feet from the glidepath it captures at (or on crossing it)
// The FMS's legs: degrees of track a mile off the leg (ESTIMATE), and the VNAV path's capture
// (feet under it) and the most above it a capture is still made (ESTIMATE).
const XTK_HDG = 40;
// The avionics trainer: level at 4,000 for 2100A at 190 kt, VPATH came on 6.7 NM out, 0.7 NM
// before the 3.0 degree path, about 220 ft under it.
const PATH_CAPTURE_FT = 220;
const PATH_ABOVE_FT = 300;
export const DISENGAGE_FLASH = 2; // seconds AP or YD flashes after a manual disengage
// The autopilot lets go by itself when a stall is detected (the stall warning) or the extreme
// attitude limits are exceeded (NATOPS §15.22.1.2 items 5 and 6), and its red AP flashes until
// acknowledged. NATOPS gives no figures for the limits: these are ESTIMATE.
export const EXTREME = { bank: 45, up: 20, down: -15 };
const extreme = (s) => Math.abs(s.bank) > EXTREME.bank || s.nose > EXTREME.up || s.nose < EXTREME.down;
export const autoDisengages = (s) => stallOf(s).warn || extreme(s);

export const fgsInit = () => ({
  fd: false, ap: false, yd: false, disc: false, half: false, cpl: 'L',
  lat: null, vert: null, ref: { bank: 0, pitch: 0, vs: 0, alt: 0 }, since: { lat: 0, vert: 0 },
  apOff: null, ydOff: null, cmd: null, bars: null,
  // NAV or APPR: `kind`, the source it was armed on (`key`, source and frequency), captured or not,
  // the wind correction; the glideslope (or the FMS's glidepath) armed or captured; VNAV pushed.
  nav: null, gsArm: false, vnav: false,
});
// The NAV source as the flight guidance reads it (the pages' `navFor`): `key` (source and
// frequency), `source` (VOR1, LOC1, TCN…), `dots` (fly right positive), `gs` (fly up positive),
// `crs` and `hdg` in the radio's own frame, `loc`, `bc` (a back course), `gsDeg`, `invalid`.
const navLabel = (nav, kind) => {
  if (!nav) return kind === 'APPR' ? 'APPR' : 'NAV';
  const src = nav.bc ? nav.source.replace('LOC', 'B/C') : nav.source;
  return kind === 'APPR' ? `APPR ${src}` : src;
};

const rollRef = (s) => (Math.abs(s.bank) < ROLL_LEVEL ? 0 : s.bank);
const setLat = (st, lat, s, ref = {}) => ({ ...st, lat, ref: { ...st.ref, ...ref }, since: { ...st.since, lat: s.t } });
const setVert = (st, vert, s, ref = {}) => ({ ...st, vert, ref: { ...st.ref, ...ref }, since: { ...st.since, vert: s.t } });
const pitchMode = (st, s) => setVert(st, 'PTCH', s, { pitch: s.nose });
const rollMode = (st, s) => setLat(st, 'ROLL', s, { bank: rollRef(s) });

// The flight director comes on by itself when a mode is chosen or the autopilot engaged, in ROLL
// and PTCH for whichever axis has none (§20.5.1.1.1 item 1); its bars start on the aircraft symbol.
function withFd(st, s) {
  let n = st.fd ? st : { ...st, fd: true, bars: { bank: s.bank, nose: s.nose } };
  if (!n.lat) n = rollMode(n, s);
  if (!n.vert) n = pitchMode(n, s);
  return n;
}
const apDisengaged = (st, s) => (st.ap ? { ...st, ap: false, apOff: s.t } : st);
// NAV or APPR off: back to ROLL if it had captured, and the glideslope with it.
function navOff(st, s) {
  let n = { ...st, nav: null, gsArm: false };
  if (st.nav && st.nav.cap) n = rollMode(n, s);
  if (st.vert === 'GS') n = pitchMode(n, s);
  return n;
}
// NAV or APPR pushed: arms on the active source while HDG or ROLL flies (§20.5.1.1.1 d, g).
function navPress(st, kind, s, nav) {
  if (st.nav && st.nav.kind === kind) return navOff(st, s);
  const n = withFd(navOff(st, s), s);
  return { ...n, nav: { kind, key: nav ? nav.key : null, cap: false, wind: 0, since: s.t } };
}

// A button pressed. `id`: FD, HDG, HALF, VS, FLC, ALT, AP, YD, DISC, GA, CPL, NAV, APPR, VNAV, WHEEL
// (`by` +1 up, -1 down) and PRESELECT (the altitude preselect changed). `s` the aircraft, `pre`
// the preselected altitude, `nav` the NAV source (as fgsStep's).
export function fgsPress(st, id, s, by = 0, pre = null, nav = null) {
  switch (id) {
    case 'HDG': {
      // HDG while a course is captured flies the heading instead; armed, it stays armed.
      const base = st.nav && st.nav.cap ? navOff(st, s) : st;
      const n = withFd(base, s);
      return base.lat === 'HDG' ? rollMode(n, s) : setLat(n, 'HDG', s);
    }
    case 'NAV':
    case 'APPR':
      return navPress(st, id, s, nav);
    // VNAV is inhibited while the glideslope flies (§20.5.1.3.20). Turned off on the path, the
    // pitch it has is held.
    case 'VNAV': {
      if (st.vert === 'GS' && !(nav && nav.fms)) return st;
      const n = { ...withFd(st, s), vnav: !st.vnav };
      return st.vnav && st.vert === 'PATH' ? pitchMode(n, s) : n;
    }
    case 'HALF': return { ...st, half: !st.half };
    // The pilot's FD button turns its flight director, and with it the modes, off and on; it does
    // nothing while the autopilot is coupled to it (item 1).
    case 'FD':
      if (st.ap) return st;
      return st.fd ? { ...st, fd: false, lat: null, vert: null, cmd: null, bars: null, nav: null, gsArm: false, vnav: false } : withFd(st, s);
    case 'VS': {
      const n = withFd(st.vert === 'GS' ? { ...st, gsArm: false } : st, s);
      return st.vert === 'VS' ? pitchMode(n, s) : setVert(n, 'VS', s, { vs: Math.round(s.vs / 100) * 100 });
    }
    case 'FLC': {
      const n = withFd(st, s);
      return st.vert === 'FLC' ? pitchMode(n, s) : setVert(n, 'FLC', s);
    }
    // ALT holds the altitude it is at, or near the preselect goes to that (item 3h: ALT or ALTS).
    case 'ALT': {
      const n = withFd(st, s);
      if (['ALT', 'ALTS', 'ALTS CAP'].includes(st.vert)) return pitchMode(n, s);
      if (pre != null && Math.abs(pre - s.alt) <= CAPTURE_NEAR) return setVert(n, 'ALTS CAP', s, { capVs: Math.abs(s.vs) });
      return setVert(n, 'ALT', s, { alt: s.alt });
    }
    // Changing the preselect while tracking it holds the altitude the aircraft is at (item 3h).
    case 'PRESELECT': return (st.vert === 'ALTS' || st.vert === 'ALTS CAP') && st.ref.altv == null ? setVert(st, 'ALT', s, { alt: s.alt }) : st;
    case 'WHEEL': {
      const turned = { ...st, wheel: (st.wheel || 0) + by };
      if (st.vert === 'VS') return { ...turned, ref: { ...st.ref, vs: st.ref.vs + by * WHEEL_VS } };
      const n = withFd(turned, s);
      // A pitch "take command": PTCH, from the pitch it is at or was holding (item 2).
      const from = n.vert === 'PTCH' ? n.ref.pitch : s.nose;
      return setVert(n, 'PTCH', s, { pitch: clamp(from + by * WHEEL_PITCH, LIMITS.nose) });
    }
    case 'AP':
      if (st.ap) return apDisengaged(st, s);
      // An automatic disengage is acknowledged by the wheel's AP/YD disconnect (§15.22.1.2), which
      // the page has not got: the AP button stands in, and only acknowledges.
      if (st.apAuto) return { ...st, apAuto: false, apOff: null };
      if (st.disc) return st;
      return { ...withFd(st, s), ap: true, yd: true, apOff: null, ydOff: null, apAuto: false };
    case 'YD':
      if (st.yd) return { ...apDisengaged(st, s), yd: false, ydOff: s.t };
      if (st.disc) return st;
      return { ...st, yd: true, ydOff: null };
    // The switch-bar disengages the autopilot and yaw damper and stays where it is put (item 8).
    case 'DISC': {
      if (st.disc) return { ...st, disc: false };
      const n = apDisengaged({ ...st, disc: true, apAuto: false }, s);
      return n.yd ? { ...n, yd: false, ydOff: s.t } : n;
    }
    // Go-around: wings level and the nose up, and the autopilot off.
    case 'GA': {
      const n = apDisengaged({ ...st, fd: true, nav: null, gsArm: false, vnav: false }, s);
      return setVert(setLat(n, 'GA', s), 'GA', s);
    }
    case 'CPL': return { ...st, cpl: st.cpl === 'L' ? 'R' : 'L' };
    default: return st;
  }
}

const holdAlt = (s, alt, single, most) => vsNose(s, clamp((alt - s.alt) * CAPTURE, [-most, most]), single);
// Is the preselected altitude armed: a pitch, climb or descent mode and not on it.
const armed = (st, s, pre) => ['PTCH', 'VS', 'FLC', 'PATH'].includes(st.vert) && pre != null && Math.abs(pre - s.alt) >= TRACKED;
// VNAV is valid with the FMS as the NAV source and a leg to fly.
const vnavOn = (st, nav) => !!(st.vnav && nav && nav.fms && !nav.invalid);
// The altitude a climb or descent levels at: the preselect, or under VNAV the FMS's next altitude
// (`v`, fms.js fmsVnav) where a descent comes to it first. `v` says which.
function levelAt(st, s, pre, nav, v) {
  if (!vnavOn(st, nav) || !v || v.alt == null) return { alt: pre, v: false };
  const down = st.vert === 'PATH' || s.vs < -100 || (pre != null && pre < s.alt - CAPTURE_NEAR);
  if (down && v.alt <= s.alt + CAPTURE_NEAR && (pre == null || v.alt >= pre)) return { alt: v.alt, v: true };
  return { alt: pre, v: false };
}
// Is the path to that altitude armed: VNAV on, the path ahead, and not already on it or the
// glidepath.
const pathArmed = (st, nav, v) => vnavOn(st, nav) && v && v.tod != null && !['PATH', 'GS', 'GA'].includes(st.vert);
// Does it capture now: flying toward it and as near as its vertical speed's lead, or simply near.
function captures(s, pre) {
  const toGo = pre - s.alt;
  const near = Math.abs(toGo) <= CAPTURE_NEAR;
  const lead = Math.sign(s.vs) === Math.sign(toGo) && Math.abs(toGo) * CAPTURE <= Math.abs(s.vs);
  return near || lead;
}
const toward = (v, to, by) => (Math.abs(to - v) <= by ? to : v + Math.sign(to - v) * by);

// A step of `dt` seconds: the modes that capture, and the commands. `bugs` { hdg, alt, spd } (alt the
// preselect). The bars (`bars`) follow the command at the pace the aircraft rolls and pitches,
// never jumping.
// The course the NAV source gives: captured or not, and the heading it asks for.
const usableNav = (nav) => nav && !nav.invalid && nav.dots != null;
function navCaptures(nav, s, limit, drift) {
  // NATOPS 20.5.1.1.1 d: armed, the system flies heading select until the capture; on the FMS
  // the FMC determines the capture point, otherwise it is an all angle adaptive capture.
  // A VOR or the FMS captures at CAPTURE_AT dots, or sooner where the turn needs more room
  // (ESTIMATE: the lead turn, in miles off the leg); a leg begun at the aircraft (a direct-to)
  // captures at once.
  if (!nav.loc && Math.abs(nav.dots) <= CAPTURE_AT) return true;
  // A localizer captures as soon as its needle comes off the peg (the avionics trainer).
  if (nav.loc) return Math.abs(nav.dots) <= CAPTURE_DOTS;
  if (Math.abs(nav.dots) > (nav.fms ? 1.99 : CAPTURE_DOTS)) return false;
  const off = Math.abs(nav.xtk);
  if (off < 0.05) return true;
  // Toward the course: the track turned from it the way the needle lies.
  const cut = angleDiff(nav.hdg + drift, nav.crs);
  if (Math.sign(cut) !== Math.sign(nav.xtk)) return false;
  // The lead: the turn's radius at the bank limit, plus the roll into it.
  const v = tasOf(s.ias, s.alt);
  const r = (v * v) / (11.26 * Math.tan(limit * Math.PI / 180)) / 6076;
  const c = Math.min(Math.abs(cut), 90) * Math.PI / 180;
  return off <= r * (1 - Math.cos(c)) + (v / 3600) * ROLL_IN * Math.sin(c);
}
// The deviation steered on: dots, scaled down inside NEAR so it reads as it would at NEAR.
// Within OVERHEAD of the station (over a localizer's antenna, or a VOR's cone) the needle swings
// side to side, and the course is held without it (ESTIMATE).
const OVERHEAD = 1; // NM
const steerDots = (nav) => {
  // The FMS's leg is steered on the miles off it.
  if (nav.fms) return nav.xtk;
  if (nav.range != null && nav.range < OVERHEAD) return 0;
  const near = nav.loc ? NEAR.LOC : NEAR.VOR;
  return nav.range != null && nav.range < near ? nav.dots * Math.max(nav.range, 0.2) / near : nav.dots;
};
const courseHdg = (nav, trim, drift, rate = 0) => nav.crs + trim - drift
  + clamp((steerDots(nav) + rate * DOT_LEAD) * (nav.fms ? XTK_HDG : nav.loc ? DOT_HDG.LOC : DOT_HDG.VOR), [-INTERCEPT, INTERCEPT]);
// The drift angle from where the aircraft went over the last step, smoothed (ESTIMATE: 2 s).
const DRIFT_LAG = 2;
function withDrift(st, s, dt) {
  const last = st.last;
  let drift = st.drift || 0;
  if (last && dt > 0) {
    const dx = s.x - last.x;
    const dy = s.y - last.y;
    if (Math.hypot(dx, dy) > 1e-7) drift += (angleDiff(Math.atan2(dx, dy) * (180 / Math.PI), s.hdg) - drift) * Math.min(1, dt / DRIFT_LAG);
  }
  // The groundspeed too, for the glidepath's rate.
  let gsKt = st.gsKt || tasOf(s.ias, s.alt);
  if (last && dt > 0) gsKt += ((Math.hypot(s.x - last.x, s.y - last.y) / dt) * 3600 - gsKt) * Math.min(1, dt / DRIFT_LAG);
  return { ...st, drift, gsKt, last: { x: s.x, y: s.y } };
}

// The aircraft slewed while paused (`patch`: x, y, hdg, alt, ias): what is worked out from its last
// step is forgotten, or the jump would read as a huge groundspeed and needle rate, or as crossing
// the glidepath. ALT holds the new altitude; the modes with a bug still fly to it.
export function fgsSlew(st, patch) {
  return {
    ...st,
    last: null, drift: 0, gsKt: null, lastGsFt: null,
    nav: st.nav && { ...st.nav, lastDots: null, rate: 0 },
    ref: patch.alt != null && st.vert === 'ALT' ? { ...st.ref, alt: patch.alt } : st.ref,
  };
}

export function fgsStep(st, s, bugs, single, dt = 0) {
  if (!st.fd) return st.cmd ? { ...st, cmd: null } : st;
  let n = dt > 0 ? withDrift(st, s, dt) : st;
  if (n.ap && autoDisengages(s)) n = { ...n, ap: false, apOff: s.t, apAuto: true };
  const pre = bugs.alt;
  const nav = bugs.nav || null;
  const v = bugs.vnav || null;
  // NAV or APPR: dropped if the source or its frequency changed; captured when the needle comes in.
  if (n.nav) {
    if (nav && n.nav.key !== nav.key) n = navOff(n, s);
    else if (!n.nav.cap && usableNav(nav) && navCaptures(nav, s, n.half ? BANK_LIMIT / 2 : BANK_LIMIT, n.drift || 0)) {
      n = { ...setLat(n, 'NAV', s), nav: { ...n.nav, cap: true, since: s.t } };
      // A front course localizer under APPR arms the glideslope (§20.5.1.1.1 g).
      if (n.nav.kind === 'APPR' && nav.loc && !nav.bc && nav.gs !== undefined) n = { ...n, gsArm: true };
    }
    if (n.nav && usableNav(nav) && dt > 0) {
      // How fast the needle moves, smoothed.
      // A new leg of the FMS's is a new needle: its jump is no rate.
      const sameLeg = !nav.fms || n.nav.leg === nav.ident;
      const last = sameLeg ? n.nav.lastDots : null;
      const now = steerDots(nav);
      const raw = last == null ? 0 : (now - last) / dt;
      const rate = sameLeg ? (n.nav.rate || 0) + (raw - (n.nav.rate || 0)) * Math.min(1, dt / DOT_RATE_LAG) : 0;
      n = { ...n, nav: { ...n.nav, lastDots: now, rate, leg: nav.ident } };
    }
    if (n.nav && n.nav.cap && usableNav(nav) && Math.abs(nav.dots) < 1) {
      const wind = clamp(n.nav.wind + steerDots(nav) * DOT_TRIM * dt, [-TRIM_MOST, TRIM_MOST]);
      n = { ...n, nav: { ...n.nav, wind } };
    }
  }
  const gsFt = nav && nav.gsFt != null ? nav.gsFt : null;
  // APPR on the FMS arms its glidepath once the approach's final is the active leg.
  if (n.nav && n.nav.kind === 'APPR' && n.nav.cap && nav && nav.fms && gsFt != null && !n.gsArm && n.vert !== 'GS') n = { ...n, gsArm: true };
  if (n.gsArm && gsFt == null && nav && nav.fms) n = { ...n, gsArm: false };
  if (n.gsArm && gsFt != null && (Math.abs(gsFt) <= GS_CAPTURE_FT || (n.lastGsFt != null && Math.sign(gsFt) !== Math.sign(n.lastGsFt)))) {
    // Glideslope capture takes the vertical mode and clears VNAV (§20.5.1.3.20 item 3).
    n = { ...setVert(n, 'GS', s), gsArm: false, vnav: nav.fms ? n.vnav : false, gsTrim: 0 };
  }
  n = { ...n, lastGsFt: gsFt };
  if (n.vert === 'GS' && gsFt != null && dt > 0) n = { ...n, gsTrim: clamp((n.gsTrim || 0) + gsFt * GS_TRIM * dt, [-GS_TRIM_MOST, GS_TRIM_MOST]) };
  // The VNAV path: captured from under it with the preselect below, then flown down to the
  // FMS's altitude or the preselect, whichever comes first.
  if (pathArmed(n, nav, v) && pre != null && pre < s.alt - CAPTURE_NEAR && v.alt < s.alt - CAPTURE_NEAR
    && v.dev >= -PATH_CAPTURE_FT && v.dev <= PATH_ABOVE_FT) n = setVert(n, 'PATH', s, { altv: null });
  if (n.vert === 'PATH' && (!vnavOn(n, nav) || !v)) n = pitchMode(n, s);
  const level = levelAt(n, s, pre, nav, v);
  if (armed(n, s, level.alt) && captures(s, level.alt)) n = setVert(n, 'ALTS CAP', s, { capVs: Math.abs(s.vs), altv: level.v ? level.alt : null });
  if (!['ALTS', 'ALTS CAP'].includes(n.vert) && n.ref.altv != null) n = { ...n, ref: { ...n.ref, altv: null } };
  const held = n.ref.altv != null ? n.ref.altv : pre;
  if (n.vert === 'ALTS CAP' && Math.abs(held - s.alt) < TRACKED && Math.abs(s.vs) < 100) n = setVert(n, 'ALTS', s);

  const limit = n.half ? BANK_LIMIT / 2 : BANK_LIMIT;
  let bank = 0;
  if (n.lat === 'ROLL') bank = clamp(n.ref.bank, [-limit, limit]);
  else if (n.lat === 'HDG') bank = clamp(angleDiff(bugs.hdg, s.hdg) * HDG_GAIN, [-limit, limit]);
  else if (n.lat === 'NAV' && usableNav(nav)) bank = clamp((nav.bank || 0) + angleDiff(courseHdg(nav, n.nav.wind, n.drift || 0, n.nav.rate || 0), nav.hdg) * HDG_GAIN, [-limit, limit]);

  let nose = s.nose;
  if (n.vert === 'PTCH') nose = n.ref.pitch;
  else if (n.vert === 'VS') nose = vsNose(s, n.ref.vs, single);
  else if (n.vert === 'FLC') {
    // Pitch for the airspeed, but never away from the preselected altitude (item 3c: it takes into
    // account the need to climb or descend to it): with power to climb and the altitude below, it
    // holds level and the speed builds.
    nose = holdNose(s, s.torque, bugs.spd, single);
    const way = pre == null ? 0 : Math.sign(pre - s.alt);
    if (way > 0) nose = Math.max(nose, vsNose(s, 0, single));
    if (way < 0) nose = Math.min(nose, vsNose(s, 0, single));
  }
  else if (n.vert === 'ALT') nose = holdAlt(s, n.ref.alt, single, HOLD_RATE);
  else if (n.vert === 'ALTS CAP') nose = holdAlt(s, held, single, Math.max(HOLD_RATE, n.ref.capVs || 0));
  else if (n.vert === 'ALTS') nose = holdAlt(s, held, single, HOLD_RATE);
  // Down the VNAV path: its rate at the groundspeed, and a correction a foot off it.
  else if (n.vert === 'PATH') nose = vsNose(s, v.fpm - clamp(v.dev * GS_FT_GAIN, [-700, 700]), single);
  else if (n.vert === 'GA') nose = GA_PITCH;
  else if (n.vert === 'GS') {
    // Down the glidepath: its rate at the groundspeed, a correction a foot off it, and the trim.
    const path = -(n.gsKt || tasOf(s.ias, s.alt)) * 101.27 * Math.tan(((nav && nav.gsDeg) || 3) * Math.PI / 180);
    nose = vsNose(s, path + clamp((gsFt || 0) * GS_FT_GAIN, [-700, 700]) + (n.gsTrim || 0), single);
  }
  const cmd = { bank, nose: clamp(nose, LIMITS.nose) };
  const from = n.bars || { bank: s.bank, nose: s.nose };
  const bars = { bank: toward(from.bank, cmd.bank, RATES.bank * dt), nose: toward(from.nose, cmd.nose, RATES.nose * dt) };
  return { ...n, cmd, bars };
}

// What the PFD's mode band shows (Fig. 20.5-2): the active modes green on the top line, flashing
// for their first five seconds; the armed ones white under them; AP or YD between, green engaged
// and flashing red (AP) or yellow (YD) for two seconds after a disengage; the couple arrow under
// it, white. `bugs` as fgsStep's.
export function fgsRead(st, s, bugs) {
  const pre = bugs.alt;
  const nav = bugs.nav || null;
  // A flashing field is marked `flash` and flashed by the display, not by the flying clock, so
  // it never stays blank while the clock is stopped.
  const fresh = (since, long) => s.t - since < (long ? NAV_FLASH : FLASH);
  const latText = () => (st.lat === 'NAV' && st.nav ? navLabel(nav, st.nav.kind) : st.lat);
  // The armed fields, white; a capture inhibited by invalid data (or VNAV with no FMS) yellow,
  // lined through (§20.5.1.3.9 item 3, §20.5.1.3.20 item 4).
  const latArmed = st.fd && st.nav && !st.nav.cap ? { text: navLabel(nav, st.nav.kind), bad: !usableNav(nav) } : null;
  const v = bugs.vnav || null;
  const vn = vnavOn(st, nav);
  const V = vn ? 'V' : '';
  const level = levelAt(st, s, pre, nav, v);
  const vertArmed = [];
  if (st.fd && armed(st, s, level.alt)) vertArmed.push({ text: level.v ? 'ALTV' : 'ALTS' });
  if (st.fd && pathArmed(st, nav, v)) vertArmed.push({ text: 'PATH' });
  if (st.fd && st.gsArm) vertArmed.push({ text: nav && nav.fms ? 'GP' : 'GS', bad: !nav || nav.gs == null });
  if (st.fd && st.vnav && !vn) vertArmed.push({ text: 'VNAV', bad: true });
  const vertText = () => {
    if (st.vert === 'VS') return { text: `${V}VS ${st.ref.vs >= 0 ? '↑' : '↓'}`, value: String(Math.abs(st.ref.vs)) };
    if (st.vert === 'FLC') return { text: `${V}FLC`, value: String(bugs.spd) };
    if (st.vert === 'GS') return { text: nav && nav.fms ? `${V}GP` : 'GS' };
    if (st.vert === 'PATH') return { text: 'VPATH' };
    if (st.vert === 'GA') return { text: 'GA' };
    if (st.ref.altv != null && st.vert.startsWith('ALTS')) return { text: st.vert.replace('ALTS', 'VALTV') };
    return { text: V + st.vert };
  };
  let apText = null;
  if (st.ap) apText = { text: 'AP', color: 'green' };
  else if (st.apOff != null && (st.apAuto || s.t - st.apOff < DISENGAGE_FLASH)) apText = { text: 'AP', color: 'red', flash: true };
  else if (st.yd) apText = { text: 'YD', color: 'green' };
  else if (st.ydOff != null && s.t - st.ydOff < DISENGAGE_FLASH) apText = { text: 'YD', color: 'yellow', flash: true };
  return {
    lat: st.fd && st.lat ? { text: latText(), flash: fresh(st.since.lat, st.lat === 'NAV') } : null,
    vert: st.fd && st.vert ? { ...vertText(), flash: fresh(st.since.vert, st.vert === 'GS') } : null,
    latArmed,
    armed: vertArmed,
    ap: apText,
    arrow: st.fd || st.ap || st.yd ? (st.cpl === 'L' ? '←' : '→') : null,
    half: st.fd && st.half,
    bars: st.fd ? st.bars : null,
  };
}
