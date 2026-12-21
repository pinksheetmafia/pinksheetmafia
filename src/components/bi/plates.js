// The approaches on the BI page: each one a published procedure, from its FAA plate (d-TPP),
// never made up (every approach needs a plate). Navaid approaches only, no
// RNAV, RNP or GPS. The routes are the FAA's coded data (navdata.js, from the CIFP,
// tools/cifp-extract.py), named here by procedure (`proc: 'KCRP I13'`); where the CIFP codes none
// (NAS Corpus Christi, a military field, and the few civil ones it leaves out) they are typed
// from the plate in the same legs (`proc: { transitions, final, missed }`; ARINC 424 path
// terminators). What the CIFP never carries is the plate's: the title, the amendment, and the
// Category B minimums (the T-44 is a Category B aircraft: P-561 §411), straight-in where the
// plate gives them, else circling. approachModel.test.js checks the plates against the CIFP.
//
// Not for navigation: training only, and out of date after the cycle.

// The magnetic variation of CRP's frame, the navigation page's (the CIFP's E0029 on the fixes
// round Corpus Christi).
export const MAGVAR = 2.9;

// The d-TPP and CIFP cycle the plates and the data are from.
export const CYCLE = { id: '2612', from: '26 NOV 2026', to: '24 DEC 2026' };

// What the CIFP lacks that a plate gives. NAS Corpus Christi's localizer I-NGP is not in it: the
// plate's frequency, course and glideslope; the antenna 0.17 NM past the far end (the site's), the
// width 5° (P-561's 1.25° a dot). Its DME is the CIFP's (INGP).
export const HAND = {
  navaids: {},
  // Points the plates name only by a radial (or course) and DME.
  fixes: {
    'I-CLL 1.4': { navaid: 'ICLL', radial: 165.9, dme: 1.4 }, // KCLL LOC 35 MAP
    'MFE 0.6': { navaid: 'MFE', radial: 314, dme: 0.6 }, // KMFE VOR 14 MAP
    'MFE 12': { navaid: 'MFE', radial: 125, dme: 12 }, // KMFE VOR 32 IF
    'MFE 0.6 SE': { navaid: 'MFE', radial: 125, dme: 0.6 }, // KMFE VOR 32 MAP
    'NGP 9.4': { navaid: 'NGP', radial: 111, dme: 9.4 }, // KNGP TACAN X 31L
  },
  localizers: {
    'KNGP INGP': {
      airport: 'KNGP', ident: 'I-NGP', freq: '111.30', runway: '13R', crs: 132, width: 5, beyond: 0.17,
      // GS 3.00°, TCH 47. "GS unusable beyond 6° left of course."
      gs: { angle: 3, tch: 47, unusableLeft: 6 },
    },
  },
};

// NAS Corpus Christi, ILS Z or LOC Z RWY 13R, Amdt 1 28NOV24 (00098IZLZ13R.PDF).
const KNGP_ILSZ_13R_ROUTES = {
  transitions: {
    // IAF Corpus Christi (CRP), 2000; R-159, 1600 (5.8) to TYLLR.
    CRP: [
      { pt: 'IF', fix: 'CRP', desc: 'V  A', altDesc: '+', alt1: 2000 },
      { pt: 'CF', fix: 'TYLLR', navaid: 'CRP', crs: 159, dist: 5.8, altDesc: '+', alt1: 1600 },
    ],
    // IAF RYNOL (NGP 10, on R-041): the NGP 10 DME arc, 1600, to TYLLR (R-314).
    RYNOL: [
      { pt: 'IF', fix: 'RYNOL', desc: 'E  A', altDesc: '+', alt1: 1600 },
      { pt: 'AF', fix: 'TYLLR', navaid: 'NGP', turn: 'L', rho: 10, theta: 314, altDesc: '+', alt1: 1600 },
    ],
  },
  // TYLLR (IF) to GEMJO, 132° (4.3), 1600; GEMJO the FAF, glideslope intercept 1600.
  final: (map) => [
    { pt: 'IF', fix: 'TYLLR', desc: 'E  B', altDesc: '+', alt1: 1600 },
    { pt: 'CF', fix: 'GEMJO', desc: 'E  F', navaid: 'I-NGP', crs: 132, dist: 4.3, altDesc: '+', alt1: 1600 },
    map,
  ],
  // "Climb to 500 hdg 132°, then climbing left turn to 1600 and intercept NGP TACAN R-111 to
  // HAULS and hold. Continue climb-in-hold to 1600." HAULS (NGP 12): inbound 291°, right turns,
  // out to NGP 16.
  missed: [
    { pt: 'CA', crs: 132, altDesc: '+', alt1: 500 },
    { pt: 'CF', fix: 'HAULS', navaid: 'NGP', crs: 111, turn: 'L', altDesc: '+', alt1: 1600 },
    { pt: 'HM', fix: 'HAULS', crs: 291, turn: 'R', dist: 4, altDesc: '+', alt1: 1600 },
  ],
};
const routes = (r, map) => ({ transitions: r.transitions, final: r.final(map), missed: r.missed });


// The plates whose routes the CIFP codes: the title, the file, the amendment, the runway, and each
// kind's procedure and Category B straight-in minimums (`alt` the DA or MDA, `hat` the height
// above touchdown, `vis` the visibility, statute miles or RVR), read from the plate.
const ils = (proc, alt, hat, vis, rw) => ({ short: `ILS RWY ${rw}`, proc, min: { kind: 'DA', alt, hat, vis } });
const mda = (name, proc, alt, hat, vis, extra = {}) => ({ short: name, proc, min: { kind: 'MDA', alt, hat, vis }, ...extra });
const RVR24 = 'RVR 2400';
const CODED = [
  // Brownsville/South Padre Island Intl.
  { id: 'kbro-ilsloc-13', icao: 'KBRO', title: 'ILS or LOC RWY 13', plate: '00061IL13.PDF', amdt: 'Orig-B 20JUN19', runway: '13',
    kinds: { ILS: ils('KBRO I13', 269, 250, RVR24, '13'), LOC: mda('LOC RWY 13', 'KBRO L13', 480, 461, RVR24) } },
  { id: 'kbro-locbc-31', icao: 'KBRO', title: 'LOC BC RWY 31', plate: '00061LBC31.PDF', amdt: 'Orig 15SEP16', runway: '31',
    kinds: { BC: mda('LOC BC RWY 31', 'KBRO B31', 480, 460, '1') } },
  // Easterwood Fld.
  { id: 'kcll-locbc-17', icao: 'KCLL', title: 'LOC BC RWY 17', plate: '00928LBC17.PDF', amdt: 'Amdt 8A 28FEB19', runway: '17',
    kinds: { BC: mda('LOC BC RWY 17', 'KCLL B17', 940, 619, '1') } },
  { id: 'kcll-vor-29', icao: 'KCLL', title: 'VOR RWY 29', plate: '00928V29.PDF', amdt: 'Amdt 14A 28FEB19', runway: '29',
    kinds: { VOR: mda('VOR RWY 29', 'KCLL S29', 800, 486, '1') } },
  { id: 'kcll-vortac-11', icao: 'KCLL', title: 'VOR or TACAN RWY 11', plate: '00928VT11.PDF', amdt: 'Amdt 19F 15JUN23', runway: '11',
    kinds: { VOR: mda('VOR RWY 11', 'KCLL S11', 740, 421, '1'), TACAN: mda('TACAN RWY 11', 'KCLL S11', 740, 421, '1', { tacan: true }) } },
  // Corpus Christi Intl.
  { id: 'kcrp-ilsloc-13', icao: 'KCRP', title: 'ILS or LOC RWY 13', plate: '05032IL13.PDF', amdt: 'Amdt 28B 02NOV23', runway: '13',
    kinds: { ILS: ils('KCRP I13', 246, 200, RVR24, '13'), LOC: mda('LOC RWY 13', 'KCRP L13', 400, 354, RVR24) } },
  { id: 'kcrp-ilsloc-36', icao: 'KCRP', title: 'ILS or LOC RWY 36', plate: '05032IL36.PDF', amdt: 'Amdt 14B 02NOV23', runway: '36',
    kinds: { ILS: ils('KCRP I36', 240, 200, RVR24, '36'), LOC: mda('LOC RWY 36', 'KCRP L36', 340, 300, RVR24) } },
  { id: 'kcrp-loc-31', icao: 'KCRP', title: 'LOC RWY 31', plate: '05032L31.PDF', amdt: 'Amdt 9A 02NOV23', runway: '31',
    kinds: { LOC: mda('LOC RWY 31', 'KCRP L31', 400, 357, '½') } },
  { id: 'kcrp-vortac-18', icao: 'KCRP', title: 'VOR or TACAN RWY 18', plate: '05032VT18.PDF', amdt: 'Amdt 29 02NOV23', runway: '18',
    kinds: { VOR: mda('VOR RWY 18', 'KCRP S18', 680, 638, '1'), TACAN: mda('TACAN RWY 18', 'KCRP S18', 680, 638, '1', { tacan: true }) } },
  // Valley Intl (Harlingen). The two SA CAT I and II ILS plates need a special authorization and are left out.
  { id: 'khrl-ilsloc-18r', icao: 'KHRL', title: 'ILS or LOC RWY 18R', plate: '00827IL18R.PDF', amdt: 'Amdt 1 11JUL24', runway: '18R',
    kinds: { ILS: ils('KHRL I18R', 235, 200, RVR24, '18R'), LOC: mda('LOC RWY 18R', 'KHRL L18R', 400, 365, RVR24) } },
  { id: 'khrl-ilsloc-36l', icao: 'KHRL', title: 'ILS or LOC RWY 36L', plate: '00827IL36L.PDF', amdt: 'Orig-A 03OCT24', runway: '36L',
    kinds: { ILS: ils('KHRL I36L', 236, 200, RVR24, '36L'), LOC: mda('LOC RWY 36L', 'KHRL L36L', 500, 464, RVR24) } },
  { id: 'khrl-vor-18l', icao: 'KHRL', title: 'VOR RWY 18L', plate: '00827V18L.PDF', amdt: 'Amdt 2 11JUL24', runway: '18L',
    kinds: { VOR: mda('VOR RWY 18L', 'KHRL S18L', 480, 446, '1') } },
  { id: 'khrl-vor-18r', icao: 'KHRL', title: 'VOR RWY 18R', plate: '00827V18R.PDF', amdt: 'Amdt 1 11JUL24', runway: '18R',
    kinds: { VOR: mda('VOR RWY 18R', 'KHRL S18R', 440, 405, RVR24) } },
  { id: 'khrl-vor-36l', icao: 'KHRL', title: 'VOR RWY 36L', plate: '00827V36L.PDF', amdt: 'Amdt 1 11JUL24', runway: '36L',
    kinds: { VOR: mda('VOR RWY 36L', 'KHRL S36L', 460, 424, '1') } },
  { id: 'khrl-vory-31', icao: 'KHRL', title: 'VOR Y or TACAN RWY 31', plate: '00827VYT31.PDF', amdt: 'Amdt 2 11JUL24', runway: '31',
    kinds: { VOR: mda('VOR Y RWY 31', 'KHRL S31-Y', 1000, 964, '1'), TACAN: mda('TACAN RWY 31', 'KHRL S31-Y', 1000, 964, '1', { tacan: true }) } },
  { id: 'khrl-vorz-31', icao: 'KHRL', title: 'VOR Z RWY 31', plate: '00827VZ31.PDF', amdt: 'Amdt 2 11JUL24', runway: '31',
    kinds: { VOR: mda('VOR Z RWY 31', 'KHRL S31-Z', 420, 384, '½') } },
  // McAllen Intl (the basic minimums, not the stepdown fix's).
  { id: 'kmfe-ilsloc-14', icao: 'KMFE', title: 'ILS or LOC RWY 14', plate: '00985IL14.PDF', amdt: 'Amdt 9B 14JUL22', runway: '14',
    kinds: { ILS: ils('KMFE I14', 307, 200, '½', '14'), LOC: mda('LOC RWY 14', 'KMFE L14', 620, 513, '½') } },
  { id: 'kmfe-ilsloc-32', icao: 'KMFE', title: 'ILS or LOC RWY 32', plate: '00985IL32.PDF', amdt: 'Amdt 1 10DEC15', runway: '32',
    kinds: { ILS: ils('KMFE I32', 302, 200, '¾', '32'), LOC: mda('LOC RWY 32', 'KMFE L32', 560, 458, '1') } },
  // Victoria Rgnl.
  { id: 'kvct-ilsloc-13', icao: 'KVCT', title: 'ILS or LOC RWY 13', plate: '00438IL13.PDF', amdt: 'Orig-B 07AUG25', runway: '13',
    kinds: { ILS: ils('KVCT I13', 315, 200, '½', '13'), LOC: mda('LOC RWY 13', 'KVCT L13', 440, 325, '½') } },
  { id: 'kvct-vor-13', icao: 'KVCT', title: 'VOR RWY 13', plate: '00438V13.PDF', amdt: 'Orig-B 29OCT26', runway: '13',
    kinds: { VOR: mda('VOR RWY 13', 'KVCT S13', 640, 525, '½') } },
  { id: 'kvct-vor-31', icao: 'KVCT', title: 'VOR RWY 31', plate: '00438V31.PDF', amdt: 'Amdt 1 29OCT26', runway: '31',
    kinds: { VOR: mda('VOR RWY 31', 'KVCT S31', 540, 434, '1') } },
];


// The plates the CIFP leaves out, typed from the plate: Easterwood's ILS 35 and McAllen's two
// VORs (civil), and NAS Corpus Christi's (military, none coded). Fixes are the CIFP's enroute
// waypoints (tools/cifp-extract.py EXTRA_FIXES) or HAND.fixes. The HI-TACAN W 31L and X 13R are
// Categories C to E only and are left out.
const IF = (fix, alt, desc = 'E  B') => ({ pt: 'IF', fix, desc, altDesc: '+', alt1: alt });
const cf = (fix, navaid, crs, alt, desc) => ({ pt: 'CF', fix, navaid, crs, ...(desc ? { desc } : {}), ...(alt ? { altDesc: '+', alt1: alt } : {}) });
const faf = (fix, navaid, crs, alt) => cf(fix, navaid, crs, alt, 'E  F');
const mapAt = (fix, navaid, crs) => cf(fix, navaid, crs, null, 'EY M');
const arc = (fix, navaid, turn, rho, theta, alt) => ({ pt: 'AF', fix, navaid, turn, rho, theta, altDesc: '+', alt1: alt });
const hold = (pt, fix, crs, turn, alt, dist = 1, time = true) => ({ pt, fix, crs, turn, dist, ...(time ? { time } : {}), altDesc: '+', alt1: alt });
const pturn = (fix, navaid, barb, turn, alt) => ({ pt: 'PI', fix, navaid, crs: barb, turn, altDesc: '+', alt1: alt });
// NAS Corpus Christi's TACAN missed approach: "Climb to 1600 direct NGP TACAN and turn left/right
// to intercept R-041 to RYNOL and hold." RYNOL (NGP 10): inbound 221°, right turns, to NGP 14.
const toRynol = (turn) => [
  { pt: 'DF', fix: 'NGP', altDesc: '+', alt1: 1600 },
  { ...cf('RYNOL', 'NGP', 41, 1600), turn },
  hold('HM', 'RYNOL', 221, 'R', 1600, 4, false),
];
const TYPED = [
  // Easterwood Fld, ILS or LOC RWY 35, Amdt 15 14MAY26 (00928IL35.PDF). IAFs OSUME (CLL 15 arc,
  // 2000 NoPT, to JERBA), COUTH (2000 NoPT, 292° hdg (4.4) and 346° (2.6) to JERBA) and ROWDY
  // (the LOM; procedure turn 166° out, 211°/031°, within 15 NM). JERBA (I-CLL 13.9) the IF,
  // ROWDY (I-CLL 6.5) the FAF, 2000. Missed: "Climb to 2500 on I-CLL north course to DERRS
  // INT/I-CLL 11.5 DME and hold": inbound 166°, right turns.
  ...(() => {
    const r = (map) => ({
      transitions: {
        OSUME: [IF('OSUME', 2000, 'E  A'), arc('JERBA', 'CLL', 'L', 15, 150.1, 2000)],
        COUTH: [IF('COUTH', 2000, 'E  A'), { pt: 'VI', crs: 292 }, cf('JERBA', 'I-CLL', 346, 2000)],
        ROWDY: [pturn('ROWDY', 'I-CLL', 211, 'L', 2000), cf('ROWDY', 'I-CLL', 346, 2000)],
      },
      final: [IF('JERBA', 2000), faf('ROWDY', 'I-CLL', 346, 2000), map],
      missed: [cf('DERRS', 'I-CLL', 346, 2500), hold('HM', 'DERRS', 166, 'R', 2500)],
    });
    return [{ id: 'kcll-ilsloc-35', icao: 'KCLL', title: 'ILS or LOC RWY 35', plate: '00928IL35.PDF', amdt: 'Amdt 15 14MAY26', runway: '35',
      kinds: {
        ILS: { short: 'ILS RWY 35', min: { kind: 'DA', alt: 511, hat: 200, vis: '½' }, proc: r(mapAt('RW35', 'I-CLL', 346)) },
        LOC: { short: 'LOC RWY 35', min: { kind: 'MDA', alt: 760, hat: 449, vis: '½' }, proc: r(mapAt('I-CLL 1.4', 'I-CLL', 346)) },
      } }];
  })(),
  // McAllen Intl, VOR RWY 14, Amdt 16 10DEC15 (00985V14.PDF). IAF MEKVE (MFE 13 arc, 2000 NoPT,
  // to WOPSI, the IF), then 134° (6.9) to MISSI; IAF MISSI (the LOM, MFE 6.1; procedure turn 314°
  // out, 359°/179°, within 10 NM), the FAF, 2000. MAP MFE 0.6. Missed: "Climb to 1000 then
  // climbing left turn to 2000 direct MFE VOR/DME and hold": inbound 134°, left turns.
  { id: 'kmfe-vor-14', icao: 'KMFE', title: 'VOR RWY 14', plate: '00985V14.PDF', amdt: 'Amdt 16 10DEC15', runway: '14',
    kinds: { VOR: { short: 'VOR RWY 14', min: { kind: 'MDA', alt: 620, hat: 513, vis: '½' }, proc: {
      transitions: {
        MEKVE: [IF('MEKVE', 2000, 'E  A'), arc('WOPSI', 'MFE', 'L', 13, 314.1, 2000)],
        MISSI: [pturn('MISSI', 'MFE', 359, 'L', 2000), cf('MISSI', 'MFE', 134, 2000)],
      },
      final: [IF('WOPSI', 2000), faf('MISSI', 'MFE', 134, 2000), mapAt('MFE 0.6', 'MFE', 134)],
      missed: [{ pt: 'CA', crs: 134, altDesc: '+', alt1: 1000 }, { pt: 'DF', fix: 'MFE', turn: 'L', altDesc: '+', alt1: 2000 }, hold('HM', 'MFE', 134, 'L', 2000)],
    } } } },
  // McAllen Intl, VOR RWY 32, Amdt 2 10DEC15 (00985V32.PDF). IAF ZARAL (MFE 12 arc, 2100 NoPT,
  // to the IF at MFE 12 on R-125), then 305° (5.5) to RABOD; IAF RABOD (MFE 6.5; one-minute
  // hold, inbound 305°, right turns), the FAF, 2100. DIVAN (MFE 2.3) a stepdown to 660; MAP
  // MFE 0.6. Missed: "Climb to 900 then climbing right turn to 2100 direct MFE VOR/DME."
  { id: 'kmfe-vor-32', icao: 'KMFE', title: 'VOR RWY 32', plate: '00985V32.PDF', amdt: 'Amdt 2 10DEC15', runway: '32',
    kinds: { VOR: { short: 'VOR RWY 32', min: { kind: 'MDA', alt: 660, hat: 558, vis: '1' }, proc: {
      transitions: {
        ZARAL: [IF('ZARAL', 2100, 'E  A'), arc('MFE 12', 'MFE', 'R', 12, 125, 2100)],
        RABOD: [hold('HF', 'RABOD', 305, 'R', 2100)],
      },
      final: [IF('MFE 12', 2100), faf('RABOD', 'MFE', 305, 2100), cf('DIVAN', 'MFE', 305, 660, 'E S '), mapAt('MFE 0.6 SE', 'MFE', 305)],
      missed: [{ pt: 'CA', crs: 305, altDesc: '+', alt1: 900 }, { pt: 'DF', fix: 'MFE', turn: 'R', altDesc: '+', alt1: 2100 }],
    } } } },
  // NAS Corpus Christi, ILS Y or RNAV (GPS) RWY 13R, Orig 30NOV23 (00098IYR13R.PDF); the ILS
  // only. IAFs CISAN (222° (7.6), 1600, to TYLLR) and CRP (165° (5.8), 1600). TYLLR to GEMJO as
  // the ILS Z. Missed: "Climb to 600, then climbing left turn to 1600 direct HAULS and hold."
  { id: 'kngp-ilsy-13r', icao: 'KNGP', title: 'ILS Y or RNAV (GPS) RWY 13R', plate: '00098IYR13R.PDF', amdt: 'Orig 30NOV23', runway: '13R',
    loc: 'KNGP INGP',
    kinds: { ILS: { short: 'ILS Y RWY 13R', min: { kind: 'DA', alt: 213, hat: 200, vis: '¾' }, proc: {
      transitions: {
        CISAN: [IF('CISAN', 1600, 'E  A'), { pt: 'TF', fix: 'TYLLR', altDesc: '+', alt1: 1600 }],
        CRP: [IF('CRP', 1600, 'V  A'), { pt: 'TF', fix: 'TYLLR', altDesc: '+', alt1: 1600 }],
      },
      final: [IF('TYLLR', 1600), faf('GEMJO', 'I-NGP', 132, 1600), mapAt('RW13R', 'I-NGP', 132)],
      missed: [{ pt: 'CA', crs: 132, altDesc: '+', alt1: 600 }, { pt: 'DF', fix: 'HAULS', turn: 'L', altDesc: '+', alt1: 1600 }, hold('HM', 'HAULS', 291, 'R', 1600, 4, false)],
    } } } },
  // NAS Corpus Christi, VOR/DME or TACAN Y RWY 13R, Amdt 2 30NOV23 (00098VDTY13R.PDF). IAF CRP,
  // 2000; R-139, JAGTO (CRP 3) 1600, ROAMM (CRP 9.5) the FAF, 1600; MAP ZAMGU (CRP 13.8).
  // Missed: "Climb to 1600 on CRP VORTAC R-138 to VICCC and hold": inbound 318°, right turns, to
  // CRP 25.
  { id: 'kngp-vdty-13r', icao: 'KNGP', title: 'VOR/DME or TACAN Y RWY 13R', plate: '00098VDTY13R.PDF', amdt: 'Amdt 2 30NOV23', runway: '13R',
    kinds: (() => {
      const proc = {
        final: [IF('CRP', 2000, 'V  A'), cf('JAGTO', 'CRP', 139, 1600), faf('ROAMM', 'CRP', 139, 1600), mapAt('ZAMGU', 'CRP', 139)],
        missed: [cf('VICCC', 'CRP', 138, 1600), hold('HM', 'VICCC', 318, 'R', 1600, 4, false)],
      };
      const min = { kind: 'MDA', alt: 420, hat: 407, vis: '¾' };
      return { VOR: { short: 'VOR/DME Y RWY 13R', min, proc }, TACAN: { short: 'TACAN Y RWY 13R', min, proc, tacan: true } };
    })() },
  // NAS Corpus Christi, VOR/DME or TACAN Y RWY 31L, Amdt 2 30NOV23 (00098VDTY31L.PDF). IAF
  // VICCC (CRP 21; hold, inbound 318°, right turns, to CRP 25), the FAF, 1600; MAP ZEVOM
  // (CRP 16.1). Missed: "Climb to 600 hdg 318°, then climbing right turn to 1600 to intercept CRP
  // VORTAC R-138 to VICCC and hold."
  { id: 'kngp-vdty-31l', icao: 'KNGP', title: 'VOR/DME or TACAN Y RWY 31L', plate: '00098VDTY31L.PDF', amdt: 'Amdt 2 30NOV23', runway: '31L',
    kinds: (() => {
      const proc = {
        transitions: { VICCC: [hold('HF', 'VICCC', 318, 'R', 1600, 4, false)] },
        final: [IF('VICCC', 1600, 'E  F'), mapAt('ZEVOM', 'CRP', 318)],
        missed: [{ pt: 'CA', crs: 318, altDesc: '+', alt1: 600 }, { ...cf('VICCC', 'CRP', 138, 1600), turn: 'R' }, hold('HM', 'VICCC', 318, 'R', 1600, 4, false)],
      };
      const min = { kind: 'MDA', alt: 420, hat: 403, vis: '1' };
      return { VOR: { short: 'VOR/DME Y RWY 31L', min, proc }, TACAN: { short: 'TACAN Y RWY 31L', min, proc, tacan: true } };
    })() },
  // NAS Corpus Christi, TACAN RWY 18, Amdt 2 30NOV23 (00098T18.PDF). IAF RYNOL (NGP 10 arc, 1600,
  // to JITRO, the IF, R-012); 192° to DIMMR (NGP 5.7), the FAF, 1600; MAP AHLAB (NGP 1.3).
  { id: 'kngp-tacan-18', icao: 'KNGP', title: 'TACAN RWY 18', plate: '00098T18.PDF', amdt: 'Amdt 2 30NOV23', runway: '18',
    kinds: { TACAN: { short: 'TACAN RWY 18', tacan: true, min: { kind: 'MDA', alt: 340, hat: 322, vis: '1' }, proc: {
      transitions: { RYNOL: [IF('RYNOL', 1600, 'E  A'), arc('JITRO', 'NGP', 'L', 10, 12, 1600)] },
      final: [IF('JITRO', 1600), faf('DIMMR', 'NGP', 192, 1600), mapAt('AHLAB', 'NGP', 192)],
      missed: toRynol('L'),
    } } } },
  // NAS Corpus Christi, TACAN RWY 36, Amdt 2 30NOV23 (00098T36.PDF). IAF HAULS (NGP 12 arc, 1600,
  // to GLENZ, the IF, R-147); 327° to DEVVO (NGP 5), the FAF, 1600; MAP ACVIK (NGP 0.6).
  { id: 'kngp-tacan-36', icao: 'KNGP', title: 'TACAN RWY 36', plate: '00098T36.PDF', amdt: 'Amdt 2 30NOV23', runway: '36',
    kinds: { TACAN: { short: 'TACAN RWY 36', tacan: true, min: { kind: 'MDA', alt: 400, hat: 382, vis: '1' }, proc: {
      transitions: { HAULS: [IF('HAULS', 1600, 'E  A'), arc('GLENZ', 'NGP', 'R', 12, 147, 1600)] },
      final: [IF('GLENZ', 1600), faf('DEVVO', 'NGP', 327, 1600), mapAt('ACVIK', 'NGP', 327)],
      missed: toRynol('R'),
    } } } },
  // NAS Corpus Christi, TACAN X RWY 31L, Amdt 2 30NOV23 (00098TX31L.PDF). IAFs TRUAX (the NGP
  // TACAN, 1600) and STOWS (NGP 5.4): out on R-111 to NGP 9.4, its hold (2000; inbound 111°,
  // right turns), within 10 NM of STOWS; back on 291° to STOWS, the FAF, 1600; MAP BAWWI (NGP 1).
  { id: 'kngp-tacanx-31l', icao: 'KNGP', title: 'TACAN X RWY 31L', plate: '00098TX31L.PDF', amdt: 'Amdt 2 30NOV23', runway: '31L',
    kinds: { TACAN: { short: 'TACAN X RWY 31L', tacan: true, min: { kind: 'MDA', alt: 420, hat: 403, vis: '1' }, proc: {
      transitions: {
        TRUAX: [IF('NGP', 1600, 'V  A'), cf('NGP 9.4', 'NGP', 111, 1600), hold('HF', 'NGP 9.4', 111, 'R', 2000)],
        STOWS: [IF('STOWS', 1600, 'E  A'), cf('NGP 9.4', 'NGP', 111, 1600), hold('HF', 'NGP 9.4', 111, 'R', 2000)],
      },
      final: [IF('NGP 9.4', 2000), faf('STOWS', 'NGP', 291, 1600), mapAt('BAWWI', 'NGP', 291)],
      missed: toRynol('R'),
    } } } },
  // NAS Corpus Christi, TACAN Z RWY 13R, Amdt 2 30NOV23 (00098TZ13R.PDF). IAF CRP (137°, 1600,
  // to YOMEN, the IF, NGP 10); 147° to LALEE (NGP 5.8), the FAF, 1600; MAP ACUXA (NGP 1.4).
  { id: 'kngp-tacanz-13r', icao: 'KNGP', title: 'TACAN Z RWY 13R', plate: '00098TZ13R.PDF', amdt: 'Amdt 2 30NOV23', runway: '13R',
    kinds: { TACAN: { short: 'TACAN Z RWY 13R', tacan: true, min: { kind: 'MDA', alt: 400, hat: 387, vis: '¾' }, proc: {
      transitions: { CRP: [IF('CRP', 1600, 'V  A'), { pt: 'TF', fix: 'YOMEN', altDesc: '+', alt1: 1600 }] },
      final: [IF('YOMEN', 1600), faf('LALEE', 'NGP', 147, 1600), mapAt('ACUXA', 'NGP', 147)],
      missed: toRynol('L'),
    } } } },
  // NAS Corpus Christi, TACAN Z RWY 31L, Amdt 2 30NOV23 (00098TZ31L.PDF). IAF TOPTY (NGP 12 arc,
  // 1600 NoPT, to HAULS); IAF HAULS (NGP 12, the IF; hold 6000 to 1600, inbound 291°, right
  // turns, to NGP 16); 291° to STOWS (NGP 5.4), the FAF, 1600; MAP BAWWI (NGP 1).
  { id: 'kngp-tacanz-31l', icao: 'KNGP', title: 'TACAN Z RWY 31L', plate: '00098TZ31L.PDF', amdt: 'Amdt 2 30NOV23', runway: '31L',
    kinds: { TACAN: { short: 'TACAN Z RWY 31L', tacan: true, min: { kind: 'MDA', alt: 420, hat: 403, vis: '1' }, proc: {
      transitions: {
        TOPTY: [IF('TOPTY', 1600, 'E  A'), arc('HAULS', 'NGP', 'R', 12, 111, 1600)],
        HAULS: [hold('HF', 'HAULS', 291, 'R', 1600, 4, false)],
      },
      final: [IF('HAULS', 1600), faf('STOWS', 'NGP', 291, 1600), mapAt('BAWWI', 'NGP', 291)],
      missed: toRynol('R'),
    } } } },
];

export const PLATES = [
  {
    id: 'kngp-ilsz-13r', icao: 'KNGP', title: 'ILS Z or LOC Z RWY 13R', plate: '00098IZLZ13R.PDF', amdt: 'Amdt 1 28NOV24', runway: '13R',
    loc: 'KNGP INGP',
    kinds: {
      ILS: {
        short: 'ILS Z RWY 13R', min: { kind: 'DA', alt: 213, hat: 200, vis: '¾' },
        proc: routes(KNGP_ILSZ_13R_ROUTES, { pt: 'CF', fix: 'RW13R', desc: 'GY M', navaid: 'I-NGP', crs: 132 }),
      },
      LOC: {
        // MAP STUFN (I-NGP 0.6).
        short: 'LOC Z RWY 13R', min: { kind: 'MDA', alt: 460, hat: 447, vis: '¾' },
        proc: routes(KNGP_ILSZ_13R_ROUTES, { pt: 'CF', fix: 'STUFN', desc: 'EY M', navaid: 'I-NGP', crs: 132 }),
      },
    },
  },
  ...CODED,
  ...TYPED,
];
export const plateOf = (id) => PLATES.find((p) => p.id === id);

// The RNAV (GPS) approaches the FMS offers (fms.js), each read from its plate: the title, file
// and amendment, the final approach course, the final approach fix and its altitude, and the
// Category B straight-in minimums (LPV DA, LNAV/VNAV DA, LNAV MDA; null where the plate has no
// such line). `rnav` is the CIFP's procedure (fmsdata.js). Navy Corpus's RNAV approaches are
// military and not coded in the CIFP, so the FMS has none of them.
export const RNAV_PLATES = [
  { rnav: 'KBRO R13', icao: 'KBRO', title: 'RNAV (GPS) RWY 13', plate: '00061R13.PDF', amdt: 'Orig-B 29MAR18', crs: 132, faf: 'SANUE', fafAlt: 1900, min: { LPV: { alt: 219, hat: 200, vis: 'RVR 2400' }, LNAVVNAV: { alt: 373, hat: 354, vis: 'RVR 3000' }, LNAV: { alt: 480, hat: 461, vis: 'RVR 2400' } } },
  { rnav: 'KBRO R18', icao: 'KBRO', title: 'RNAV (GPS) RWY 18', plate: '00061R18.PDF', amdt: 'Orig-A 20JUN19', crs: 179, faf: 'JINAB', fafAlt: 1900, min: { LPV: null, LNAVVNAV: null, LNAV: { alt: 380, hat: 360, vis: '1' } } },
  { rnav: 'KBRO R31', icao: 'KBRO', title: 'RNAV (GPS) RWY 31', plate: '00061R31.PDF', amdt: 'Orig-A 17APR25', crs: 312, faf: 'SHOOL', fafAlt: 1700, min: { LPV: { alt: 270, hat: 250, vis: '¾' }, LNAVVNAV: { alt: 270, hat: 250, vis: '¾' }, LNAV: { alt: 380, hat: 360, vis: '1' } } },
  { rnav: 'KCLL R11', icao: 'KCLL', title: 'RNAV (GPS) RWY 11', plate: '00928R11.PDF', amdt: 'Amdt 1D 28FEB19', crs: 106, faf: 'APZIC', fafAlt: 2000, min: { LPV: { alt: 569, hat: 250, vis: '¾' }, LNAVVNAV: { alt: 641, hat: 322, vis: '1' }, LNAV: { alt: 740, hat: 421, vis: '1' } } },
  { rnav: 'KCLL R17', icao: 'KCLL', title: 'RNAV (GPS) RWY 17', plate: '00928R17.PDF', amdt: 'Amdt 1C 28FEB19', crs: 166, faf: 'HOPAL', fafAlt: 2100, min: { LPV: { alt: 571, hat: 250, vis: '¾' }, LNAVVNAV: { alt: 637, hat: 316, vis: '1' }, LNAV: { alt: 840, hat: 519, vis: '1' } } },
  { rnav: 'KCLL R29', icao: 'KCLL', title: 'RNAV (GPS) RWY 29', plate: '00928R29.PDF', amdt: 'Amdt 1B 20JUN19', crs: 286, faf: 'WELBO', fafAlt: 2000, min: { LPV: { alt: 564, hat: 250, vis: '¾' }, LNAVVNAV: { alt: 762, hat: 448, vis: '1⅜' }, LNAV: { alt: 740, hat: 426, vis: '1' } } },
  { rnav: 'KCLL R35', icao: 'KCLL', title: 'RNAV (GPS) RWY 35', plate: '00928R35.PDF', amdt: 'Amdt 1D 02OCT25', crs: 346, faf: 'GUTCE', fafAlt: 2000, min: { LPV: { alt: 511, hat: 200, vis: '½' }, LNAVVNAV: { alt: 619, hat: 308, vis: '½' }, LNAV: { alt: 760, hat: 449, vis: '½' } } },
  { rnav: 'KCRP R18', icao: 'KCRP', title: 'RNAV (GPS) RWY 18', plate: '05032R18.PDF', amdt: 'Amdt 2A 02NOV23', crs: 175, faf: 'PEERS', fafAlt: 1700, min: { LPV: { alt: 242, hat: 200, vis: '½' }, LNAVVNAV: { alt: 345, hat: 303, vis: '½' }, LNAV: { alt: 660, hat: 618, vis: '½' } } },
  { rnav: 'KCRP R31-X', icao: 'KCRP', title: 'RNAV (GPS) X RWY 31', plate: '05032RX31.PDF', amdt: 'Orig-A 02NOV23', crs: 312, faf: 'JUSTO', fafAlt: 1700, min: { LPV: null, LNAVVNAV: null, LNAV: { alt: 500, hat: 457, vis: '½' } } },
  { rnav: 'KCRP R13-Y', icao: 'KCRP', title: 'RNAV (GPS) Y RWY 13', plate: '05032RY13.PDF', amdt: 'Amdt 2B 02NOV23', crs: 132, faf: 'CEVUS', fafAlt: 1700, min: { LPV: { alt: 246, hat: 200, vis: 'RVR 2400' }, LNAVVNAV: { alt: 325, hat: 279, vis: 'RVR 2400' }, LNAV: { alt: 420, hat: 374, vis: 'RVR 2400' } } },
  { rnav: 'KCRP R31-Y', icao: 'KCRP', title: 'RNAV (GPS) Y RWY 31', plate: '05032RY31.PDF', amdt: 'Amdt 4A 02NOV23', crs: 312, faf: 'JUSTO', fafAlt: 1700, min: { LPV: { alt: 243, hat: 200, vis: '½' }, LNAVVNAV: { alt: 356, hat: 313, vis: '⅝' }, LNAV: { alt: 500, hat: 457, vis: '½' } } },
  { rnav: 'KCRP R36-Y', icao: 'KCRP', title: 'RNAV (GPS) Y RWY 36', plate: '05032RY36.PDF', amdt: 'Amdt 3A 02NOV23', crs: 355, faf: 'OSSOE', fafAlt: 2000, min: { LPV: { alt: 240, hat: 200, vis: 'RVR 2400' }, LNAVVNAV: { alt: 356, hat: 316, vis: 'RVR 2400' }, LNAV: { alt: 440, hat: 400, vis: 'RVR 2400' } } },
  { rnav: 'KHRL R18L', icao: 'KHRL', title: 'RNAV (GPS) RWY 18L', plate: '00827R18L.PDF', amdt: 'Amdt 3 11JUL24', crs: 178, faf: 'AXINE', fafAlt: 1600, min: { LPV: { alt: 234, hat: 200, vis: '¾' }, LNAVVNAV: { alt: 284, hat: 250, vis: '¾' }, LNAV: { alt: 360, hat: 326, vis: '1' } } },
  { rnav: 'KHRL R36R', icao: 'KHRL', title: 'RNAV (GPS) RWY 36R', plate: '00827R36R.PDF', amdt: 'Amdt 1 11JUL24', crs: 358, faf: 'YOTLU', fafAlt: 1500, min: { LPV: { alt: 236, hat: 200, vis: '¾' }, LNAVVNAV: { alt: 286, hat: 250, vis: '¾' }, LNAV: { alt: 400, hat: 364, vis: '1' } } },
  { rnav: 'KHRL R13-Y', icao: 'KHRL', title: 'RNAV (GPS) Y RWY 13', plate: '00827RY13.PDF', amdt: 'Amdt 3 11JUL24', crs: 133, faf: 'BUVTE', fafAlt: 1600, min: { LPV: { alt: 285, hat: 250, vis: '¾' }, LNAVVNAV: { alt: 285, hat: 250, vis: '¾' }, LNAV: { alt: 440, hat: 405, vis: '1' } } },
  { rnav: 'KHRL R18RY', icao: 'KHRL', title: 'RNAV (GPS) Y RWY 18R', plate: '00827RY18R.PDF', amdt: 'Amdt 3 11JUL24', crs: 178, faf: 'CIXEN', fafAlt: 1400, min: { LPV: { alt: 235, hat: 200, vis: 'RVR 2400' }, LNAVVNAV: { alt: 285, hat: 250, vis: 'RVR 2400' }, LNAV: { alt: 400, hat: 365, vis: 'RVR 2400' } } },
  { rnav: 'KHRL R31-Y', icao: 'KHRL', title: 'RNAV (GPS) Y RWY 31', plate: '00827RY31.PDF', amdt: 'Amdt 4 11JUL24', crs: 313, faf: 'BEBSE', fafAlt: 1700, min: { LPV: { alt: 236, hat: 200, vis: '½' }, LNAVVNAV: { alt: 286, hat: 250, vis: '½' }, LNAV: { alt: 360, hat: 324, vis: '½' } } },
  { rnav: 'KHRL R36LY', icao: 'KHRL', title: 'RNAV (GPS) Y RWY 36L', plate: '00827RY36L.PDF', amdt: 'Amdt 3 11JUL24', crs: 358, faf: 'QUTIE', fafAlt: 1400, min: { LPV: { alt: 236, hat: 200, vis: '¾' }, LNAVVNAV: { alt: 405, hat: 369, vis: '1' }, LNAV: { alt: 500, hat: 464, vis: '1' } } },
  { rnav: 'KMFE R14', icao: 'KMFE', title: 'RNAV (GPS) RWY 14', plate: '00985R14.PDF', amdt: 'Amdt 1A 14JUL22', crs: 137, faf: 'FOLUL', fafAlt: 2000, min: { LPV: { alt: 307, hat: 200, vis: '½' }, LNAVVNAV: { alt: 418, hat: 311, vis: '½' }, LNAV: { alt: 520, hat: 413, vis: '½' } } },
  { rnav: 'KMFE R32', icao: 'KMFE', title: 'RNAV (GPS) RWY 32', plate: '00985R32.PDF', amdt: 'Amdt 2 10DEC15', crs: 317, faf: 'GASHS', fafAlt: 1800, min: { LPV: { alt: 302, hat: 200, vis: '¾' }, LNAVVNAV: { alt: 391, hat: 289, vis: '⅞' }, LNAV: { alt: 480, hat: 378, vis: '1' } } },
  { rnav: 'KSAT R04-Y', icao: 'KSAT', title: 'RNAV (GPS) Y RWY 4', plate: '00369RY4.PDF', amdt: 'Amdt 4A 20FEB25', crs: 37, faf: 'NADBE', fafAlt: 2000, min: { LPV: { alt: 986, hat: 200, vis: 'RVR 4000' }, LNAVVNAV: { alt: 1201, hat: 415, vis: 'RVR 5000' }, LNAV: { alt: 1280, hat: 494, vis: 'RVR 4000' } } },
  { rnav: 'KSAT R13RY', icao: 'KSAT', title: 'RNAV (GPS) Y RWY 13R', plate: '00369RY13R.PDF', amdt: 'Amdt 2 25JAN24', crs: 128, faf: 'ALAMO', fafAlt: 2200, min: { LPV: { alt: 1009, hat: 200, vis: 'RVR 1800' }, LNAVVNAV: { alt: 1221, hat: 412, vis: 'RVR 4000' }, LNAV: { alt: 1480, hat: 671, vis: 'RVR 2400' } } },
  { rnav: 'KSAT R22-Y', icao: 'KSAT', title: 'RNAV (GPS) Y RWY 22', plate: '00369RY22.PDF', amdt: 'Amdt 4 27NOV25', crs: 217, faf: 'INOUT', fafAlt: 2100, min: { LPV: { alt: 970, hat: 200, vis: '¾' }, LNAVVNAV: { alt: 1240, hat: 470, vis: '1⅜' }, LNAV: { alt: 1240, hat: 470, vis: '1' } } },
  { rnav: 'KSAT R31LY', icao: 'KSAT', title: 'RNAV (GPS) Y RWY 31L', plate: '00369RY31L.PDF', amdt: 'Amdt 2A 26NOV26', crs: 308, faf: 'DEFIX', fafAlt: 2200, min: { LPV: { alt: 990, hat: 200, vis: 'RVR 2400' }, LNAVVNAV: { alt: 1226, hat: 436, vis: 'RVR 4000' }, LNAV: { alt: 1360, hat: 570, vis: 'RVR 2400' } } },
  { rnav: 'KVCT R13', icao: 'KVCT', title: 'RNAV (GPS) RWY 13', plate: '00438R13.PDF', amdt: 'Orig-A 27JAN22', crs: 128, faf: 'HEMKU', fafAlt: 1700, min: { LPV: { alt: 315, hat: 200, vis: '½' }, LNAVVNAV: { alt: 365, hat: 250, vis: '½' }, LNAV: { alt: 440, hat: 325, vis: '½' } } },
  { rnav: 'KVCT R31', icao: 'KVCT', title: 'RNAV (GPS) RWY 31', plate: '00438R31.PDF', amdt: 'Orig-A 27JAN22', crs: 308, faf: 'UCORU', fafAlt: 1700, min: { LPV: { alt: 306, hat: 200, vis: '¾' }, LNAVVNAV: { alt: 374, hat: 268, vis: '⅞' }, LNAV: { alt: 460, hat: 354, vis: '1' } } },
];
export const rnavPlateOf = (key) => RNAV_PLATES.find((p) => p.rnav === key);
