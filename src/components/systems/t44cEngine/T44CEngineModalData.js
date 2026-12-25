// ─────────────────────────────────────────────────────────────────────────────
//  T-44C Engines: modal content (rendered by the shared BriefingModal and InfoModal)
//
//  A study reference, not a substitute for the publication. Figures and behaviour are
//  NATOPS §2.1 (Engines), §2.2 (Starting System), §2.3 (Engine Ignition System), §2.4
//  (Oil Supply System), §2.5 (Engine Fire Detection System), Figure 4.2-1 (Instrument
//  Markings) and Figure 4.3-1 (Engine Operating Limitations); the lights are Figure
//  12.2-1. Part descriptions NATOPS does not give are from the P-564 Systems Course
//  handout (Ch. 3). Where the two disagree, NATOPS wins.
//
//  EP entries carry the procedure's steps only, from NATOPS Ch. 13 and 15. The notes,
//  warnings and cautions are left out: go to the publication for those.
// ─────────────────────────────────────────────────────────────────────────────

export const T44C_ENGINE_VERBATIM = {
  heading: 'Engines NATOPS Intro',
  quote: `"The aircraft is powered by two PT6A-34B turboprop engines rated at 550 shaft horsepower. This engine is a reverse flow, free turbine type, employing a three-stage axial and a single-stage centrifugal compressor assembled as an integral unit. A circular screen bolted around the air intake at the rear of the gas generator case precludes foreign object ingestion by the compressor. The engine-driven accessories, other than the propeller governor, and propeller reversing controls are mounted on the accessory gearbox and are driven from the compressor shaft. The oil tank, filler cap, and dipstick are an integral part of the accessory section."`,
};

// Red for a limit, amber for a threshold that asks for attention.
export const T44C_ENGINE_NUMBERS = {
  heading: 'Engine Numbers',
  items: [
    { section: 'Engine' },
    { value: '550 shp', label: 'Rating of each PT6A-34B', highlight: false },
    { value: '3 + 1', label: 'Three-stage axial and single-stage centrifugal compressor', highlight: false },
    { value: '15:1', label: 'Total reduction of the two-stage planetary reduction gearing', highlight: false },
    { value: '14', label: 'Fuel spray nozzles on a common manifold', highlight: false },
    { value: '2', label: 'Igniter plugs', highlight: false },
    { value: '14 quarts', label: 'Oil system capacity per engine: oil tank, lines and oil cooler', highlight: false },

    { section: 'Idle' },
    { value: '51 to 54%', label: 'N1 at LOW IDLE, normally (a minimum of 51 percent)', highlight: false },
    { value: '70 to 73%', label: 'N1 at HI IDLE, normally (a minimum of 70 percent)', highlight: false },
    { value: '83%', label: 'Idle N1 may be as high as this on the ground above 3,500 feet pressure altitude', highlight: false },
    { value: '900 to 1,100 rpm', label: 'Propeller rpm with the power levers at idle and condition levers at low idle', highlight: false },

    { section: 'Starting' },
    { value: '40 seconds', label: 'Starter on; then 60 seconds off for two cycles, and 30 minutes off after the third', highlight: 'warning' },
    { value: '1,090 °C', label: 'Maximum ITT, starting; time limited to two seconds', highlight: 'warning' },
    { value: '925 °C', label: 'If ITT is likely to exceed this, discontinue the start', highlight: true },
    { value: '10 seconds', label: 'No rise in ITT within this of selecting LOW IDLE: Abnormal Start', highlight: true },
    { value: '700 amperes', label: 'Approximate starter draw at first, dropping to approximately 300 as the engine reaches 20-percent N1', highlight: false },

    { section: 'Limits' },
    { value: '790 °C', label: 'Maximum ITT: maximum allowable, maximum continuous and maximum reverse', highlight: 'warning' },
    { value: '685 °C', label: 'Maximum ITT at LO-IDLE', highlight: true },
    { value: '850 °C', label: 'Maximum ITT, acceleration (2 seconds)', highlight: true },
    { value: '1,315 lb-ft', label: 'Maximum torque at 2,200 rpm', highlight: 'warning' },
    { value: '1,520 lb-ft', label: 'Maximum torque at 1,900 rpm', highlight: 'warning' },
    { value: '101.5%', label: 'Maximum N1', highlight: 'warning' },
    { value: '2,200 rpm', label: 'Maximum propeller rpm', highlight: 'warning' },
    { value: '5 minutes', label: 'Time limit on maximum allowable power', highlight: true },

    { section: 'Oil' },
    { value: '85 to 100 psi', label: 'Normal oil pressure at power settings above 72% N1', highlight: false },
    { value: '85 psi', label: 'Oil pressure below this is undesirable: completion of the flight only, at a reduced power setting', highlight: true },
    { value: '40 psi', label: 'Minimum oil pressure. Below it: engine shutdown on the ground; in flight, shutdown or minimum power until a landing can be made', highlight: 'warning' },
    { value: '10 to 99 °C', label: 'Normal oil temperature', highlight: false },
    { value: '99 °C', label: 'Maximum oil temperature', highlight: 'warning' },

    { section: 'Automatic Systems' },
    { value: '410 ±50 lb-ft', label: 'Torque below which an armed autoignition system energizes the igniters', highlight: true },
    { value: '62%', label: 'Approximate N1 at which the compressor progressive bleed valve starts to close', highlight: false },
    { value: '75%', label: 'Approximate N1 by which the compressor progressive bleed valve is fully closed', highlight: false },
    { value: '70 °F', label: 'Fuel temperature above which the oil to fuel heater starts to close its core valve', highlight: false },
    { value: '90 °F', label: 'Fuel temperature at which the oil bypasses the heater core', highlight: false },
    { value: '10 hours', label: 'Limit on the engine-driven fuel pump without electric fuel pump pressure (suction lift)', highlight: 'warning' },
  ],
};

export const T44C_ENGINE_ANNUNCIATORS = {
  heading: 'Engine Annunciator Lights',
  items: [
    {
      label: 'LH / RH FIRE',
      color: 'warning',
      cause: 'Indicates engine compartment fire on affected engine.',
      response: 'EMERGENCY SHUTDOWN ON DECK or ENGINE FIRE.',
    },
    {
      label: 'L / R CHIP DETECT',
      color: 'warning',
      cause: 'Metal particles on magnetic plug in reduction gearbox.',
      response: 'CHIP DETECTOR LIGHT ILLUMINATED. On deck, shut down the affected engine.',
    },
    {
      label: 'LH / RH IGN IND',
      color: 'caution',
      cause: 'Confirms igniter system is receiving electrical power.',
      response: '',
    },
    {
      label: 'LH / RH AUTOIGNITION ARMED',
      color: 'advisory',
      cause: 'Indicates appropriate ignition system is armed.',
      response: '',
    },
  ],
};

export const T44C_ENGINE_EPS = {
  heading: 'Engine Emergency Procedures',
  items: [
    {
      title: 'ABNORMAL START',
      subtitle: 'If ITT rate of increase appears likely to exceed 925 °C or no rise in ITT is evident within 10 seconds after selecting LOW IDLE with the condition lever.',
      memory: true,
      procedure: [
        'Condition lever — FUEL CUTOFF (note ITT decrease to below 790 °C).',
        'Starter — Starter only (for the remainder of the 40 seconds).',
        'Starter — OFF (at 40 seconds).',
      ],
    },
    {
      title: 'EMERGENCY SHUTDOWN ON DECK',
      subtitle: 'If an emergency situation dictates immediate discontinuation of engine operation such as fire, fire warning light, brake fire, flameout on deck, etc.',
      memory: true,
      procedure: [
        'Stop the aircraft and set the parking brake.',
        'Condition lever(s) — FUEL CUTOFF.',
        'In case of confirmed/suspected fire or fuel leak, continue checklist. If not, secure remaining engine using Secure Checklist.',
        'Firewall valves — CLOSED.',
        'Boost pumps — OFF.',
        'Fire extinguisher — As required.',
        'AUX BATT Switch — OFF.',
        'Gangbar — OFF.',
        'Evacuate aircraft.',
      ],
    },
    {
      title: 'EMERGENCY SHUTDOWN CHECKLIST',
      subtitle: 'In the event engine failure or unexpected flameout occurs, an emergency shutdown should be performed.',
      memory: true,
      indications: [
        'A flameout condition is indicated by a drop in ITT, torque, and turbine rpm.',
      ],
      procedure: [
        'Power lever — IDLE.',
        'Prop lever — FEATHER.',
        'Condition lever — FUEL CUTOFF.',
        'In case of confirmed/suspected fire or fuel leak, continue checklist. If not, proceed to Step 7 and continue the checklist as time permits.',
        'Firewall valve — CLOSED.',
        'Fire extinguisher — As required.',
        'Bleed air valve — CLOSED.',
      ],
    },
    {
      title: 'ENGINE FIRE',
      subtitle: 'Confirm if possible that fire actually exists by checking engine instruments and nacelles. Even if no secondary indications are observed, consideration should be given to shutdown of the affected engine.',
      memory: false,
      indications: [
        'Illumination of the FIRE warning light is usually the first indication of engine compartment fire.',
      ],
      procedure: [
        'If fire is confirmed or secondary indications are noted:',
        'Emergency Shutdown Checklist — Execute.',
      ],
    },
    {
      title: 'CHIP DETECTOR LIGHT ILLUMINATED',
      subtitle: 'Illumination (or flicker) of the CHIP DETECT light indicates that metal particles may be present in the prop reduction gearbox.',
      memory: false,
      indications: [
        'L or R CHIP DETECT light.',
        'Secondary indications include, but are not limited to, fluctuating or abnormal oil pressure or temperature.',
      ],
      procedure: [
        'Check for secondary indications.',
        'If secondary indications exist:',
        'Emergency Shutdown Checklist — Execute.',
        'Land as soon as possible.',
        'If secondary indications do not exist:',
        'Engine may be used at the discretion of the aircraft commander for situations requiring power.',
        'Land as soon as possible.',
      ],
    },
    {
      title: 'OIL SYSTEM FAILURE',
      subtitle: 'An oil pressure indication below 85 psi is undesirable and should be tolerated only for the completion of the flight. Oil pressure below 40 psi and/or temperature that exceeds 99 °C is unsafe.',
      memory: false,
      procedure: [
        'Below 85 psi: closely monitor the engine instruments and engine nacelle for secondary indications.',
        'Consideration should be given to shutting down the engine and landing as soon as possible; otherwise, reduce power on the engine and land as soon as practicable.',
        'Below 40 psi and/or above 99 °C: either the engine be shut down or a landing be made as soon as possible using minimum power to sustain flight.',
      ],
    },
    {
      title: 'UNCONTROLLABLE POWER',
      subtitle: 'Power levers have jammed or become unresponsive. If no abnormal secondary indications are detected, consideration should be given to keeping the engine running unless controllability is or becomes a factor. Land as soon as practicable.',
      memory: false,
      procedure: [
        'Prior to landing, the engine should be secured as follows:',
        'Condition lever (affected engine) — FUEL CUTOFF.',
        'Emergency Shutdown Checklist — Execute.',
      ],
    },
    {
      title: 'ENGINE-DRIVEN FUEL PUMP FAILURE',
      subtitle: 'The engine-driven fuel pump will sustain engine operation after failure of the electric boost pump; however, failure of the engine-driven fuel pump will result in flameout.',
      memory: false,
      procedure: [
        'Emergency Shutdown Checklist — Execute.',
      ],
    },
  ],
};

// One record per part. A part with `items` opens a modal; one with a title only is named
// on hover and opens nothing. `photos` are the Systems Course handout's figures, cut as
// printed, and frames of CNATRA's exterior preflight video. `short` is the hover name where the title is long.
export const T44C_ENGINE_INFO = {

  // ── Gas path ───────────────────────────────────────────────────────────────

  airinlet: {
    title: 'Engine Air Inlet',
    items: [
      'Outside air enters the cowling air intake, then flows through a plenum chamber around the engine compressor section and through a screen into the engine.',
      'A circular screen bolted around the air intake at the rear of the gas generator case precludes foreign object ingestion by the compressor.',
      'An inertial separator anti-ice vane in the forward nacelle turns the airflow suddenly before the screen, so water and snow carry on out a bypass duct.',
    ],
    photos: [
      { src: '/systems/t44cengine/engine-air-intake.webp', caption: 'Engine air intake' },
      { src: '/systems/t44cengine/ice-vane.webp', caption: 'Ice vane in the engine air intake' },
    ],
  },
  axialcompressor: {
    title: 'Three-Stage Axial Compressor',
    items: [
      'Air is directed first to the three-stage axial compressor and then the centrifugal compressor, assembled as an integral unit.',
      'Turned by the compressor turbine. Its speed is N1.',
      'When the N1 gauge reads 100%, the compressor speed is 37,500 rpm.',
    ],
  },
  centrifugalcompressor: {
    title: 'Centrifugal Compressor',
    items: [
      'Single stage. Air leaving it is forced through the diffuser vanes and turned 90° into the combustion chamber.',
      'The compression ratio of the whole compressor is 7:1.',
    ],
  },
  bleedvalve: {
    title: 'Compressor Progressive Bleed Valve',
    short: 'Compressor Bleed Valve',
    items: [
      'At the 5-o\'clock position on the center of the engine.',
      'Open at low N1 to reduce compressor pressure between the axial and centrifugal compressor units, which prevents compressor stall at low N1.',
      'Starts to close at approximately 62-percent N1 and is fully closed by approximately 75-percent N1.',
      'When power is reduced, the valve again opens to bleed off excess pressure in the compressor.',
    ],
  },
  combustionchamber: {
    title: 'Combustion Chamber',
    items: [
      'Air is mixed with fuel to form a combustible gas, ignited initially (during engine start) by two igniter plugs that protrude into the chamber.',
      'After starting, the igniter plugs are switched off and combustion continues as long as the proper fuel-to-air ratio is supplied.',
      'The burning gases reverse in direction and pass through nozzle guide vanes to the compressor turbine.',
      'Approximately 25% of the intake air is mixed with fuel and burned.',
    ],
  },
  compressorturbine: {
    title: 'Compressor Turbine',
    items: [
      'Gas flow through it causes rotation of the axial and centrifugal compressors, and through the accessory gearbox the engine-driven accessories.',
      'Not connected to the power turbine. Nothing joins the two but gas.',
    ],
  },
  itt: {
    title: 'Interstage Turbine Temperature (ITT)',
    short: 'ITT Probes',
    items: [
      'Read in the gas between the compressor turbine and the power turbine.',
      '790 °C maximum continuous. 1,090 °C maximum starting, time limited to two seconds.',
      'High ITT at low idle may be decreased by reducing accessory load and/or increasing N1 speed.',
    ],
  },
  powerturbine: {
    title: 'Power Turbine',
    items: [
      'The gas passes through the power turbine and imparts torque for the propeller shaft via the reduction gearing.',
      'At a propeller speed of 2,200 rpm the power turbine is turning at 33,000 rpm. At 1,900 rpm it is turning at 28,500 rpm.',
    ],
  },
  exhaust: {
    title: 'Engine Exhaust',
    items: [
      'After passing through the power turbine, the gas is discharged as exhaust through the exhaust stubs at the front of the engine.',
    ],
    photos: [
      { src: '/systems/t44cengine/engine-left-side.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },

  // ── Power section ──────────────────────────────────────────────────────────

  rgb: {
    title: 'Reduction Gearbox',
    items: [
      'Two-stage planetary reduction gearing providing a total of 15:1 reduction, from the power turbine to the propeller shaft.',
      'The propeller governors, prop tach generator and torque transmitter are on the front section.',
    ],
    photos: [
      { src: '/systems/t44cengine/engine-front-and-accessory-sections.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },
  propshaft: { title: 'Propeller Shaft' },
  torque: {
    title: 'Torque Transmitter',
    items: [
      'On the front section of the engine. Engine oil operates the engine torquemeter system.',
      '1,315 lb-ft maximum at 2,200 rpm and 1,520 lb-ft at 1,900 rpm. Between them the limit varies linearly.',
    ],
    photos: [
      { src: '/systems/t44cengine/engine-front-and-accessory-sections.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },
  chipdetector: {
    title: 'Magnetic Chip Detector',
    items: [
      'A plug in the bottom of the reduction gearbox housing, adjacent to the inlet where oil scavenge from the reduction gearbox commences.',
      'An electrically insulated gap immersed in the oil, functioning as a normally open switch.',
      'A large metal chip or a mass of small particles bridging the gap illuminates the red LH or RH CHIP DETECT light and the fault WARNING light.',
    ],
  },

  // ── Accessory section ──────────────────────────────────────────────────────

  agb: {
    title: 'Accessory Gearbox',
    items: [
      'Driven from the compressor shaft. The engine-driven accessories, other than the propeller governor, are mounted on it.',
      'The oil tank, filler cap, and dipstick are an integral part of the accessory section.',
    ],
    photos: [
      { src: '/systems/t44cengine/engine-compartment.webp', caption: 'Engine compartment, cowling open' },
      { src: '/systems/t44cengine/engine-front-and-accessory-sections.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },
  startergen: {
    title: 'Starter/Generator',
    items: [
      'Drives the compressor section of the engine through the accessory section gearing.',
      'Initially draws approximately 700 amperes, then drops rapidly to approximately 300 amperes as the engine reaches 20-percent N1.',
      'Limited to an operating period of 40 seconds on, 60 seconds off for two cycles, then 40 seconds on, 30 minutes off on the third.',
      'As a generator it gives 250 amperes at 28 Vdc.',
    ],
    photos: [
      { src: '/systems/t44cengine/engine-front-and-accessory-sections.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },
  edfp: {
    title: 'Engine-Driven Fuel Pump',
    items: [
      'Operates anytime the gas generator (N1) is turning and provides sufficient fuel for start, takeoff, and all flight conditions.',
      'Failure of the engine-driven fuel pump will result in flameout.',
      'When not assisted by electric fuel pump pressure (suction lift mode), flight is limited to 10 hours of operation.',
      'Relies upon fuel for self lubrication and cooling.',
    ],
    photos: [
      { src: '/systems/t44cengine/engine-right-side.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },
  fcu: {
    title: 'Fuel Control Unit',
    items: [
      'A hydromechanical computing and metering device that determines the proper fuel schedule for the engine.',
      'Power is controlled by adjusting the N1 speed governor in the fuel control unit. N1 speed is controlled by varying the amount of fuel injected through the fuel nozzles.',
      'The acceleration fuel schedule is altered with inlet temperature to prevent compressor stall and/or excessive turbine temperature.',
    ],
    photos: [
      { src: '/systems/t44cengine/engine-front-and-accessory-sections.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },
  scu: {
    title: 'Engine Start Control Unit',
    short: 'Start Control Unit',
    items: [
      'A mechanical fuel control valve operated by the condition lever.',
      'As the condition lever is advanced out of the FUEL CUTOFF position, the valve opens allowing fuel to enter the primary fuel manifold.',
      'Placing the condition lever in FUEL CUTOFF closes the valve terminating fuel supply to the fuel manifold.',
    ],
    photos: [
      { src: '/systems/t44cengine/engine-front-and-accessory-sections.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },
  fuelheater: {
    title: 'Oil to Fuel Heater',
    items: [
      'Utilizes heat from the engine oil system to preheat the engine fuel.',
      'At fuel temperatures above 70 °F (21 °C) the core valve starts to close and the bypass valve opens.',
      'At 90 °F (32 °C), the core valve is completely closed and the oil bypasses the heater core.',
    ],
    photos: [
      { src: '/systems/t44cengine/oil-to-fuel-heater.webp', caption: 'Systems Course handout Figure 3-5, Oil-to-Fuel Heater' },
      { src: '/systems/t44cengine/engine-front-and-accessory-sections.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },
  fuelnozzle: {
    title: 'Fuel Nozzles',
    items: [
      '14 fuel spray nozzles on a common manifold, 10 primary and 4 secondary.',
      'A drain valve bleeds off any residual fuel to the fuel drain collector tank after engine shutdown or a discontinued start.',
    ],
    photos: [
      { src: '/systems/t44cengine/engine-left-side.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },
  igniter: {
    title: 'Igniter Plugs',
    items: [
      'Two igniter plugs, fired by the ignition unit through two shielded ignition cables.',
      'IGN & ENG START activates the starter and fires the igniter plugs. STARTER ONLY motors the engine without them.',
      'Armed, the autoignition system energizes the two igniters anytime the engine is operating below 410 ±50 lb-ft torque.',
      'A purge solenoid valve is open whenever the ignition system is operated. Vapor trapped in the fuel control unit is purged back to the nacelle tank.',
    ],
    photos: [
      { src: '/systems/t44cengine/engine-left-side.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },
  firewall: {
    title: 'Firewall Shutoff Valve',
    items: [
      'Located aft of the firewall. In the CLOSED position, fuel flow to the affected engine is completely terminated.',
      'Do not use the fuel firewall shutoff valve to shut down an engine except in an emergency.',
      'The engine-driven fuel pump may be severely damaged (while cavitating) if the firewall valve is closed before the condition lever is moved to the FUEL CUTOFF position.',
      'Powered from its No. 1 or No. 2 fuel bus, and also connected to the hot battery bus.',
    ],
  },
  firedet: {
    title: 'Fire Detectors',
    items: [
      'Three in each nacelle, with a control amplifier. One monitors the forward nacelle and both exhaust outlets, a second an upper accessory area and a third the lower accessory area.',
      'Fire emits an infrared radiation that will be sensed by the detector that monitors the area of origin.',
      'An activated surveillance system will return to the standby state after the fire is out.',
      'Sunlight can cause illumination of a warning light.',
    ],
    photos: [
      { src: '/systems/t44cengine/fire-detection-and-extinguishing.webp', caption: 'Systems Course handout Figure 3-9, Engine Fire Detection / Extinguisher System' },
    ],
  },

  // ── Cockpit ────────────────────────────────────────────────────────────────

  gauges: {
    title: 'Engine Instruments',
    items: [
      'Torque: green 400 to 1,315 lb-ft. Red at 1,315 (maximum at 2,200 rpm) and at 1,520 (maximum at 1,900 rpm).',
      'N1: green 51 to 101.5%. Red at 101.5%.',
      'ITT: green 400 to 790 °C. Red at 790 °C (maximum continuous) and at 1,090 °C (maximum starting).',
      'Propeller: green 1,800 to 2,200 rpm. Red at 2,200 rpm.',
      'Oil: temperature green 10 to 99 °C. Pressure green 85 to 100 psi, red at 40 psi minimum and 100 psi maximum.',
    ],
  },
  powerlever: {
    title: 'Power Lever',
    items: [
      'Regulates developed power from idle to maximum. Forward movement increases N1.',
      'In the beta range (IDLE to REVERSE) it controls propeller pitch only. In the REVERSE range it controls both N1 rpm and propeller pitch.',
      'Moving the power levers aft of IDLE without the engines running will result in damage to the reverse linkage mechanisms.',
    ],
  },
  proplever: { title: 'Prop Lever' },
  condlever: {
    title: 'Condition Lever',
    items: [
      'Three placarded positions: FUEL CUTOFF, LOW IDLE, and HI IDLE.',
      'FUEL CUTOFF closes the start control unit and fuel flow to the engine is terminated.',
      'LOW IDLE: a minimum of 51-percent N1 (normally 51 to 54). HI IDLE: a minimum of 70 percent (normally 70 to 73).',
    ],
  },
  startswitch: {
    title: 'Ignition and Engine Start Switch',
    short: 'Start Switch',
    items: [
      'IGN & ENG START completes the starter circuit for engine rotation, energizes the igniter plugs and activates the IGN IND light.',
      'STARTER ONLY motors the engine only.',
      'At center position, the switch is OFF.',
    ],
  },
  autoign: {
    title: 'ENG AUTO IGN Switch',
    items: [
      'ARM initiates a readiness mode for the autoignition system of the engine. OFF disarms the system.',
      'The green AUTOIGNITION ARMED light remains illuminated as long as the system is armed.',
      'If engine torque decreases below 410 ±50 lb-ft, the igniters energize, the yellow IGN IND light illuminates and the green light extinguishes.',
    ],
  },
  fireext: {
    title: 'Fire Extinguisher',
    items: [
      'A single-shot system with one cylinder for each engine, discharged by an explosive squib.',
      'The fire extinguisher switch illuminates with the FIRE light.',
      'Do not attempt engine restart until the cause of the fire is determined and corrected.',
    ],
    photos: [
      { src: '/systems/t44cengine/fire-lights-and-bottle.webp', caption: 'Systems Course handout Figure 3-9, Engine Fire Detection / Extinguisher System' },
      { src: '/systems/t44cengine/fire-bottle.webp', caption: 'Fire extinguisher cylinder in the wheelwell' },
      { src: '/systems/t44cengine/fire-bottle-gauge.webp', caption: 'Cylinder pressure gauge' },
      { src: '/systems/t44cengine/fire-detection-and-extinguishing.webp', caption: 'Systems Course handout Figure 3-9, Engine Fire Detection / Extinguisher System' },
    ],
  },
  faultwarn: { title: 'FAULT WARNING: press to reset' },
};
