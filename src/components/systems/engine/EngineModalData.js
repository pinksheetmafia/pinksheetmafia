// ─────────────────────────────────────────────────────────────────────────────
//  T-6B Engine — Modal Content (rendered by the shared BriefingModal and InfoModal)
//
//  A study reference, not a substitute for the publication: phrasing is short and
//  plain, matching the other systems pages. Component descriptions follow the
//  T6BDriver.com propulsion deck and NATOPS Section I (TO 1T-6B-1, pp. 1-4 to 1-19);
//  where they differ NATOPS wins (the power turbine shaft turns "over 30,000 RPM").
//  Numbers are NATOPS Section I, Section III and the Section V engine limits.
//
//  EP steps come from NATOPS Section III (pp. 3-4 to 3-23) and are numbered as it
//  numbers them. Asterisked steps are written in capitals. Notes, warnings and
//  cautions are left out, except where a procedure's own trigger list is carried as
//  `indications`.
// ─────────────────────────────────────────────────────────────────────────────
import { OIL_EPS } from '../oil/OilModalData';

export const ENGINE_VERBATIM = {
  heading: 'Engine NATOPS Intro (helpful to memorize)',
  quote: `"The PT6A-68 is a free-turbine turboprop engine flat rated to produce 1100 shaft horsepower (SHP) as installed in the aircraft. The engine is a reverse-flow design with two independent sections: the gas generator section and the power turbine section. The gas generator section (the aft half of the engine) consists of the four-stage axial-flow compressor, single-stage centrifugal flow compressor, combustion chamber, and single-stage compressor turbine. The power section (the forward half of the engine) consists of the two-stage axial-flow power turbine, exhaust case, and reduction gearbox."`,
};

// ─────────────────────────────────────────────────────────────────────────────
//  NUMBERS
// ─────────────────────────────────────────────────────────────────────────────

export const ENGINE_NUMBERS = {
  heading: 'Engine Numbers',
  items: [
    { section: 'Engine' },
    { value: '1100 SHP', label: 'Flat rated shaft horsepower as installed', highlight: false },
    { value: '4 axial + 1 centrifugal', label: 'Compressor stages', highlight: false },
    { value: 'Over 30,000 RPM → 2000 RPM', label: 'Power turbine shaft speed to propeller speed through the reduction gearbox', highlight: false },
    { value: '2900 ft-lb, 2750 lb', label: 'Torque at the prop shaft at 100% indicated torque, thrust at sea level and zero airspeed', highlight: false },

    { section: 'Idle' },
    { value: '60 – 61% N1', label: 'Ground idle (PMU ground mode)', highlight: false },
    { value: '67% N1 (min)', label: 'Flight idle (PMU flight mode)', highlight: false },
    { value: '46 – 50% NP', label: 'Ground idle propeller speed', highlight: false },
    { value: '750 °C', label: 'IDLE maximum ITT', highlight: false },
    { value: '1 – 10%', label: 'IDLE torque', highlight: false },

    { section: 'Limits' },
    { value: '820 °C', label: 'TAKEOFF/MAX ITT', highlight: 'warning' },
    { value: '821 – 870 °C', label: 'Transient ITT, 20 seconds', highlight: 'caution' },
    { value: '871 – 1000 °C', label: 'START ITT, 5 seconds', highlight: 'caution' },
    { value: '100%', label: 'TAKEOFF/MAX torque', highlight: 'warning' },
    { value: '101 – 107%', label: 'Transient torque, 5 seconds', highlight: 'caution' },
    { value: '104%', label: 'TAKEOFF/MAX N1', highlight: 'warning' },
    { value: '100% NP', label: 'TAKEOFF/MAX propeller speed', highlight: 'warning' },
    { value: '110% NP', label: 'Transient propeller speed, 20 seconds', highlight: 'caution' },

    { section: 'Auto Start' },
    { value: '3 seconds', label: 'ST READY advisory stays illuminated after the PCL leaves the auto start position. Wait longer than this before AUTO/RESET', highlight: false },
    { value: '10 seconds', label: 'PMU terminates the start if light-off has not occurred after AUTO/RESET (no start)', highlight: 'caution' },
    { value: '940 °C for 2 seconds', label: 'PMU aborts the start (hot start)', highlight: 'caution' },
    { value: '870 °C for 4 seconds', label: 'PMU aborts the start (hot start)', highlight: 'caution' },
    { value: '840 °C for 19 seconds', label: 'PMU aborts the start (hot start)', highlight: 'caution' },
    { value: 'Less than 50% of normal', label: 'N1 acceleration rate to idle at which the PMU aborts the start (hung start)', highlight: 'caution' },
    { value: 'Approximately 50% N1', label: 'Starter and igniters deenergized. Boost pump deactivated if fuel pressure is above 10 psi', highlight: false },
    { value: '60% N1', label: 'PCL may be advanced to IDLE at or above', highlight: false },

    { section: 'Manual Abort' },
    { value: '1000 °C', label: 'ITT rate of increase appears likely to exceed (hot start)', highlight: 'warning' },
    { value: '871 – 1000 °C for > 5 seconds', label: 'ITT appears likely to remain between', highlight: 'warning' },
    { value: '10 seconds', label: 'No rise of ITT after fuel flow indications (no start)', highlight: 'warning' },
    { value: '12.88 volts', label: 'BATT BUS warning may illuminate prior to MFD failure', highlight: 'warning' },

    { section: 'Starter' },
    { value: 'Four 20-second cycles', label: 'Starter duty cycle', highlight: 'warning' },
    { value: '30 sec, 2 min, 5 min, 30 min', label: 'Cooling period after the first, second, third and fourth cycle', highlight: false },

    { section: 'Airstart' },
    { value: '125 – 200 KIAS', label: 'Airstart envelope, sea level to 15,000 feet', highlight: false },
    { value: '135 – 200 KIAS', label: 'Airstart envelope, 15,001 to 20,000 feet', highlight: false },
    { value: '13% N1', label: 'Minimum N1 before the PCL leaves OFF', highlight: false },
    { value: '5 seconds', label: 'Discontinue the airstart if N1 does not rise within', highlight: 'caution' },
    { value: 'Approximately 67% N1', label: 'N1 must stabilize before the PCL moves above IDLE', highlight: 'warning' },
    { value: '40 seconds', label: 'Useful power available after starter engagement', highlight: false },
    { value: 'In excess of 1200 feet', label: 'Altitude typically lost for each attempt', highlight: false },
    { value: '2000 feet AGL', label: 'Do not delay ejection while attempting an airstart below', highlight: 'warning' },

    { section: 'PMU' },
    { value: '32 VAC', label: 'Permanent magnet alternator supply to the PMU', highlight: false },
    { value: '40 – 50% NP', label: 'Below this, or when the PMA fails, the PMU switches to the 28 VDC battery bus', highlight: false },
    { value: 'Above 10,000 feet PA', label: 'PMU raises N1 to maintain NP above 80%', highlight: false },
    { value: '96 °C, 121 °C', label: 'IOAT above which the PMU defaults to 121 °C, IOAT above which the PMU goes offline', highlight: 'caution' },
    { value: '820 °C', label: 'ITT at or above which turning the PMU switch OFF may exceed ITT limits', highlight: 'caution' },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
//  EICAS
// ─────────────────────────────────────────────────────────────────────────────

export const ENGINE_EICAS = {
  heading: 'Engine EICAS Messages',
  items: [
    {
      label: 'PMU FAIL',
      color: 'warning',
      cause: 'PMU has failed or gone offline. With PMU STATUS, the PMU is in manual mode.',
      response: 'Execute PMU FAILURE.',
    },
    {
      label: 'EDM FAIL',
      color: 'warning',
      cause: 'Engine data manager has failed. All EDM data is unavailable.',
      response: 'Execute ENGINE DATA MANAGER FAIL.',
    },
    {
      label: 'CHIP',
      color: 'warning',
      cause: 'Chip detector in the reduction gearbox has detected ferrous material in the oil.',
      response: 'Execute CHIP DETECTOR WARNING.',
    },
    {
      label: 'GEN',
      color: 'warning',
      cause: 'Generator is off line. Illuminates while the starter is in use.',
      response: 'Normal for start. In flight, execute GENERATOR INOPERATIVE.',
    },
    {
      label: 'PMU STATUS',
      color: 'caution',
      cause: 'PMU fault with the PMU still on line, or a weight-on-wheels switch discrepancy.',
      response: 'Execute PMU FAULT.',
    },
    {
      label: 'ST READY',
      color: 'advisory',
      cause: 'PCL is in the auto start position and the PMU will control and protect the start.',
      response: 'Normal for start. If it extinguishes during the start, execute ABORT START PROCEDURE.',
    },
    {
      label: 'IGN SEL',
      color: 'advisory',
      cause: 'IGNITION switch is ON, or the igniters are activated for an auto start.',
      response: 'Normal for start. If it remains continuously illuminated, notify maintenance after the mission.',
    },
    {
      label: 'BOOST PUMP',
      color: 'advisory',
      cause: 'Boost pump running: switch ON, low pressure switch with the PCL above IDLE, or any time the starter is activated.',
      response: 'Normal for start.',
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
//  EMERGENCY PROCEDURES
//  The diagram passes conditionalSteps, which turns a line starting "If" or ending
//  ":" into an unnumbered condition.
// ─────────────────────────────────────────────────────────────────────────────

export const ENGINE_EPS = {
  heading: 'Engine Emergency Procedures',
  items: [
    {
      title: 'ABORT START PROCEDURE',
      subtitle: 'Step 1 is a memory item',
      memory: true,
      indications: [
        'ITT rate of increase appears likely to exceed 1000 °C (hot start).',
        'ITT appears likely to remain between 871-1000 °C for > 5 seconds.',
        'Normal N1 increase is halted (hung start).',
        'No rise of ITT is evident within 10 seconds after fuel flow indications (no start).',
        'Red BATT BUS warning message illuminates during the start sequence.',
        'PCL is moved or the ST READY green advisory message extinguishes during the start sequence.',
      ],
      procedure: [
        'PCL — OFF; OR STARTER SWITCH — AUTO/RESET.',
        'Perform Motoring Run Procedure.',
      ],
    },
    {
      title: 'MOTORING RUN PROCEDURE',
      subtitle: 'After any aborted start during which fuel was introduced',
      procedure: [
        'PCL — OFF.',
        'IGNITION switch — NORM.',
        'Propeller area — Clear.',
        'STARTER switch — MANUAL for 20 seconds.',
        'STARTER switch — NORM.',
      ],
    },
    {
      title: 'EMERGENCY ENGINE SHUTDOWN ON THE GROUND',
      subtitle: 'Critical Action Procedure — all three steps are memory items',
      memory: true,
      indications: [
        'Engine fire, prop strike, or chip light.',
        'Aircraft appears likely to depart the prepared surface.',
        'Any other serious ground emergency.',
      ],
      procedure: [
        'PCL — OFF.',
        'FIREWALL SHUTOFF HANDLE — PULL.',
        'EMERGENCY GROUND EGRESS — AS REQUIRED.',
      ],
    },
    {
      title: 'ENGINE FAILURE IMMEDIATELY AFTER TAKEOFF (SUFFICIENT RUNWAY REMAINING STRAIGHT AHEAD)',
      subtitle: 'Critical Action Procedure — all four steps are memory items',
      memory: true,
      indications: [
        'Total loss of power.',
        'Fairly rapid reduction in airspeed.',
      ],
      procedure: [
        'AIRSPEED — 110 KNOTS (MINIMUM).',
        'PCL — AS REQUIRED.',
        'EMER LDG GR HANDLE — PULL (AS REQUIRED).',
        'FLAPS — AS REQUIRED.',
      ],
    },
    {
      title: 'ENGINE FAILURE DURING FLIGHT',
      subtitle: 'Critical Action Procedure — all six steps are memory items',
      memory: true,
      indications: [
        'Loss of power and airspeed.',
        'Rapid decay in N1, torque, and ITT.',
        'Propeller movement towards feather due to loss of oil pressure.',
        'N1 indicates 0% within approximately 5 seconds. N1 does not indicate speeds below 8%.',
        'GEN, FUEL PX, and OIL PX warnings, followed by the OBOGS FAIL warning. PMU FAIL and CKPT PX may illuminate.',
      ],
      procedure: [
        'ZOOM/GLIDE — 125 KNOTS (MINIMUM).',
        'PCL — OFF.',
        'INTERCEPT ELP.',
        'AIRSTART — ATTEMPT IF WARRANTED.',
        'If conditions do not warrant an airstart:',
        'FIREWALL SHUTOFF HANDLE — PULL.',
        'EXECUTE FORCED LANDING OR EJECT.',
      ],
    },
    {
      title: 'IMMEDIATE AIRSTART (PMU NORM)',
      subtitle: 'Steps 1 to 9 are memory items',
      memory: true,
      procedure: [
        'PCL — OFF.',
        'STARTER SWITCH — AUTO/RESET.',
        'PCL — IDLE, ABOVE 13% N1.',
        'ENGINE INSTRUMENTS — MONITOR ITT, N1, AND OIL PRESSURE.',
        'If airstart is unsuccessful:',
        'PCL — OFF.',
        'FIREWALL SHUTOFF HANDLE — PULL.',
        'EXECUTE FORCED LANDING OR EJECT.',
        'If airstart is successful:',
        'PCL — AS REQUIRED AFTER N1 REACHES IDLE RPM (APPROXIMATELY 67% N1).',
        'PEL — EXECUTE.',
        'Confirm BOOST PUMP switch — ON, IGNITION switch — ON.',
        'STARTER switch — NORM.',
        'BLEED AIR INFLOW switch — NORM.',
        'GEN switch — Verify ON, reset if necessary.',
        'OBOGS — As required.',
      ],
    },
    {
      title: 'UNCOMMANDED POWER CHANGES / LOSS OF POWER / UNCOMMANDED PROPELLER FEATHER',
      subtitle: 'Critical Action Procedure — all nine steps are memory items',
      memory: true,
      indications: [
        'Uncommanded reduction in power or thrust, power surges, or uncontrollable high power.',
        'Lower than expected fuel flow, uncommanded decrease in N1.',
        'Feathering: rapid reduction in NP with high torque, more propeller noise, loss of thrust, vibrations.',
      ],
      procedure: [
        'PCL — MID RANGE.',
        'PMU SWITCH — OFF.',
        'PROP SYS CIRCUIT BREAKER (LEFT FRONT CONSOLE) — PULL, IF NP STABLE BELOW 40%.',
        'PCL — AS REQUIRED.',
        'If power is sufficient for continued flight:',
        'PEL — EXECUTE.',
        'If power is insufficient to complete PEL:',
        'PROP SYS CIRCUIT BREAKER — RESET, AS REQUIRED.',
        'PCL — OFF.',
        'FIREWALL SHUTOFF HANDLE — PULL.',
        'EXECUTE FORCED LANDING OR EJECT.',
      ],
    },
    {
      title: 'COMPRESSOR STALLS',
      subtitle: 'Critical Action Procedure — all seven steps are memory items',
      memory: true,
      indications: [
        'Abnormal engine noise: loud bangs, backfires, or engine sputtering.',
        'Increasing ITT, decreasing N1 and torque, possibly followed by fluctuations.',
        'Flames and/or smoke may be visible from the exhaust stacks.',
      ],
      procedure: [
        'PCL — SLOWLY RETARD BELOW STALL THRESHOLD.',
        'DEFOG SWITCH — ON.',
        'PCL — SLOWLY ADVANCE (AS REQUIRED).',
        'If power is sufficient for continued flight:',
        'PEL — EXECUTE.',
        'If power is insufficient to complete PEL:',
        'PCL — OFF.',
        'FIREWALL SHUTOFF HANDLE — PULL.',
        'EXECUTE FORCED LANDING OR EJECT.',
      ],
    },
    {
      title: 'FIRE IN FLIGHT',
      subtitle: 'Critical Action Procedure — all five steps are memory items',
      memory: true,
      indications: [
        'FIRE annunciator illuminated.',
        'Confirmed by one or more of: smoke; flames; engine vibration; unusual sounds; high ITT; fluctuating oil pressure, oil temperature, or hydraulic pressure.',
      ],
      procedure: [
        'If fire is confirmed:',
        'PCL — OFF.',
        'FIREWALL SHUTOFF HANDLE — PULL.',
        'If fire is extinguished:',
        'FORCED LANDING — EXECUTE.',
        'If fire does not extinguish or forced landing is impractical:',
        'EJECT (BOTH).',
        'If fire is not confirmed:',
        'PEL — EXECUTE.',
      ],
    },
    ...OIL_EPS.items,
    {
      title: 'PMU NORM AIRSTART',
      subtitle: 'The primary airstart. Use PMU OFF AIRSTART if the PMU FAIL message is present',
      procedure: [
        'PCL — OFF.',
        'Confirm START, IGN, BOOST PUMP, and PMU circuit breakers (left front console) — In, FIREWALL SHUTOFF handle — Down.',
        'BLEED AIR INFLOW switch — OFF.',
        'BOOST PUMP switch — ON.',
        'IGNITION switch — ON.',
        'STARTER switch — AUTO/RESET.',
        'PCL — IDLE, above 13% N1.',
        'Engine instruments — Monitor ITT, N1, and oil pressure.',
        'If airstart is unsuccessful:',
        'PCL — OFF.',
        'FIREWALL SHUTOFF handle — Pull.',
        'Execute Forced Landing or Eject.',
        'If airstart is successful:',
        'PCL — As required after N1 reaches IDLE RPM (approximately 67% N1).',
        'STARTER switch — NORM.',
        'GEN switch — Verify ON, reset if necessary.',
        'BLEED AIR INFLOW switch — NORM.',
        'OBOGS — As required.',
        'PEL — Execute.',
      ],
    },
    {
      title: 'PMU OFF AIRSTART',
      subtitle: 'With the PMU FAIL warning illuminated. The igniters must be selected manually',
      procedure: [
        'PCL — OFF.',
        'PMU switch — OFF.',
        'Confirm START, IGN, and BOOST PUMP circuit breakers (left front console) — In, FIREWALL SHUTOFF handle — Down.',
        'BLEED AIR INFLOW switch — OFF.',
        'BOOST PUMP switch — ON.',
        'IGNITION switch — ON.',
        'STARTER switch — MANUAL.',
        'PCL — At 13% N1 minimum, advance to obtain initial fuel flow, then slowly to IDLE.',
        'Engine instrument — Monitor ITT, N1, and oil pressure.',
        'If airstart is unsuccessful:',
        'PCL — OFF.',
        'FIREWALL SHUTOFF handle — Pull.',
        'Execute Forced Landing or Eject.',
        'If airstart is successful:',
        'PCL — As required after N1 reaches IDLE RPM (approximately 67% N1).',
        'STARTER switch — NORM.',
        'GEN switch — Verify ON, reset if necessary.',
        'BLEED AIR INFLOW switch — NORM.',
        'OBOGS — As required.',
        'PEL — Execute.',
      ],
    },
    {
      title: 'PMU FAILURE',
      subtitle: 'PMU FAIL warning and PMU STATUS caution together',
      indications: [
        'Simultaneous illumination of PMU FAIL warning and PMU STATUS caution.',
        'Possible step change in engine power.',
      ],
      procedure: [
        'PCL — Minimum practical for flight.',
        'PMU switch — OFF.',
        'To reset PMU:',
        'IGN, START, and PMU circuit breakers (left front console) — Check and reset if necessary.',
        'PMU switch — NORM (Attempt second reset if necessary).',
        'If PMU reset is unsuccessful:',
        'PMU switch — OFF.',
        'Land as soon as practical.',
      ],
    },
    {
      title: 'PMU FAULT',
      subtitle: 'PMU STATUS caution with the PMU FAIL warning extinguished',
      procedure: [
        'On ground:',
        'PMU switch — OFF, then NORM.',
        'Inflight, the PMU has detected a discrepancy in the weight-on-wheels switch. A reset is not possible:',
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
//  COMPONENT DETAIL (InfoModal)
//
//  One record per click target. A part with only a title names itself on hover and
//  opens nothing. Photos live in public/systems/engine/, cropped from the T6BDriver
//  propulsion deck.
// ─────────────────────────────────────────────────────────────────────────────

const P = '/systems/engine/';

export const ENGINE_INFO = {

  // ── Gas path, in the order the air goes through it ──────────────────────────

  airinlet: {
    title: 'Engine Air Inlet and Inertial Separator',
    items: [
      'Inlet air travels rearward through the intake duct and inertial separator before it reaches the compressor inlet.',
      'The air makes a 90 degree bend into the compressor inlet. Heavy particles cannot, drop to the bottom of the duct and leave through the exit ports on both sides of the cowling.',
    ],
    photos: [
      { src: `${P}inlet.webp`, caption: 'Engine air inlet' },
      { src: `${P}inertial.webp`, caption: 'Inertial separator exit ports' },
    ],
  },

  compressorinlet: {
    title: 'Compressor Inlet',
    items: [
      'An annular plenum chamber formed by the compressor inlet case. The inlet encircles the entire engine.',
      'A screen protects the compressor from FOD.',
    ],
    photos: [
      { src: `${P}compinletleft.webp`, caption: 'Compressor inlet (covered), left side' },
      { src: `${P}compinletright.webp`, caption: 'Compressor inlet (covered), right side' },
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  axialcompressor: {
    title: 'Axial Compressor',
    items: [
      'Four stages. Axial flow is highly efficient and provides high mass flow rates, and takes multiple stages to reach higher pressures.',
      'The starter directly rotates the compressor for initial air flow into the engine.',
    ],
    photos: [
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  centrifugalcompressor: {
    title: 'Centrifugal Compressor',
    items: [
      'One stage, the fifth and last. Accelerates the flow by slinging air outward, which also increases pressure.',
      'The air leaves forward through diffuser tubes, where air velocity is converted into static pressure, then through straightening vanes to the annulus surrounding the combustion chamber.',
    ],
    photos: [
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  p3bleed: {
    title: 'P3 Bleed Air',
    items: [
      'Bleed air is tapped from the compressor section at the left and right P3 ports.',
      'The left port supplies OBOGS, anti-G and the canopy pressurization seal. The right port supplies the ECS.',
    ],
  },

  combustionchamber: {
    title: 'Combustion Chamber',
    items: [
      'Mixes fuel with compressed air and ignites the mixture.',
      'Uses compressed air as a cooling barrier between the flame and the chamber wall.',
    ],
    photos: [
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  fuelnozzle: {
    title: 'Fuel Nozzles',
    items: [
      '14 manifold adapters surround the gas generator case. Each contains a fuel spray nozzle that protrudes into the combustion chamber.',
      'The flow divider routes fuel to them through primary and secondary delivery tubes.',
    ],
  },

  igniter: {
    title: 'Igniters and Exciter Box',
    items: [
      'Two igniters, at the 4 and 9 o\'clock positions, provide the spark for combustion. The exciter box converts low voltage to high voltage and the igniter cables carry it to each igniter.',
      'IGNITION switch NORM: the PMU energizes and deenergizes the igniters as required. ON: the igniters fire continuously.',
      'Green IGN SEL illuminates when the switch is ON or the igniters are activated for an auto start. IGN circuit breaker, battery bus.',
    ],
    photos: [
      { src: `${P}exciter.webp`, caption: 'Exciter box' },
      { src: `${P}igniter9.webp`, caption: '9 o\'clock igniter and igniter cable' },
      { src: `${P}igniter4.webp`, caption: '4 o\'clock igniter' },
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  itt: {
    title: 'Interstage Turbine Temperature (ITT)',
    items: [
      'The temperature of the gases present between the compressor turbine and the power turbine.',
      'Red radial 820 °C. In start mode the red radial is 1000 °C.',
    ],
  },

  compressorturbine: {
    title: 'Compressor Turbine',
    items: [
      'Single stage. Extracts power from the expanding gases to drive the compressor, on a common shaft with the compressor impellers.',
    ],
    photos: [
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  powerturbine: {
    title: 'Power Turbines',
    items: [
      'Two stages. Use the expanding gases from the gas generator section to produce power, and turn opposite the compressor turbine.',
      'Free turbine: there is no mechanical connection to the gas generator section. The power turbine shaft drives the reduction gearbox at over 30,000 RPM.',
    ],
    photos: [
      { src: `${P}sections.webp`, caption: 'Power turbine section, gas generation section and accessory compartment' },
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  exhaustcase: {
    title: 'Exhaust Case and Exhaust Stacks',
    items: [
      'Exhaust gas flows out sideways, then is ejected rearward through the exhaust stacks, augmenting thrust produced by the propeller.',
    ],
    photos: [
      { src: `${P}exhaust.webp`, caption: 'Exhaust stack' },
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  // ── Power section ───────────────────────────────────────────────────────────

  rgb: {
    title: 'Reduction Gearbox (RGB)',
    items: [
      'Two-stage planetary reduction drive: over 30,000 RPM at the power turbine shaft to 2000 RPM at the propeller.',
      'Carries the torque probe, PIU and PMA on top and the chip detector on the bottom. The air conditioning compressor is on the right side.',
      'Engine power output is measured by the torque produced by the reduction gearbox.',
    ],
    photos: [
      { src: `${P}rgb1.webp`, caption: 'Reduction gearbox: torque probe, PIU and AC compressor' },
      { src: `${P}rgb2.webp`, caption: 'Reduction gearbox: torque probe, PIU, PMA and chip detector' },
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  torqueprobe: {
    title: 'Phase Shift Torque Probe',
    items: [
      'Mounted on the reduction gearbox. Engine power output is measured by the torque produced by the reduction gearbox.',
    ],
    photos: [
      { src: `${P}rgb1.webp`, caption: 'Torque probe on the reduction gearbox' },
    ],
  },

  piu: {
    title: 'Propeller Interface Unit (PIU)',
    items: [
      'On top of the reduction gearbox. Regulates oil to the propeller pitch change mechanism in response to power requests from the PMU.',
      'Contains the backup mechanical overspeed governor, which holds 100 ±2% NP if the PMU is off or fails.',
    ],
    photos: [
      { src: `${P}rgb1.webp`, caption: 'PIU on top of the reduction gearbox' },
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  pma: {
    title: 'Permanent Magnet Alternator (PMA)',
    items: [
      'Mounted on the reduction gearbox. Supplies 32 VAC to the PMU, which converts it to DC.',
      'Below 40-50% NP, or when the PMA fails, the PMU switches to the 28 VDC battery bus.',
    ],
    photos: [
      { src: `${P}rgb2.webp`, caption: 'PMA on the reduction gearbox' },
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  chipdetector: {
    title: 'Chip Detector',
    items: [
      'Mounted on the bottom of the reduction gearbox. Detects ferrous material in the oil.',
      'Illuminates the red CHIP warning on the EICAS, indicating oil contamination.',
    ],
    photos: [
      { src: `${P}rgb2.webp`, caption: 'Chip detector under the reduction gearbox' },
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  propshaft: {
    title: 'Propeller Shaft',
    items: [
      'Driven by the reduction gearbox at 2000 RPM (100% NP). A flange at the end mounts the propeller.',
      'The propeller automatically unfeathers during the start as engine oil pressure rises.',
    ],
    photos: [
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  // ── Accessory section ───────────────────────────────────────────────────────

  agb: {
    title: 'Accessory Gearbox and Oil Tank',
    items: [
      'At the rear of the engine, driven by the compressor shaft.',
      'Runs the starter/generator, hydraulic pump, engine-driven low pressure fuel pump, oil pumps, external oil scavenge pump and the FMU.',
    ],
    photos: [
      { src: `${P}accleft.webp`, caption: 'Accessory compartment, left side' },
      { src: `${P}accleft2.webp`, caption: 'Accessory compartment, left side: the pumps on the accessory gearbox' },
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  startergen: {
    title: 'Starter/Generator',
    items: [
      'Directly connected to the compressor by a rod. As a starter it provides the initial turning of the compressor. With the engine running the rod drives it as a generator.',
      'STARTER switch AUTO/RESET is spring loaded to NORM, and engages the starter and energizes the ignition system. MANUAL engages the starter until the switch is moved back to NORM.',
      'There is no starter light. The GEN warning illuminates while it is a starter. START circuit breaker, battery bus.',
      'Four 20-second cycles. Cool 30 seconds, 2 minutes, 5 minutes, then 30 minutes.',
    ],
    photos: [
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  fmu: {
    title: 'Fuel Management Unit (FMU) and Fuel Pump',
    short: 'FMU',      // the name shown on hover, where the full title does not fit
    items: [
      'On the accessory gearbox. Meters fuel to the engine.',
      'The front PCL is connected to it two ways: electrically through the PMU, and mechanically by a flexible cable.',
      'With the PMU off, the pilot governs the engine directly through the PCL to the FMU, with no limit protection.',
    ],
    photos: [
      { src: `${P}accbottom.webp`, caption: 'FMU and the flexible cable from the PCL' },
      { src: `${P}accright.webp`, caption: 'Accessory compartment, right side' },
      { src: `${P}overview.webp`, caption: 'PT6A-68 engine' },
    ],
  },

  // ── Control ─────────────────────────────────────────────────────────────────

  pmu: {
    title: 'Power Management Unit (PMU)',
    items: [
      'Processes power requests from the PCL and sends them electronically to the FMU. Keeps the engine and propeller within limits and gives a near-linear power response between IDLE and MAX.',
      'Auto start: activates the starter, boost pump and igniters, and adds fuel at the proper N1 speed. On the ground it aborts a no start, hung start or hot start while ST READY is illuminated.',
      'Ground mode idles at 60-61% N1, flight mode at 67% N1 (min), switched by the weight-on-wheels switches.',
      'Powered by the PMA. Below 40-50% NP, or when the PMA fails, by the 28 VDC battery bus.',
    ],
  },

  edm: {
    title: 'Engine Data Manager (EDM)',
    items: [
      'In the right avionics bay. Monitors engine operating parameters and illuminates the appropriate EICAS displays.',
      'Sends engine data on two channels. One bad output shows EDM A INOP or EDM B INOP on the ground. EDM FAIL illuminates if the EDM fails.',
    ],
    photos: [
      { src: `${P}edm.webp`, caption: 'EDM, right avionics bay' },
    ],
  },

  pcl: {
    title: 'Power Control Lever (PCL)',
    items: [
      'The auto start position is about half way between OFF and IDLE and is not marked. ST READY illuminates there.',
      'Advance to IDLE at or above 60% N1, past two audible clicks. The cutoff gate then prevents an inadvertent shutdown: the finger lift must be raised to move the PCL aft of IDLE.',
      'PCL to OFF stops fuel flow and feathers the propeller.',
    ],
  },

  starterswitch: {
    title: 'STARTER Switch',
    items: [
      'AUTO/RESET, NORM and MANUAL. Momentarily selecting AUTO/RESET with ST READY illuminated starts the fully automatic start sequence. Selecting it again aborts the start.',
      'MANUAL is over a detent and is not spring loaded: the starter stays engaged until the switch is moved back to NORM.',
    ],
  },

  ignitionswitch: {
    title: 'IGNITION Switch',
    items: [
      'The IGNITION switch, located in both cockpits, has two positions: NORM and ON.',
      'During an auto start or normal operation with the ignition switch set to NORM, the PMU will energize and de-energize the igniters as required.',
      'When the IGNITION switch is set to ON or when the igniters are activated for an auto start, a green IGN SEL annunciator is illuminated.',
    ],
  },

  fire: {
    title: 'Fire Warning System',
    items: [
      'Two sensor tubes (fire loop 1 and fire loop 2) in the engine compartment. Each responds to average temperature along the tube and to localized temperature at any point.',
      'The responder assembly senses the rise in gas pressure and illuminates the FIRE annunciator: upper half is loop 1, lower half is loop 2. The master warning flashes and the aural tone sounds.',
      'A fire warning light with no accompanying indication is not a confirmed fire.',
    ],
    photos: [
      { src: `${P}firewarning.webp`, caption: 'Responder assembly and sensor tubes' },
    ],
  },
};
