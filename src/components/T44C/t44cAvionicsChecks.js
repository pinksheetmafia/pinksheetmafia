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

// Both test patterns, six lines then five, are one pass of the test (bi/Pfd.js RadarTest).
export const RADAR_TEST_SECONDS = 12;

const WHO = { pilot: 'Pilot\'s PFD', copilot: 'Copilot\'s PFD' };

// Before Takeoff 6's radar test as the FTI lists it, up to the test running: what is not yet so.
export function radarSetUp(st) {
  for (const side of ['pilot', 'copilot']) {
    const av = st.av[side];
    if (av.format === 'rose') return { at: side, text: `${WHO[side]}: arc format (R1)` };
    if (!av.rdr) return { at: side, text: `${WHO[side]}: select RDR (R2)` };
  }
  const r = st.av.pilot.radar;
  if (!r.stab) return { at: 'pilot', text: 'RADAR menu: STAB ON' };
  if (r.gain !== 0) return { at: 'pilot', text: 'RADAR menu: GAIN NORM' };
  if (r.sec) return { at: 'pilot', text: 'RADAR menu: SEC SCAN OFF' };
  if (r.target) return { at: 'pilot', text: 'RADAR menu: TARGET OFF' };
  if (r.mode !== 'TEST') return { at: 'pilot', text: 'RADAR menu: select TEST' };
  return null;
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

const on = (at, text) => ({ at, text });

export const LIVE_CHECKS = {
  'Autopilot engaged': (st) => (st.fgs.ap ? null : on('fgp', 'Press AP')),
  'Disconnect bar down': (st) => (st.fgs.disc && !st.fgs.ap ? null : on('fgp', 'YD/AP DISC bar down')),
  'Flight directors off': (st) => {
    if (st.fgs.fd) return on('fgp', 'Press the pilot\'s FD');
    return st.fd2 ? on('fgp', 'Press the copilot\'s FD') : null;
  },
  'Radar test': (st) => {
    if (!st.marks.radar) return radarSetUp(st) || on('pilot', 'Watch both patterns, 6 and 5');
    return st.av.pilot.radar.mode === 'STBY' ? null : on('pilot', 'RADAR menu: back to STBY');
  },
  'Minimums set': (st) => {
    if (!st.av.pilot.refs.BARO.on) return on('pilot', 'Pilot\'s PFD: REFS, BARO MIN on');
    return st.av.copilot.refs.RA.on ? null : on('copilot', 'Copilot\'s PFD: REFS, RA MIN on');
  },
  'FGP set': (st) => {
    const t = st.marks.turned || {};
    if (!t.spd) return on('fgp', 'Set SPEED');
    if (!t.alt) return on('fgp', 'Set ALT');
    return t.hdg ? null : on('fgp', 'Set HDG');
  },
  'PFD sources set': (st) => (st.marks.sources ? null : on('pilot', 'NAV/BRG: pick the NAV source and bearing pointers')),
  'FMS set': (st) => {
    const text = fmsMissing(st.fms);
    return text ? on('cdu', text) : null;
  },
};

export const LIVE_NAMES = Object.keys(LIVE_CHECKS);

// A set's rows as the page drills them with the live displays: a row with `live` is answered by
// its pieces (`pieces`, in order with `inOrder`; with `keepControl` the step's own control too).
export const withLive = (rows) => rows.map((r) => (r.live
  ? { ...r, watch: r.live.pieces, watchOnly: !r.live.keepControl, inOrder: !!r.live.inOrder, sequence: undefined, last: undefined }
  : r));
