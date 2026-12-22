// ─────────────────────────────────────────────────────────────────────────────
//  T-44C Electrical System: modal content (rendered by the shared BriefingModal and InfoModal)
//
//  A study reference, not a substitute for the publication. Figures and behaviour are
//  NATOPS §2.10 (Electrical Power Supply and Distribution System) and Figure 2.10-1
//  (Sheets 1 and 2, the wiring; Sheets 3 to 5, what each bus powers); the lights are
//  Figure 12.2-1; the failure cases are §15.13.1 and Figure 15.13-1. Part descriptions
//  NATOPS does not give are from the P-564 Systems Course handout (Ch. 2). Where the two
//  disagree, NATOPS wins.
//
//  EP entries carry the procedure's steps only, from NATOPS §15.13. The notes, warnings
//  and cautions are left out: go to the publication for those.
// ─────────────────────────────────────────────────────────────────────────────

export const T44C_ELEC_VERBATIM = {
  heading: 'Electrical System NATOPS Intro',
  quote: `"This aircraft employs dc (27.45 to 29.05 volts) electrical power. The four sources of dc power consist of one 24-volt 42-amp-hour battery, one 24-volt 5-amp-hour AUX BATT and two 250-amp starter-generators. The output of each generator passes through a cable to the respective generator bus. Other buses distribute power to aircraft dc loads and derive power from the generator buses. The generators are paralleled to balance the dc loads between the two units. When a generator is not operating, reverse current and over voltage protection is automatically provided. Most dc distribution buses are connected to both generator buses, but have isolation diodes to prevent power crossfeed between the generating systems. When either generator is lost, the operating generator will supply power for all aircraft dc loads. In the event of a dual generator failure, the AUX BATT is available to provide dc power to the essential bus."`,
};

// Red for what costs the battery or a bus, amber for the caution thresholds.
export const T44C_ELEC_NUMBERS = {
  heading: 'Electrical System Numbers',
  items: [
    { section: 'Sources' },
    { value: '28 V / 250 A', label: 'Each of the two engine-driven starter-generators', highlight: false },
    { value: '24 V / 42 Ah', label: 'Lead-acid battery', highlight: false },
    { value: '24 V / 5 Ah', label: 'AUX BATT', highlight: false },
    { value: '30 minutes', label: 'Minimum the auxiliary power supply powers the avionics essential bus ("CRANE")', highlight: true },

    { section: 'Generators' },
    { value: '28.25 ± .8 VDC', label: 'DC generator voltage', highlight: false },
    { value: '1.0', label: 'Loadmeter reading at a generator\'s rated output. Over 1.0 on the operating generator discharges the battery', highlight: true },
    { value: '0.1', label: 'A loadmeter split greater than this indicates abnormal generator paralleling', highlight: true },
    { value: '30 amps', label: 'A battery charge rate over this with excessive loadmeter indications: Battery OFF', highlight: true },

    { section: 'Current Limiters' },
    { value: '325 A', label: 'Each of the two current limiters (slow-blow fuses) tying the main buses to the battery bus', highlight: false },

    { section: 'Battery' },
    { value: '10 minutes', label: 'Battery power may last as little as this if it is supplying the buses and electrical load is not reduced', highlight: 'warning' },
    { value: '22 VDC', label: 'Minimum battery voltage for a battery start', highlight: false },
    { value: '20 VDC', label: 'Minimum battery voltage for an APU start', highlight: false },
    { value: '18 VDC', label: 'Minimum battery voltage for APU charge', highlight: true },

    { section: 'External Power' },
    { value: '28 Vdc', label: 'The ground power unit must not exceed this', highlight: true },
    { value: '300 A', label: 'Continuous load the ground power unit must be able to deliver', highlight: false },
    { value: '1,000 A for 0.1 second', label: 'Surge the ground power unit must be able to deliver if required', highlight: false },
  ],
};

export const T44C_ELEC_ANNUNCIATORS = {
  heading: 'Electrical System Annunciator Lights',
  items: [
    {
      label: 'LH / RH GEN OUT',
      color: 'warning',
      cause: 'Affected generator off line.',
      response: 'GENERATOR FAILURE.',
    },
    {
      label: 'AUX ON',
      color: 'caution',
      cause: 'The auxiliary power supply is powering the avionics essential bus.',
      response: 'With both generators lost: DUAL-GENERATOR FAILURE.',
    },
    {
      label: 'AUX TEST',
      color: 'white',
      cause: 'AUX BATT switch held at TEST and the AUX BATT has at least 80% capacity.',
      response: 'None.',
    },
  ],
};

export const T44C_ELEC_EPS = {
  heading: 'Electrical System Emergency Procedures',
  items: [
    {
      title: 'GENERATOR FAILURE',
      subtitle: '',
      memory: false,
      indications: [
        'RH or LH GEN OUT annunciator.',
        'Flashing FAULT WARNING.',
      ],
      procedure: [
        'Starter switch (affected side) — OFF.',
        'Generator switch (affected side) — OFF, Reset momentarily, slowly release to ON.',
        'If generator will not reset:',
        'Generator switch (affected side) — OFF.',
        'Operating generator — ensure load below 1.0.',
        'Current limiter (battery ammeter) — Check for indication of discharging battery.',
        'Generator switch — Hold in reset while pushing the load voltmeter pushbutton to read voltage, then turn back to OFF.',
        'If voltmeter indicates normal voltage, the generator control panel has failed (located just aft of the main spar under the cabin center aisle).',
        'If voltmeter indicates abnormal voltage, the generator has failed and could be overheating if binding/seizing due to mechanical failure.',
        'Bleed air valve (failed generator side) — OPEN.',
        'If smoke or fumes are not detected, leave the bleed air valve open and land as soon as practicable.',
        'If smoke or fumes are detected, close the bleed air valve and land as soon as possible.',
        'If battery was conserved, in the terminal environment:',
        'BATT — ON.',
        'BOOST PUMP (affected side) — ON.',
      ],
    },
    {
      title: 'DUAL-GENERATOR FAILURE',
      subtitle: '',
      memory: false,
      indications: [
        'LH and RH GEN OUT annunciators.',
        'Battery ammeter shows a discharge.',
      ],
      procedure: [
        'Attempt to reset each generator with the opposite side generator OFF. If either generator resets, leave the opposite generator in the OFF position, attempt no further resets of the opposite generator. In the event that either generator successfully resets, reference the considerations for operating with reduced electrical capacity in Generator Failure.',
        'If both generators remain inoperative, if possible, maintain VMC conditions, reduce electrical load, and land as soon as possible.',
        'Consideration should be given to the following steps as a method of ensuring maximum duration of the aircraft battery:',
        'Ensure AUX BATT three position switch is in the ON/ARMED position.',
        'Gangbar — OFF.',
        'Starting 30 minute timer (approximate duration of power supply from Aux battery).',
        'Boost pumps — OFF.',
        'Cabin temperature mode, electric heater, anti-ice/deice, auto-ignition, light switches, overhead light panel — OFF.',
        'Vent Blower — AUTO.',
        'Pull the following circuit breakers: Left and right FUEL PANEL CBs. All engine instrument circuit breakers — As desired. LH and RH bleed air control, prop sync, annunciator power, flap motor, and flap indicator circuit breaker.',
        'Avionics Master — OFF.',
        'Battery — As required.',
        'Prior to depleting the AUX Battery (approximately 30 minutes), consideration should be given to powering the Avionics Essential Bus with the aircraft battery using the following steps:',
        'Avionics 1, 2, and 3 CBs — PULL.',
        'LH and RH Sub-Panel Bus NO 1 CBs — PULL.',
        'PFD 1 Heater, PFD 2 Heater, STALL SENSE, and PRESS CNTRL CBs — PULL.',
        'Battery — ON.',
      ],
      landing: 'If both generators remain inoperative: land as soon as POSSIBLE.',
    },
    {
      title: 'EXCESSIVE LOADMETER INDICATIONS (OVER 1.0)',
      subtitle: 'Generally caused by an excessive battery charge rate or an electrical system ground fault.',
      memory: false,
      indications: ['Loadmeter over 1.0.'],
      procedure: [
        'Battery/ammeter — Check.',
        'If a charge rate in excess of 30 amps is indicated:',
        'Battery — OFF.',
        'Battery/ammeter — Check.',
        'If battery charge rate is still in excess of 30 amps the battery relay has failed, land as soon as possible. If battery charge rate drops after securing the battery switch, proceed as follows:',
        'Recheck loadmeters.',
        'If loadmeters are normal, the problem was excessive battery charge rate. Land as soon as practicable. If loadmeter indications are still excessive, an electrical ground fault exists. Be alert for electrical fire, secure malfunctioning electrical equipment and land as soon as possible.',
      ],
    },
    {
      title: 'CIRCUIT BREAKER TRIPPED',
      subtitle: '',
      memory: false,
      indications: [],
      procedure: [
        'Nonessential circuit — Do Not Reset in Flight.',
        'Essential circuit. a. Circuit breaker — Push to Reset. b. If circuit breaker trips again — Do Not Reset.',
      ],
    },
    {
      title: 'AVIONICS FAILURE',
      subtitle: 'If all avionics power is lost, the avionics master switch has possibly failed. The AUX BATT provides 24 Vdc to the essential bus: the ESIS display, COM 1, NAV 1, the RTU and pilot\'s audio panel.',
      memory: false,
      indications: ['All avionics power lost.'],
      procedure: [
        'Pulling the AVIONICS MASTER POWER circuit breaker on the copilot subpanel may restore avionics power.',
      ],
    },
    {
      title: 'SUBPANEL FEEDER CIRCUIT BREAKER TRIPPED',
      subtitle: '',
      memory: false,
      indications: [],
      procedure: [
        'A short is indicated: DO NOT RESET IN FLIGHT.',
      ],
    },
  ],
};

// One record per part of the schematic, opened by clicking the part, or its caption where
// the part itself is a control. A bus's last items are what it powers, as Figure 2.10-1
// Sheets 3 to 5 list them.
export const T44C_ELEC_INFO = {

  gen: {
    title: 'Starter-Generator',
    items: [
      'One starter-generator is mounted on each engine accessory section.',
      'As a generator each unit is capable of 250 A at 28 Vdc.',
      'The generators are paralleled to balance the dc loads between the two units.',
      'When either generator is lost, the operating generator will supply power for all aircraft dc loads.',
      'As a starter it receives power from the battery, external power or the opposite generator.',
      'The starters draw approximately 700 A initially, then drop rapidly to approximately 300 A as the engine reaches 20% N1.',
    ],
  },

  gcb: {
    title: 'Generator Control Box',
    items: [
      'Voltage regulation at 28.25 ± 0.8 Vdc and automatic paralleling.',
      'Overvoltage, undervoltage and reverse current protection. If one of these is sensed the generator is disabled and its GEN OUT light illuminates.',
      'Under the cabin center aisle, aft of the main spar.',
      'Normal voltage with the GEN switch held in reset means the control box failed, not the generator.',
    ],
  },

  genSw: {
    title: 'Generator Switch',
    items: [
      'GEN No. 1 and GEN No. 2, alongside the BATT switch on the control pedestal.',
      'OFF, ON, and a spring-loaded reset forward of ON.',
      'A generator taken off by a fault or by its switch stays off until the switch goes to reset, then ON.',
      'Released from reset too quickly, it can trip the opposite generator off.',
    ],
  },

  loadmeter: {
    title: 'Volt / Loadmeter',
    items: [
      'Shows its generator\'s output as a fraction of rated capacity. 1.0 is 250 A.',
      'Press and hold the pushbutton to read bus voltage.',
      'Over 1.0 on the operating generator means a discharging battery.',
      'A split greater than 0.1 indicates abnormal paralleling. With the air conditioner or electric heater on, a high left loadmeter may be a failed current limiter.',
    ],
    photos: [
      { src: '/systems/t44celec/dc-meters.webp', caption: 'L GEN and R GEN volt / loadmeters, right of the BATT meter' },
    ],
  },

  starterRelay: {
    title: 'Starter Relay',
    items: [
      'Closed by its starter switch. Connects the battery bus to the starter-generator.',
    ],
  },

  battery: {
    title: 'Battery',
    items: [
      '24 V, 42 Ah, lead-acid.',
      'An emergency power source, an engine starting power source, and a damper for power transients.',
      'Feeds the hot battery bus directly and the battery bus through the battery relay.',
      'Supplying the buses alone, it may last as little as 10 minutes if load is not reduced.',
      'Drained, the hot battery bus is unpowered and fire extinguishing is lost.',
    ],
    photos: [
      { src: '/systems/t44celec/battery-access-cover.webp', caption: 'Battery compartment access cover, right wing root' },
      { src: '/systems/t44celec/battery-scoop.webp', caption: 'Battery scoop' },
      { src: '/systems/t44celec/battery-drain.webp', caption: 'Battery drain' },
    ],
  },

  battMeter: {
    title: 'Battery Volt / Ammeter',
    items: [
      'Shows battery voltage and whether the battery is charging or discharging.',
      'Airborne current limiter check: with a generator out, a discharge means the opposite-side limiter has failed.',
      'A charge rate over 30 amps with loadmeters over 1.0: Battery OFF.',
    ],
    photos: [
      { src: '/systems/t44celec/dc-meters.webp', caption: 'BATT volt / ammeter beside the L GEN and R GEN volt / loadmeters' },
      { src: '/systems/t44celec/battery-voltmeter.webp', caption: 'Battery voltage, on the left scale' },
    ],
  },

  battSw: {
    title: 'BATT Switch and Gangbar',
    items: [
      'On the control pedestal. ON closes the battery relay.',
      'The gangbar, placed down, forces the BATT and both GEN switches to OFF. It is raised when a battery or generator switch is turned on.',
      'Gangbar off shuts off all electrical current except the hot battery bus and the AUX BATT.',
      'Its relay coil is fed from the battery and from the bus side, each through a diode, so external power or a generator can close the relay when the battery cannot.',
    ],
    photos: [
      { src: '/systems/t44celec/master-switches.webp', caption: 'BATT switch under the gangbar, MASTER SWITCHES' },
    ],
  },

  battRelay: {
    title: 'Battery Relay',
    items: [
      'Connects the battery to the battery bus when the BATT switch is ON.',
      'A charge rate still over 30 amps with the BATT switch OFF means the relay has failed.',
    ],
  },

  extPwr: {
    title: 'External Power Receptacle',
    items: [
      'In the right engine nacelle, behind a hinged access panel.',
      'The ground power unit must not exceed 28 Vdc.',
      'It must deliver 300 A continuously, and up to 1,000 A for 0.1 second.',
    ],
    photos: [
      { src: '/systems/t44celec/external-power-receptacle.webp', caption: 'External power receptacle, right engine nacelle' },
    ],
  },

  extRelay: {
    title: 'External Power Relay',
    items: [
      'Passes external power directly to the battery bus.',
      'Its holding coil is energized by the external power source itself.',
    ],
  },

  limiter: {
    title: 'Current Limiter',
    items: [
      '325 A slow-blow fuse. One ties each main bus to the battery bus.',
      'Tie the main buses and provide fault protection. With one generator lost the buses receive power from the other and a major short is isolated from the rest of the system.',
      'On deck: BATT switch ON, generators off. A fuel quantity gauge that does not work means that side\'s limiter has failed.',
      'Generator out, no battery discharge, both PFDs powered: both limiters intact.',
      'Generator out and a PFD failed: the same-side limiter has failed. The battery should not discharge.',
      'Generator out and the battery discharging: the opposite-side limiter has failed. The battery is powering the failed generator\'s side.',
    ],
  },

  bb: {
    title: 'Battery Bus',
    items: [
      'Between the two current limiters.',
      'Supplies dc power to the starters.',
    ],
  },

  lm: {
    title: 'Left Main Bus',
    items: [
      'Fed by the left generator, and from the battery bus through the left current limiter.',
      'NO. 1 AVIONICS POWER, LANDING GEAR MOTOR, LEFT SUB-PANEL BUS NO. 1 FEEDER, LEFT SUB-PANEL BUS NO. 2 FEEDER.',
      'PILOT WINDSHIELD ANTI-ICE, LEFT ENGINE INLET DE-ICE, NORMAL HEAT AND AIR CONDITIONING.',
      'CABIN FURNISHINGS, LEFT LANDING LIGHT, DC TEST JACK, LEFT FUEL PANEL.',
    ],
  },

  rm: {
    title: 'Right Main Bus',
    items: [
      'Fed by the right generator, and from the battery bus through the right current limiter.',
      'NO. 2 AVIONICS POWER, NO. 3 AVIONICS POWER, FLAP MOTOR.',
      'RIGHT SUB-PANEL BUS NO. 1 FEEDER, RIGHT SUB-PANEL BUS NO. 2 FEEDER, COPILOT WINDSHIELD ANTI-ICE, RIGHT ENGINE INLET DE-ICE.',
      'MAX HEAT, VENT BLOWER, RIGHT LANDING LIGHT, RIGHT FUEL PANEL.',
    ],
  },

  sub1: {
    title: 'Subpanel Bus No. 1',
    items: [
      'Fed from both main buses through isolation diodes. With a main bus lost it is single powered.',
      'A tripped feeder circuit breaker indicates a short. Do not reset in flight.',
      'STALL HORN, PLT INST LIGHTS CTL, PED INST LIGHTS CTL, LANDING GEAR POSITION INDICATOR, FLAPS CONTROL AND IND, LH GENERATOR CONTROL, LH IGNITION CONTROL, LH START CONTROL, RH BLEED AIR CONTROL, LH FUEL FLOW, LH OIL TEMP AND PRESS.',
      'LH TORQUEMETER, LH ENGINE TACH, LH PROP TACH, LH ITT, LH CHIP DETECTOR, LH ENGINE AIR INLET HEAT, LH FUEL CONTROL HEAT, LH FUEL VENT HEAT, AVIONICS MASTER CONTROL, LH FUEL DRAIN COLLECTOR PUMP, PROP SYNC.',
      'PROP HEAT, PILOT TURN AND SLIP, ANNUNCIATOR POWER, STROBE LIGHTS, ROTATING BEACONS, FLIGHT INST LIGHTS, ENGINE INST AND RADIO LTS, SUBPANEL AND CONTROL LTS, PROP GOVERNOR, LEFT PITOT HEAT, COCKPIT UTILITY LIGHTS.',
    ],
  },

  sub2: {
    title: 'Subpanel Bus No. 2',
    items: [
      'Fed from both main buses through isolation diodes. With a main bus lost it is single powered.',
      'A tripped feeder circuit breaker indicates a short. Do not reset in flight.',
      'PFD 1 HEATER, PFD 2 HEATER, ESSENTIAL AVIONICS POWER, CPLT INST LIGHTS CTL, STALL SENSE, RH GENERATOR CONTROL, RH IGNITION CONTROL, RH START CONTROL, LH BLEED AIR CONTROL, RH FUEL FLOW, RH OIL TEMP AND PRESS, RH TORQUEMETER, RH ENGINE TACH.',
      'RH PROP TACH, RH ITT, RH CHIP DETECTOR, RH PITOT HEAT, RH ENGINE AIR INLET HEAT, RH FUEL CONTROL HEAT, RH FUEL VENT, RH FUEL DRAIN COLLECTOR PUMP, AUTOFEATHER, SURFACE DE-ICE, WINDSHIELD WIPERS, LANDING GEAR CONTROL, LANDING GEAR WARN HORN.',
      'FIRE DETECTORS, NAV LIGHTS, TAXI LIGHT, GYRO INST LIGHTS, INDIRECT INST LIGHTS, CABIN LIGHTS, OVHD SIDEPANEL LIGHTS, CABIN PRESSURE CONTROL, CABIN TEMPERATURE CONTROL, G COUNTER, ICE LIGHTS.',
    ],
  },

  avMaster: {
    title: 'Avionics Master Switch and Bus Power Relays',
    items: [
      'Controls the power relays of the No. 1, No. 2 and No. 3 avionics buses and the avionics essential bus.',
      'If all avionics power is lost, the switch has possibly failed. Pulling the AVIONICS MASTER POWER circuit breaker on the copilot subpanel may restore it.',
    ],
    photos: [
      { src: '/systems/t44celec/avionics-master.webp', caption: 'AVIONICS MASTER PWR switch' },
    ],
  },

  av1: {
    title: 'No. 1 Avionics Bus',
    items: [
      'Fed from the left main bus.',
      'FGC1, FGC2, PITCH TRIM, IAPS1, ADC1.',
      'AHRS1, DCP1, DME, PILOT SPEAKER, PILOT HEADSET.',
      'DC CONVTR 1, DCU 1 PRI, DCU 2 SEC, TACAN, RADIO ALT.',
    ],
  },

  av2: {
    title: 'No. 2 Avionics Bus',
    items: [
      'Fed from the right main bus.',
      'ATC, CDU, NAV2, COM2, IEC, IAPS2.',
      'ADC2, AHRS2, DCP2, COPILOT\'S SPEAKER, COPILOT\'S HEADSET, DC CONVTR 2.',
      'DCU 2 PRI, DCU 1 SEC, V/UHF CTL, DBU, COPILOT AUDIO, GPS.',
    ],
  },

  av3: {
    title: 'No. 3 Avionics Bus',
    items: [
      'Fed from the right main bus.',
      'TAWS, MFD, WX RADAR, STDBY BATT CHARGE, STDBY BATT REMOTE CB.',
      'OBSERVER SPEAKER, OBSERVER AUDIO, OBSERVER HEADSET.',
      'ABAY COOLING, FLT INST COOLING.',
    ],
  },

  ess: {
    title: 'Avionics Essential Bus',
    items: [
      'Fed from subpanel bus No. 2, or by the auxiliary power supply.',
      '"CRANE": COM 1, RTU, pilot AUDIO, NAV 1, ESIS.',
    ],
  },

  aps: {
    title: 'Auxiliary Power Supply and AUX BATT Switch',
    items: [
      'The switch has three positions: ON/ARMED, OFF and TEST. It is on the center pedestal, just below the AUX ON/AUX TEST light.',
      'TEST: hold until AUX TEST illuminates. Lit, the AUX BATT has at least 80% capacity.',
      '24 V, 5 Ah AUX BATT, in the left side of the avionics compartment.',
      'With both generators lost it can be isolated from the rest of the electrical system as an independent source of 24 Vdc for the avionics essential bus.',
      'Powers "CRANE" for a minimum of 30 minutes.',
    ],
    photos: [
      { src: '/systems/t44celec/aux-batt-test.webp', caption: 'AUX BATT switch held at TEST, AUX TEST lit' },
      { src: '/systems/t44celec/aux-batt-on.webp', caption: 'AUX BATT ON with the battery off' },
    ],
  },

  conv: {
    title: 'DC-DC Converter',
    items: [
      'In the avionics bay. Takes an input that may be less than 28 Vdc and holds a constant 28 Vdc output.',
      'Keeps a PFD from shutting itself off when voltage sags, as during an airborne engine start.',
      'No. 1 feeds PFD 1 and AHRS 1. No. 2 feeds PFD 2 and AHRS 2.',
    ],
  },

  fuel1: {
    title: 'No. 1 Fuel Bus',
    items: [
      'Fed from the left main bus.',
      'LH FIREWALL VALVE, LH BOOST PUMP and CROSSFEED VALVE: dually powered, by this bus and the hot battery bus.',
      'LH TRANSFER PUMP, LH FUEL PRESSURE WARN, LH FUEL QUANTITY IND.',
    ],
    photos: [
      { src: '/systems/t44celec/fuel-circuit-breakers.webp', caption: 'FUEL SYSTEM circuit breakers' },
    ],
  },

  fuel2: {
    title: 'No. 2 Fuel Bus',
    items: [
      'Fed from the right main bus.',
      'RH FIREWALL VALVE and RH BOOST PUMP: dually powered, by this bus and the hot battery bus.',
      'RH TRANSFER PUMP, RH FUEL PRESSURE WARN, RH FUEL QUANTITY IND.',
    ],
    photos: [
      { src: '/systems/t44celec/fuel-circuit-breakers.webp', caption: 'FUEL SYSTEM circuit breakers' },
    ],
  },

  fuelQty: {
    title: 'Fuel Quantity Indicator',
    items: [
      'Powered by its own side\'s fuel bus.',
      'On-deck current limiter check: BATT switch ON, generators off. A gauge that does not work means that side\'s limiter has failed.',
      'With its fuel bus lost it indicates 0 lbs. Estimate that side\'s fuel from fuel flow.',
    ],
    photos: [
      { src: '/systems/t44celec/fuel-quantity-gauges.webp', caption: 'Fuel quantity indicators, fuel management panel' },
    ],
  },

  hot: {
    title: 'Hot Battery Bus (BAT EMER BUS)',
    items: [
      'Connected to the battery whatever the BATT switch or the gangbar.',
      'Dual powered, from this bus and a fuel bus: LH FUEL BOOST PUMP, RH FUEL BOOST PUMP, LH FIREWALL VALVE, RH FIREWALL VALVE, CROSSFEED VALVE.',
      'Powered only by this bus: LH FIRE EXTINGUISHER, RH FIRE EXTINGUISHER, THRESHOLD LIGHT, CROSSFEED LIGHT, WING SPAR LIGHT, AFT COMPARTMENT LIGHT, BAGGAGE DOOR OPEN LIGHT, CABIN DOOR OBSERVER LIGHT.',
    ],
  },
};
