// The T-45C's immediate action items, from the T-45C Immediate Action Items card (IC 21/43,
// November 2023). Pure data, no JSX — the shape `EPDrill` renders (see TH73A/th73aData.js).
//
// Checked against the NATOPS (A1-T45AC-NFM-000, IC 45) on 2026-12-15: every procedure and every
// step matches its asterisked items in Figure 12.1-4, Emergency Procedures Checklist (28 February
// 2024), and Chapters 13 to 15. The card's wording is kept, with the site's " - " between control
// and setting. Where the card splits one warning light into GROUND, TAKEOFF and IN-FLIGHT, each
// is its own procedure, since each numbers its steps from 1 (Figure 12.1-1).
//
// Left out: the bare word CAUTION under Brake Failure - Ashore / Skid (the SKID caution light the
// procedure answers, not a caution), and the stray step numbers the card's layout leaves beside
// the spin procedure's INVERTED and UPRIGHT blocks.
//
// A row is a step ({ id, critical, text }), a decision line ({ decision }) or a note ({ note }).
// Every step on the card is an immediate action item, so every one is asterisked.

const step = (id, action, value = '') => ({ id, critical: true, text: value ? `${action} - ${value}` : action });
const decision = (text) => ({ decision: text });
const note = (text) => ({ note: text });

export const T45C_EPS = [
  {
    id: 'clear-engine',
    title: 'Clear Engine Procedure / Abnormal Start / TP Fire on Shutdown',
    rows: [
      step('ce1', 'Throttle', 'Off'),
    ],
  },
  {
    id: 'emer-shutdown',
    title: 'Emergency Shutdown / Egress',
    rows: [
      step('es1', 'Throttle', 'Off'),
      step('es2', 'Engine switch', 'Off'),
      step('es3', 'Fuel Shutoff Handle', 'Pull'),
      step('es4', 'Ejection Seats', 'Safe'),
      step('es5', 'Batt switches', 'Off'),
    ],
  },
  {
    id: 'engine-failure',
    title: 'Engine Failure',
    rows: [
      decision('If below 1,500 feet AGL and airspeed below 180 KIAS:'),
      step('ef1', 'Eject'),
      decision('Otherwise:'),
      step('ef2', 'Execute airstart'),
    ],
  },
  {
    id: 'airstart',
    title: 'Airstart',
    rows: [
      step('as1', 'Emergency oxygen green ring(s)', 'Pull'),
      step('as2', 'Throttle', 'Off'),
      note('Simultaneously perform steps 3 and 4.'),
      step('as3', 'GTS Start Button', 'Press'),
      step('as4', 'Throttle', 'Idle'),
      decision('If unsuccessful (no relight within 30 seconds after moving throttle to idle or stabilized EGT exceeds limits):'),
      step('as5', 'Throttle', 'Off (allow 30 seconds to drain if practical)'),
      note('If above 13% RPM and 250 KIAS, repeat steps 3 and 4. Otherwise, proceed to step 6.'),
    ],
  },
  {
    id: 'compressor-stall',
    title: 'Compressor Stall or EGT/RPM Warning Light',
    rows: [
      step('cs1', 'Throttle', 'Idle'),
      step('cs2', 'EGT/RPM', 'Check'),
      decision('If EGT is greater than 450°C for more than 6 seconds at idle:'),
      step('cs3', 'Execute engine failure procedure'),
      decision('If EGT responds normally:'),
      step('cs4', 'Throttle', 'Slowly advance to minimum for safe flight'),
      step('cs5', 'Minimize throttle movements'),
    ],
  },
  {
    id: 'abort',
    title: 'Abort',
    rows: [
      step('ab1', 'Throttle', 'Idle'),
      step('ab2', 'Speed brakes', 'Extend'),
      step('ab3', 'Brakes', 'Apply'),
      step('ab4', 'Hook', 'Down (if required)'),
      step('ab5', 'Brakes', 'Release prior to crossing the arresting gear'),
    ],
  },
  {
    id: 'cat-flyaway',
    title: 'Emergency Catapult Flyaway',
    rows: [
      step('cf1', 'Throttle', 'MRT'),
      step('cf2', 'Maintain 24 units AOA'),
      decision('If engine failed, or unable to stop settle:'),
      step('cf3', 'Eject'),
    ],
  },
  {
    id: 'brake-ashore',
    title: 'Brake Failure - Ashore / Skid',
    rows: [
      decision('If flyaway airspeed available:'),
      step('bfa1', 'Go around'),
      decision('If flyaway airspeed not available, or during taxi:'),
      step('bfa2', 'Throttle', 'Idle'),
      step('bfa3', 'Brakes', 'Release'),
      step('bfa4', 'Anti-skid switch', 'Off'),
      step('bfa5', 'Brakes', 'Apply gradually'),
      decision('If brakes still unavailable:'),
      step('bfa6', 'Hook', 'Down (if required)'),
      step('bfa7', 'Parking brake handle', 'Pull (if required)'),
    ],
  },
  {
    id: 'brake-afloat',
    title: 'Brake Failure - Afloat',
    rows: [
      step('bff1', 'Throttle', 'Idle'),
      step('bff2', 'Parking brake handle', 'Pull'),
      step('bff3', 'Hook', 'Down'),
      step('bff4', 'Transmit'),
    ],
  },
  {
    id: 'directional-control',
    title: 'Loss of Directional Control',
    rows: [
      decision('If flyaway airspeed available:'),
      step('dc1', 'Go-around'),
      decision('If flyaway airspeed not available:'),
      step('dc2', 'Abort'),
      decision('If blown tire suspected:'),
      step('dc3', 'Brakes', 'Release'),
      step('dc4', 'Anti-skid switch', 'Off'),
      step('dc5', 'Brakes', 'Apply gradually'),
      decision('If NWS failure suspected:'),
      step('dc6', 'Paddle switch', 'Press'),
    ],
  },
  {
    id: 'asym-flaps',
    title: 'Asymmetric Flaps/Slats',
    rows: [
      step('af1', 'FLAPS/SLATS lever', 'Return to previous setting'),
    ],
  },
  {
    id: 'departure-spin',
    title: 'Departure/Spin Procedure',
    rows: [
      step('sp1', 'Controls', 'Neutralize / forcibly center rudder pedals'),
      step('sp2', 'Speed Brakes', 'Retract'),
      step('sp3', 'Throttle', 'Idle'),
      step('sp4', 'Check altitude, AOA, Airspeed, and turn needle'),
      decision('If spin confirmed: INVERTED (AOA pegged at 0 units):'),
      step('sp5', 'Rudder pedal', 'Full opposite turn needle'),
      step('sp6', 'Lateral stick', 'Full opposite turn needle'),
      step('sp7', 'Longitudinal stick', 'Neutralize'),
      decision('UPRIGHT (AOA above 28 units):'),
      step('sp8', 'Rudder pedal', 'Full opposite turn needle'),
      step('sp9', 'Lateral stick', 'Full with turn needle'),
      step('sp10', 'Longitudinal stick', 'Neutralize'),
      decision('If recovery indicated or airspeed increasing through 160 KIAS:'),
      step('sp11', 'Lateral stick', 'Neutralize'),
      decision('When recovery indicated:'),
      step('sp12', 'Rudder pedals', 'Smoothly center'),
      decision('If out of control passing through 10,000 feet AGL:'),
      step('sp13', 'Eject'),
    ],
  },
  {
    id: 'total-elec',
    title: 'Total Electrical Failure',
    rows: [
      step('te1', 'Emergency oxygen green ring(s)', 'Pull'),
    ],
  },
  {
    id: 'adverse-physio',
    title: 'Adverse Physiological Symptoms',
    rows: [
      decision('If above 10,000 feet cabin altitude:'),
      step('ap1', 'Emergency oxygen green ring(s)', 'Pull'),
      step('ap2', 'OBOGS flow selector(s)', 'Off'),
      step('ap3', 'Descend below 10,000 feet cabin altitude.'),
    ],
  },
  {
    id: 'rapid-decompression',
    title: 'Rapid Decompression',
    rows: [
      step('rd1', 'Emergency oxygen green ring(s)', 'Pull'),
      step('rd2', 'OBOGS flow selector(s)', 'Off'),
      step('rd3', 'Descend below 10,000 feet cabin altitude.'),
    ],
  },
  {
    id: 'elec-fire',
    title: 'Electrical Fire',
    rows: [
      step('elf1', 'Gen switch', 'Off'),
    ],
  },
  {
    id: 'smoke-fumes',
    title: 'Smoke or Fumes in Cockpit',
    rows: [
      step('sf1', 'Mask', 'On/tight'),
      step('sf2', 'Initiate controlled descent to below 18,000 feet MSL'),
      step('sf3', 'Air Flow Knob', 'Off (below 18,000 feet MSL if possible)'),
      decision('If unable to clear smoke or unable to see:'),
      step('sf4', 'Airspeed', 'Reduce (as practical)'),
      step('sf5', 'Warn other cockpit occupant / secure loose items'),
      step('sf6', 'Seat', 'Lower'),
      step('sf7', 'MDC Firing Handle', 'Pull'),
    ],
  },
  {
    id: 'fire-ground',
    title: 'Fire Warning Light (Ground)',
    rows: [
      step('fwg1', 'Execute emergency shutdown / egress'),
    ],
  },
  {
    id: 'fire-takeoff',
    title: 'Fire Warning Light (Takeoff)',
    rows: [
      decision('If decision is made to stop:'),
      step('fwt1', 'Abort'),
      decision('If fire is confirmed and unable to abort:'),
      step('fwt2', 'Eject'),
    ],
  },
  {
    id: 'fire-inflight',
    title: 'Fire Warning Light (In-Flight)',
    rows: [
      step('fwi1', 'Throttle', 'Minimum for safe flight'),
      step('fwi2', 'Check for secondary indications of fire'),
      decision('If fire confirmed or flight control lost:'),
      step('fwi3', 'Eject'),
      decision('If fire not confirmed and control effectiveness remains:'),
      step('fwi4', 'Land as soon as possible'),
    ],
  },
  {
    id: 'gts-fire-ground',
    title: 'GTS Fire Warning Light (Ground)',
    rows: [
      step('gfg1', 'Execute emergency shutdown / egress'),
    ],
  },
  {
    id: 'gts-fire-inflight',
    title: 'GTS Fire Warning Light (In-Flight)',
    rows: [
      step('gfi1', 'Engine switch', 'Off'),
    ],
  },
  {
    id: 'oil-press',
    title: 'OIL PRESS Warning Light',
    rows: [
      step('op1', 'Throttle', 'Set and maintain 78 to 87% rpm'),
      step('op2', 'Minimize throttle movements'),
    ],
  },
  {
    id: 'oxygen-light',
    title: 'OXYGEN Warning Light (In-Flight)',
    rows: [
      step('ox1', 'Throttle', 'Set minimum 80% rpm'),
      step('ox2', 'Execute Adverse Physiological Symptoms (as required)'),
    ],
  },
  {
    id: 'tp-hot-ground',
    title: 'TP HOT Caution Light (Ground)',
    rows: [
      step('tpg1', 'Execute emergency shutdown / egress'),
    ],
  },
  {
    id: 'tp-hot-inflight',
    title: 'TP HOT Caution Light (In-Flight)',
    rows: [
      step('tpi1', 'Throttle', 'Minimum for safe flight'),
    ],
  },
];

// The operating limits the sheet asks (T45CLimits.js), the site's own selection from NATOPS
// Chapter 4: there is no T-45C limits exam sheet. Each group names its section. Figures are typed
// from the rendered pages (Figures 4.2-1, 4.5-2 and the charts are pictures or tables pdftotext
// shears). Left out: the fuel without FSII limit (a servicing matter), banner towing, the cg limits, FCLP configurations and external stores. The
// maximum airspeed is the Aerodynamics FTI's (P-1231, "550 KCAS and 40,000 ft"): Figure 4.5-1
// draws the line but prints no figure for it.
export const T45C_LIMITS = {
  // Figure 4.2-1, F405-RR-401 Operating Limitations
  n2Mrt: '104',
  egtMrt: '610',
  timeMrt: '30',
  n2Trans: '106',
  egtTrans: '645',
  timeTrans: '20',
  n2MaxCont: '100',
  egtMaxCont: '550',
  n2Idle: '56.5',
  egtIdle: '450',
  egtGroundStart: '550',
  egtAirstart: '600',
  // Its notes 2 and 3, printed on the sheet as 1 and 2
  note1Overshoot: '20',
  note1Seconds: '10',
  note2Overshoot: '50',
  note2Seconds: '10',
  note2Light: '650',
  // Its note 4, printed on the sheet as 3
  note3Shift: '2',
  note3Feet: '1500',
  note3Degrees: '10',

  // §4.2.1 Engine Handling Limitations
  idleBelowKias: '85',
  idleAboveAlt: '15000',
  slowKias: '85 to 150',
  slowAboveAlt: '35000',
  idleBeforeShutdown: '30',
  subIdleN2: '70',
  subIdleAlt: '30000',
  // §4.2.2 Manual Fuel Control Limitations
  manualAbove20: '90',
  manualAtOrBelow20: '95',
  // §4.2.3 Starting Limitations
  startMinN2: '15',
  startLightOff: '15',
  startBattVolts: '24',
  startAttempts: '3',
  startCoolDown: '30',
  // §4.3 GTS Limitations
  gtsInterval: '3',
  gtsAttempts: '3',
  gtsCoolDown: '30',
  gtsReliable: '15000',
  // §4.4 Fuel Limitations
  fuelFreeze: '-40',
  fuelTatMargin: '3',

  // §4.1.2 Altitude Limits
  maxAltitude: '41000',
  // Figure 4.5-1, T-45C Operating Envelope
  maxKcas: '550',
  maxMach: '1.04',
  // Figure 4.5-2, System Operation Limitations
  vGear: '200',
  vFlaps: '200',
  vHook: '450',
  windCanopyOpen: '32',
  windTaxiCanopyOpen: '20',
  gsTires: '176',
  gsNws: '176',
  hotRefuelFuel: '2800',
  // §4.5.3 Sideslip Limitations
  sideslipKnots: '150',
  // §4.5.4 Roll Limitations
  rollMinAoa: '8',
  rollGearDownBank: '90',
  // Cruise configuration (Figure 4.5-3): the g band in which 360 degrees of bank change is
  // allowed, and the g to which half lateral stick and half rudder still allow 360
  rollAKias: '260',
  rollALow: '-1',
  rollAHigh: '1.25',
  rollAHalf: '4',
  rollBMach: '0.8',
  rollBLow: '-0.2',
  rollBHigh: '1.25',
  rollBHalf: '4',
  rollCLow: '0.75',
  rollCHigh: '1.25',
  // §4.5.5 Takeoff/Landing Limitations
  xwindDry: '20',
  xwindWet: '15',
  xwindSection: '10',
  xwindNwsOff: '15',
  hiGainTaxi: '10',
  // §4.5.7 Prohibited Maneuvers
  pmIntentional: 'SPINS OR TAILSLIDES',
  pmCrossControl: '60',
  pmZeroG: '30',
  pmBetweenG: '30',
  pmLateralAoa: '3',
  pmEmerFlapsSec: '30',
  pmEmerFlapsRpm: '90',
  // §4.5.9 Weight Limitations
  gwTakeoff: '14500',
  gwCatapult: '14200',
  gwLanding: '13360',
  // §4.5.10 Acceleration Limitations
  gGearSym: '0 to 2',
  gGearUnsym: '1 to 1.5',
  // Figure 4.5-4, cruise configuration, at or below 13,233 lb
  gSymAbove5: '7.33',
  gSymBelow5: '6.5',
  gSymMinSubsonic: '-3.0',
  gSymMinMach: '-1.0',
  gUnsymAbove5: '5.86',
  gUnsymBelow5: '5.0',
  gUnsymMinSlow: '-1.0',
  gUnsymMinMid: '-0.2',
  gUnsymMinMach: '1.0',
  gReducedAbove: '13233',
};

// Blanks asked together in Random mode.
export const T45C_LIMIT_GROUPS = [
  ['n2Mrt', 'egtMrt', 'timeMrt'],
  ['n2Trans', 'egtTrans', 'timeTrans'],
  ['n2MaxCont', 'egtMaxCont'],
  ['n2Idle', 'egtIdle'],
  ['note1Overshoot', 'note1Seconds'],
  ['note2Overshoot', 'note2Seconds', 'note2Light'],
  ['idleBelowKias', 'idleAboveAlt'],
  ['slowKias', 'slowAboveAlt'],
  ['subIdleN2', 'subIdleAlt'],
  ['manualAbove20', 'manualAtOrBelow20'],
  ['startAttempts', 'startCoolDown'],
  ['gtsAttempts', 'gtsCoolDown'],
  ['fuelFreeze', 'fuelTatMargin'],
  ['vGear', 'vFlaps', 'vHook'],
  ['windCanopyOpen', 'windTaxiCanopyOpen'],
  ['gsTires', 'gsNws'],
  ['xwindDry', 'xwindWet', 'xwindSection', 'xwindNwsOff'],
  ['pmZeroG', 'pmBetweenG'],
  ['pmEmerFlapsSec', 'pmEmerFlapsRpm'],
  ['gwTakeoff', 'gwCatapult', 'gwLanding'],
  ['gGearSym', 'gGearUnsym'],
  ['note3Shift', 'note3Feet', 'note3Degrees'],
  ['maxKcas', 'maxMach'],
  ['gSymAbove5', 'gSymBelow5'],
  ['gSymMinSubsonic', 'gSymMinMach'],
  ['gUnsymAbove5', 'gUnsymBelow5'],
  ['gUnsymMinSlow', 'gUnsymMinMid', 'gUnsymMinMach'],
  ['rollAKias', 'rollALow', 'rollAHigh', 'rollAHalf'],
  ['rollBMach', 'rollBLow', 'rollBHigh', 'rollBHalf'],
  ['rollCLow', 'rollCHigh'],
];

// Notes, warnings and cautions, keyed by step id (a procedure's id for those printed before its
// first step), as the NATOPS prints them. Every one was read off the rendered page: the WARNING
// and CAUTION labels are drawn, not text. Only those beside the memory steps are here, as the
// other Advanced schools do; the warning lights' own (FIRE, TP HOT, OIL PRESS, OXYGEN, SKID) sit
// in Figures 12.1-1 and 12.1-2's remarks column and are hung on their procedure.
const BOTH_RELEASE = 'Failure of both cockpit occupants to release brakes may result in blown tire(s) and loss of directional control.';
const JUDICIOUS = 'Failure to judiciously apply brakes without anti-skid protection may result in blown tire(s) and loss of directional control.';
const IDLE_IF_PERMIT = 'If flight conditions permit, place the throttle to IDLE. Any delay in placing the throttle to IDLE may result in engine damage.';
const GTS_SA = 'To prevent loss of situational awareness and aircraft control, ensure the aircraft is recovered/upright and you have switched your instrument scan to the standby instruments due to MFCDs, MDP, ADC, and VCR/CEU dropping off line during GTS start.';
const RUDDER_NOTE = 'During spin recovery, if unable to move rudder pedals, proceeding with appropriate lateral stick input will aid in recovery and reduce forces on the rudder.';

export const T45C_EP_NWC = {
  // Emergency Shutdown/Egress — NATOPS §13.2
  'emer-shutdown': {
    warnings: ['Ejection with the canopy in other than the full closed position will cause serious injury or death.'],
    cautions: [],
    notes: [],
  },

  // Abort — NATOPS §14.1
  ab4: {
    warnings: [],
    cautions: [],
    notes: ['If off center just prior to engaging the arresting gear, do not attempt to go for the center of the runway. Continue straight ahead parallel to the runway centerline.'],
  },
  ab5: {
    warnings: [],
    cautions: ['Braking during CDP engagement may raise the hook point sufficiently to miss the arresting gear.'],
    notes: [],
  },

  // Airstart — NATOPS §15.2
  airstart: {
    warnings: [],
    cautions: [],
    notes: ['An airstart may be attempted at any altitude/airspeed and is more likely to be successful the sooner it is initiated after flameout/shutdown due to higher N2 speed.'],
  },
  as3: {
    warnings: [GTS_SA],
    cautions: [],
    notes: ['GTS starts are not reliable at altitudes above 15,000 feet MSL.'],
  },
  as4: {
    warnings: ['Airstarts with the throttle above the ground idle position may cause engine stall/over-temperature.'],
    cautions: ['Max N2 idle RPM has been increased by 1.5% (ref AFB-265). There is an increased potential for hot or delayed starts in-flight.'],
    notes: [
      'Ignitors continue to fire for 30 seconds after releasing GTS button.',
      'EGT and rpm should be closely monitored after placing throttle to IDLE for successful or unsuccessful airstart.',
      'Engine may stagnate between 30 to 40 percent N2 rpm during airstarts. In this event, it should be possible to complete the start by reducing altitude, thus increasing airspeed, with the throttle at idle.',
    ],
  },

  // Compressor Stall or EGT/RPM Warning Light — NATOPS §15.4
  cs1: {
    warnings: [],
    cautions: ['Max N2 idle rpm has been increased by 1.5% (ref AFB-265). This may reduce the effectiveness of moving the throttle to idle to clear a locked-in surge.'],
    notes: [],
  },
  cs2: {
    warnings: ['A stalled engine (with or without high EGT) does not produce a sufficient amount of usable thrust to maintain flight.'],
    cautions: [],
    notes: ['A compressor stall is identified by increasing EGT and decreasing RPM.'],
  },
  cs4: {
    warnings: [],
    cautions: [
      'Compressor stall can be a symptom of FOD, bird strike, control failure, or other engine damage. Post-surge recovery, rapid throttle movements and high power settings should be avoided to reduce the chance of additional compressor surge/stall.',
      'If EGT was not excessive, there may have been an overspeed fault. Consider limiting engine speed to 95% N2.',
    ],
    notes: [],
  },
  cs5: {
    warnings: [],
    cautions: [
      'If internal damage suspected, further advancements of the throttle may induce secondary surges/compressor stalls.',
      'A heavily damaged engine may give normal indications once re-lit and/or stabilized.',
    ],
    notes: ['Maximum available RPM may be as low as inflight idle with internal engine damage.'],
  },

  // Brake Failure — Ashore/Skid Caution — NATOPS §13.3.2, and the SKID light (Figure 12.1-2)
  'brake-ashore': {
    warnings: ['With an anti-skid malfunction resulting in a SKID caution light, failure to move the ANTI-SKID switch to OFF could result in complete loss of brakes.'],
    cautions: [],
    notes: [
      'When the ANTI-SKID switch is set to ON, the approach idle stop retracts immediately with weight-on-wheels.',
      'When the ANTI-SKID switch is set to OFF the approach idle stop will not retract until 2 seconds after weight-on-wheels.',
    ],
  },
  bfa3: { warnings: [BOTH_RELEASE], cautions: [], notes: [] },
  bfa5: { warnings: [JUDICIOUS], cautions: [], notes: [] },
  bfa7: {
    warnings: ['Pulling the parking brake above taxi speed without anti-skid protection may result in blown tire(s) and loss of directional control.'],
    cautions: [],
    notes: [],
  },

  // Brake Failure — Afloat — NATOPS §13.3.3
  bff4: {
    warnings: [
      'Consideration should be given to ejection seat envelope and proximity to deck edge.',
      'Ejection must be initiated prior to any landing gear departing the flight deck.',
    ],
    cautions: [],
    notes: ['Attempting to ground loop the aircraft may bring the aircraft to a stop. Hitting an immobile object rather than departing the flight deck is highly recommended.'],
  },

  // Loss of Directional Control — NATOPS §13.4
  dc1: {
    warnings: ['Rudder pedal forces may be as high as 180 pounds to successfully counter the swerve. Failure to counter the swerve may result in departing the prepared runway surface.'],
    cautions: [],
    notes: [
      'Full aft stick may be required to obtain lift off (not to exceed 24 units AOA).',
      'Stall speeds with approach power and a gross weight of 11,500 pounds are: half flaps 99 KIAS, full flaps 94 KIAS.',
      'Stall speeds at MRT will be 6 to 8 knots lower in accordance with Figure 25.11-1.',
      'Liftoff will be prolonged on a hot day and/or high altitude landing.',
    ],
  },
  dc3: { warnings: [BOTH_RELEASE], cautions: [], notes: [] },
  dc5: { warnings: [JUDICIOUS], cautions: [], notes: [] },

  // Departure/Spin Procedure — NATOPS §15.21
  'departure-spin': {
    warnings: [
      GTS_SA,
      'Releasing pedal force prior to recovery may allow the rudder to blow out in the pro spin direction and delay recovery to below 10,000 feet.',
    ],
    cautions: [],
    notes: ['Failure to neutralize lateral stick with airspeed increasing past 160 KIAS may result in entry into the -25 degree AOA mode and delay recovery.'],
  },
  sp5: { warnings: [], cautions: [], notes: [RUDDER_NOTE] },
  sp8: { warnings: [], cautions: [], notes: [RUDDER_NOTE] },
  sp10: {
    warnings: [],
    cautions: [],
    notes: ['Recovery is indicated by recovering AOA, reducing roll and yaw, and increasing airspeed.'],
  },

  // Rapid Decompression — NATOPS §15.10
  'rapid-decompression': {
    warnings: ['Without supplemental oxygen, the time of useful consciousness after a rapid decompression is reduced from minutes to seconds above 30,000 feet cabin altitude.'],
    cautions: [],
    notes: [],
  },

  // Smoke or Fumes in Cockpit — NATOPS §15.9
  sf7: {
    warnings: ['Actuation of the MDC handle with the helmet visor up could result in severe eye injury.'],
    cautions: [],
    notes: ['If canopy is shattered, airflow over the cockpit area has a suction effect and causes a greater cabin pressure altitude to be experienced than the actual aircraft altitude. The effect is related to airspeed and altitude, but may typically give an increase of up to 5,000 feet cockpit altitude.'],
  },

  // FIRE warning light — NATOPS Figure 12.1-1
  'fire-inflight': {
    warnings: ['Sustained high-frequency, high amplitude control inputs during flight with RAT-only hydraulic pressure could result in loss of aircraft control. Ejection outside the safe ejection envelope may occur if control is lost during a landing attempt.'],
    cautions: [IDLE_IF_PERMIT],
    notes: [],
  },

  // OIL PRESS warning light — NATOPS Figure 12.1-1
  'oil-press': {
    warnings: [],
    cautions: ['If more than idle rpm is needed during recovery, immediately set minimum power required within range 78% to 87% rpm and avoid further power change. If essential, power changes should be made by smooth, slow throttle movements.'],
    notes: ['Loss of oil pressure eventually results in engine seizure. If more than idle rpm needed, the optimum setting is 78% to 87%. Engine seizure is delayed by: maintaining stable rpm, minimizing throttle movements through use of SET and FORGET approach, maintaining 1 g flight. Higher rpm settings may be used, if required, but will accelerate the onset of engine seizure.'],
  },

  // OXYGEN warning light — NATOPS Figure 12.1-1
  'oxygen-light': {
    warnings: [],
    cautions: [],
    notes: [
      'A transient OXYGEN warning light during aircraft start-up procedures does not indicate an OBOGS failure.',
      'A free-flowing mask can induce an OXYGEN warning light in less than 5 seconds at low engine power settings, but the light should extinguish shortly after integrity is restored. Coordinating OBOGS flow selection with mask positioning against the face may prevent transient OXYGEN warning lights.',
    ],
  },

  // TP HOT caution light — NATOPS Figure 12.1-2
  'tp-hot-inflight': {
    warnings: [],
    cautions: [IDLE_IF_PERMIT],
    notes: [],
  },
};
