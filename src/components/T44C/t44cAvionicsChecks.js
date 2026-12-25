// What a checklist step asks of the cockpit poster's live displays (T44C/t44cAvionicsStore.js): a
// step's `live` pieces (t44cNormals.js) are answered by the state of the displays, not by a click
// on the poster. Each check says what is still missing, in a few words, or null once it is met;
// `at` is the display it is worked on. Pure: read by the page and by the tests.
//
// The store keeps what a check cannot read off the state alone (`st.marks`: the radar test seen
// through, the knobs turned), from when the step opened.
// The working areas' pilot waypoints, by name (bi/pilotWpts.js; not imported, so a page that
// only reads the checks' names does not carry the FMS's data base).
const AREA_WPT = /^(CRP\d\d|CHET\d|[NS]FOX\d)$/;

// The test's second pattern starts to sweep this long after the test begins: the first scan's
// six seconds and the two the screen is blank before a sweep (bi/Pfd.js RadarTest, style.css
// `bi-rdr-sweep`).
export const RADAR_TEST_SECONDS = 8;

// Before Takeoff 6's radar test as the FTI lists it, up to the test running: the poster's target
// for what is not yet so. Only the pilot's PFD is insisted on.
export function radarSetUp(st) {
  const av = st.av.pilot;
  if (av.format === 'rose' || !av.rdr) return 'PFD Display';
  const r = av.radar;
  if (!r.stab || r.gain !== 0 || r.sec || r.target) return 'DCP Radar';
  return r.mode === 'TEST' ? null : 'Menu Advance Knob';
}

// The FMS before takeoff, the first thing missing as the shortest message the CDU can show.
export function fmsMissing(fms) {
  if (fms.db !== 'ok') return 'CURRENT DB MISSING';
  if (!fms.posSet) return 'POS INIT MISSING';
  const legs = fms.act.legs || [];
  if (legs.length < 2 || fms.mod) return 'FPLN MISSING';
  if (fms.perf.fuel == null) return 'FUEL MISSING';
  if (fms.seq !== 'INHIBIT') return 'INHIBIT MISSING';
  // A working area's route is flown from the Corpus Christi VORTAC: CRP is the FROM waypoint,
  // the cyan one at the top of LEGS.
  const area = legs.some((g) => g.id && AREA_WPT.test(g.id));
  if (area && legs[0].id !== 'CRP') return 'CRP MISSING';
  return null;
}

// A check answers null once met, or what Hint is to show: `spot`, the poster's target to ring
// (by a name it answers to), or for the FMS `text`, the message for the CDU. Only the pilot's
// side is insisted on; the copilot's is the student's to do or not.
const ring = (spot) => ({ spot });

export const LIVE_CHECKS = {
  'Autopilot engaged': (st) => (st.fgs.ap ? null : ring('Autopilot/Yaw Damp')),
  'Disconnect bar down': (st) => (st.fgs.disc && !st.fgs.ap ? null : ring('AP Disconnect Bar')),
  'Flight directors off': (st) => (st.fgs.fd ? ring('FD Button') : null),
  // Done the moment the second pattern starts to sweep.
  'Radar test': (st) => (st.marks.radar ? null : ring(radarSetUp(st) || 'PFD Display')),
  // BARO MIN is on as the aircraft is found, so the step asks that REFS was worked.
  'Minimums set': (st) => (st.marks.refs && st.av.pilot.refs.BARO.on ? null : ring('Minimums')),
  'FGP set': (st) => {
    const t = st.marks.turned || {};
    if (!t.spd) return ring('SPEED Knob');
    if (!t.alt) return ring('ALT Knob');
    return t.hdg ? null : ring('HDG Knob');
  },
  'PFD sources set': (st) => (st.marks.sources ? null : ring('PFD Display')),
  'FMS set': (st) => {
    const text = fmsMissing(st.fms);
    return text ? { at: 'cdu', text } : null;
  },
};

export const LIVE_NAMES = Object.keys(LIVE_CHECKS);

// A set's rows as the page drills them with the live displays: a row with `live` is answered by
// its pieces (`pieces`, in order with `inOrder`; with `keepControl` the step's own control too).
export const withLive = (rows) => rows.map((r) => (r.live
  ? { ...r, watch: r.live.pieces, watchOnly: !r.live.keepControl, inOrder: !!r.live.inOrder, sequence: undefined, last: undefined }
  : r));
