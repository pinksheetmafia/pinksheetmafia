// ─────────────────────────────────────────────────────────────────────────────
//  T-44C Fuel System: modal content (rendered by the shared BriefingModal and InfoModal)
//
//  A study reference, not a substitute for the publication. Figures and behaviour are
//  NATOPS §2.9 (Fuel System), Figure 2.9-1 and Figure 2.9-2; the buses are Figure 2.10-1
//  (DC Electrical System); the lights are Figure 12.2-1; what a lost fuel bus takes with
//  it is Figure 15.13-1. Part descriptions NATOPS does not give are from the P-564 Systems
//  Course handout (Ch. 3 and 5). Where the two disagree, NATOPS wins: gravity feed leaves
//  the nacelle tank at approximately 150 pounds (the handout says about 160).
//
//  EP entries carry the procedure's steps only, from NATOPS Ch. 15. The notes, warnings
//  and cautions are left out: go to the publication for those.
// ─────────────────────────────────────────────────────────────────────────────

export const T44C_FUEL_VERBATIM = {
  heading: 'Fuel System NATOPS Intro',
  quote: `"The fuel system supply consists of two identical systems sharing a common fuel management panel and a continuous stainless steel crossfeed line that passes through the pressure vessel just forward of the main spar. The fuel for each system is contained in a 61-gallon nacelle tank and four interconnected wing tanks that total 132 gallons. The total fuel system capacity is 387.6 gallons of which 384 gallons are usable (192 gallons each system)."`,
};

// Red for what ends in a flameout or a limit, amber for the caution thresholds.
export const T44C_FUEL_NUMBERS = {
  heading: 'Fuel System Numbers',
  items: [
    { section: 'Capacity' },
    { value: '387.6 gal', label: 'Total fuel system capacity', highlight: false },
    { value: '384 gal', label: 'Usable, 192 gallons each system', highlight: false },
    { value: '61 gal', label: 'Each nacelle tank', highlight: false },
    { value: '132 gal', label: 'Four interconnected wing tanks each side: 40, 25 and 23 gallons outboard, 44 gallons center section', highlight: false },
    { value: '5 drains', label: 'Each side: the firewall-mounted fuel filter drain and four others (nacelle tank fuel pump, center section tank transfer pump, wheelwell, inboard end of the wing leading edge tank)', highlight: false },

    { section: 'Fuel Transfer' },
    { value: '42 gal', label: 'Nacelle tank float switch: transfer pump ON. Also the least in the nacelle tank for a proper test of its transfer pump', highlight: false },
    { value: '51 gal', label: 'Nacelle tank float switch: transfer pump OFF', highlight: false },
    { value: '59 gal', label: 'Upper level float switch: stops the pump if the 51-gallon switch does not', highlight: false },
    { value: '500 lb/hr', label: 'Pumping rate each transfer pump is rated for', highlight: false },
    { value: '30 seconds', label: 'Delay after the transfer line loses pressure before the pump stops and NO FUEL TRANSFER illuminates', highlight: true },
    { value: '3 psi', label: 'Transfer line pressure below which, for 30 seconds with the pump told to run, NO FUEL TRANSFER illuminates', highlight: false },
    { value: '3/8 full', label: 'Nacelle tank level, approximately, where the gravity feed port opens', highlight: false },
    { value: '150 lb', label: 'Approximate nacelle tank quantity while gravity feeding, below the yellow arcs', highlight: true },
    { value: '28 gal', label: 'Stays in each center section tank on gravity feed', highlight: 'warning' },

    { section: 'Boost and Crossfeed' },
    { value: '30 psi', label: 'Nominal fuel boost pressure', highlight: false },
    { value: '5 psi', label: 'Boost pressure at which the relay lights FUEL PRESSURE and, in AUTO, opens the crossfeed valve', highlight: true },
    { value: '10 hours', label: 'Limit on the engine-driven pump without boost pressure (suction lift) throughout its TBO period', highlight: 'warning' },
    { value: '13,000 ft', label: 'Approximate altitude where suction lift in a rapid climbout begins a gradual power loss', highlight: true },

    { section: 'Fueling' },
    { value: '150 hours', label: 'Limit on aviation gasoline as an emergency fuel (approximately 6,750 gallons) during any one engine overhaul period', highlight: 'warning' },
    { value: '10 feet', label: 'Minimum distance of the fueling vehicle from any part of the aircraft', highlight: true },
    { value: '20 feet', label: 'Minimum distance between the fueling vehicle and the fuel filler point', highlight: true },

    { section: 'Fuel Quantity' },
    { value: '100 lb', label: 'Max fuel split, total', highlight: true },
    { value: '50 lb', label: 'Max fuel split, nacelle tanks', highlight: true },
    { value: '50 lb', label: 'Increments of the fuel quantity indicators', highlight: false },
    { value: '150 lb', label: 'Flameout from fuel starvation is possible with an indicator reading as high as this', highlight: 'warning' },
  ],
};

export const T44C_FUEL_ANNUNCIATORS = {
  heading: 'Fuel System Annunciator Lights',
  items: [
    {
      label: 'LH / RH FUEL PRESSURE',
      color: 'warning',
      cause: 'Affected side has a failed boost pump.',
      response: 'BOOST PUMP FAILURE.',
    },
    {
      label: 'LH / RH NO FUEL TRANSFER',
      color: 'warning',
      cause: 'Affected side has a failed fuel transfer pump or all usable fuel has been transferred from the wing tanks.',
      response: 'TRANSFER PUMP FAILURE.',
    },
    {
      label: 'FUEL CROSSFEED',
      color: 'caution',
      cause: 'Electrically operated crossfeed valve is open.',
      response: 'Crossfeed switch to CLOSED to determine if a boost pump has failed. If one has, BOOST PUMP FAILURE; if not, reset to AUTO.',
    },
  ],
};

export const T44C_FUEL_EPS = {
  heading: 'Fuel System Emergency Procedures',
  items: [
    {
      title: 'FUEL LEAKS',
      subtitle: 'If a wing or nacelle fuel leak is evidenced and power is not necessary to sustain flight or reach a safe destination, consideration should be given to securing the engine.',
      memory: true,
      indications: [
        'Smell of fuel in the cockpit.',
        'Rapid drop in fuel quantity.',
        'Sighted visually.',
      ],
      procedure: [
        'Condition lever — FUEL CUTOFF.',
        'Emergency Shutdown Checklist — Execute.',
      ],
    },
    {
      title: 'FUEL SIPHONING',
      subtitle: 'If fuel filler cap siphoning occurs. Extreme nose-low attitudes will aggravate the fuel siphoning condition.',
      memory: false,
      procedure: [
        'Airspeed — 140 KIAS.',
        'Land as soon as practicable.',
      ],
    },
    {
      title: 'TRANSFER PUMP FAILURE',
      subtitle: '',
      memory: false,
      indications: [
        'LH or RH NO FUEL TRANSFER light.',
      ],
      procedure: [
        'Check total and nacelle fuel quantity.',
        'If no fuel remains in the wing tanks:',
        'Transfer pump — OFF.',
        'If fuel remains in the wing tanks and it is deemed necessary to utilize the 28 gallons of fuel that would otherwise remain trapped:',
        'Transfer pump — OVERRIDE.',
        'If light remains on:',
        'Transfer pump — OFF.',
        'Land as soon as practicable.',
      ],
    },
    {
      title: 'BOOST PUMP FAILURE',
      subtitle: 'The failed boost pump is identified by momentarily placing the crossfeed switch in the CLOSED position.',
      memory: false,
      indications: [
        'Yellow FUEL CROSSFEED light, with crossfeed in AUTO.',
        'Red LH or RH FUEL PRESSURE light with the crossfeed switch at CLOSED.',
      ],
      procedure: [
        'Failed boost pump — OFF.',
        'Crossfeed — OPEN.',
        'Crossfeed — As required.',
        'Land as soon as practicable.',
      ],
    },
    {
      title: 'ENGINE-DRIVEN FUEL PUMP FAILURE',
      subtitle: 'Failure of the engine-driven fuel pump will result in flameout.',
      memory: false,
      procedure: [
        'Perform the EMERGENCY SHUTDOWN CHECKLIST.',
      ],
    },
    {
      title: 'SINGLE-ENGINE CROSSFEED',
      subtitle: '',
      memory: false,
      procedure: [
        'Boost pumps — ON.',
        'Transfer pumps — AUTO.',
        'Crossfeed — OPEN (check crossfeed light ON).',
        'Boost pump — OFF (nonfeeding tank) (check respective FUEL PRESSURE light out).',
      ],
    },
    {
      title: 'TO DISCONTINUE SINGLE-ENGINE CROSSFEED',
      subtitle: '',
      memory: false,
      procedure: [
        'Boost pumps — ON.',
        'Crossfeed — CLOSED.',
        'Boost pump — OFF (failed engine).',
        'Transfer Pump — OFF (failed engine).',
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
//  COMPONENT INFO: click-through detail, keyed to the targets in T44CFuelDiagram.js.
//  A record with a title and no items names its part and opens nothing.
// ─────────────────────────────────────────────────────────────────────────────

export const T44C_FUEL_INFO = {

  // ── Tanks ──────────────────────────────────────────────────────────────────

  wingtanks: {
    title: 'Outboard Wing Tanks',
    items: [
      '40, 25 and 23 gallons. With the 44-gallon center section tank, the four interconnected wing tanks total 132 gallons.',
      'Rubberized bladder type, interconnected for supplying fuel and for venting.',
      'Fuel is gravity fed from the three outboard tanks to the center section tank.',
      'Fuel is gravity fed into the fuel tanks through four fuel filler caps: one on each wing and one on each nacelle.',
    ],
    photos: [
      { src: '/systems/t44cfuel/wing-tank-cap.webp', caption: 'Wing tank cap' },
    ],
  },

  centertank: {
    title: 'Center Section Tank',
    items: [
      '44 gallons. The submerged transfer pump moves its fuel to the nacelle tank.',
      'Only 28 of the 44 gallons will not gravity feed to the nacelle tank.',
    ],
  },

  nacelle: {
    title: 'Nacelle Tank',
    items: [
      '61 gallons. Fuel is used from here until the 42-gallon float switch starts fuel transfer.',
      'Kept between 42 and 51 gallons by automatic transfer until all fuel is used from the wing tanks.',
    ],
  },

  floats: {
    title: 'Nacelle Tank Float Switches',
    items: [
      '42 gallons: transfer pump ON.',
      '51 gallons: transfer pump OFF.',
      '59 gallons: upper level, stops the pump if the 51-gallon switch does not.',
      'If neither the 51- nor the 59-gallon switch stops it, operation stabilizes into a continuous fuel transfer loop. A continuously full nacelle tank on the fuel quantity gauge indicates it.',
    ],
  },

  gravityport: {
    title: 'Gravity Feed',
    items: [
      'Should a transfer pump fail in flight, the fuel from the wing tanks will gravity feed to the nacelle tank.',
      'As the nacelle tank fuel reaches approximately three-eighths full, a gravity feed port in the nacelle tank opens.',
      'The valve has holes behind the check valve to allow flow at a reduced rate for gravity feeding.',
      'The nacelle tank will have approximately 150 pounds of fuel, below the yellow arcs.',
      'All fuel except 28 gallons from each center section tank will transfer during gravity feed.',
    ],
  },

  // ── Transfer ───────────────────────────────────────────────────────────────

  transferpump: {
    title: 'Fuel Transfer Pump',
    items: [
      'Submerged in the center section tank. Transfers fuel to the nacelle tank.',
      'Rated for a 500 lb/hr pumping rate.',
      'On the No. 1 fuel bus (left) or No. 2 fuel bus (right) alone, through the TRANSFER PUMP circuit breaker on the fuel management panel.',
      'TRANSFER PUMP switch: OVERRIDE, AUTO and OFF. A three-position lever lock toggle: pull the lever outward to move it.',
      'AUTO: normal. The pump is controlled by the quantity sensor in the nacelle tank.',
      'OVERRIDE: refills the nacelle tank to capacity while fuel remains in the wing tanks. The float switch shutoff circuits are bypassed.',
      'OFF: extinguishes the NO FUEL TRANSFER light.',
    ],
  },

  transferswitch: {
    title: 'Transfer Warning Light Switch',
    items: [
      'A pressure sensing switch in the fuel transfer line.',
      'When all wing tank fuel has been used it senses the drop in pressure and, after a 30-second delay, terminates transfer pump operation and illuminates NO FUEL TRANSFER.',
      'The warning occurs if the pressure switch detects less than 3 psi for 30 seconds and the pump is told to run.',
    ],
  },

  // ── Boost and the engine ───────────────────────────────────────────────────

  boostpump: {
    title: 'Boost Pump',
    items: [
      'Submerged in the nacelle tank. Delivers pressurized fuel, a nominal 30 psi, to the inlet of the engine-driven fuel pump.',
      'Powered by both its fuel bus and the hot battery bus.',
      'Fuel bus protection: the BOOST PUMP circuit breaker on the fuel management panel. Hot battery bus protection: fuses under the right wing root.',
      'Also provides the fuel pressure for crossfeeding.',
      'BOOST PUMP switch: ON and OFF. A two-position lever lock toggle. Both are ON during normal operation.',
    ],
  },

  firewallvalve: {
    title: 'Firewall Shutoff Valve',
    items: [
      'Aft of the firewall. CLOSED completely terminates fuel flow to that engine.',
      'The isolated fuel may be supplied to the opposite engine by crossfeed.',
      'Controlled by the guarded FUEL FIREWALL VALVE switch on the fuel management panel.',
      'Powered by its fuel bus and also connected to the hot battery bus.',
      'Do not use it to shut down an engine except in an emergency. The engine-driven high pressure fuel pump obtains essential lubrication from fuel flow, and may be severely damaged (while cavitating) if the firewall valve is closed before the condition lever is moved to FUEL CUTOFF.',
    ],
  },

  pressureswitch: {
    title: 'Fuel Pressure Switch',
    items: [
      'When boost pressure drops from a nominal 30 psi to 5 psi, the pressure relay first provides the LH or RH FUEL PRESSURE light.',
      'Through the same circuitry, a signal is sent to the crossfeed valve to open (crossfeed switch in AUTO).',
      'On the No. 1 fuel bus (left) or No. 2 fuel bus (right) alone.',
      'Following a loss of a fuel bus, the crossfeed valve will not receive a signal to open from that side and the fuel pressure light will not illuminate.',
    ],
  },

  filter: {
    title: 'Fuel Filter',
    items: [
      'The firewall fuel filter drain is opened by pulling the ring on the engine firewall under the cowling.',
    ],
  },

  flowtransmitter: {
    title: 'Fuel Flow Transmitter',
    items: [
      'Between the fuel filter and the oil to fuel heater.',
      'Drives the fuel flow gauge, calibrated in hundreds of pounds per hour.',
      'Flow indicators receive electrical dc power from the No. 1 and No. 2 dc subpanel buses.',
    ],
  },

  heater: {
    title: 'Oil to Fuel Heater',
    items: [
      'On top of the accessory section. Uses heat from engine oil to preheat the engine fuel.',
    ],
  },

  enginepump: {
    title: 'Engine-Driven Fuel Pump',
    items: [
      'On the accessory section. Operates any time the compressor is turning.',
      'Normal engine operation may be maintained with only this pump (suction lift).',
      'If it fails, flameout will occur.',
      'Without boost pump fuel pressure it is limited to 10 hours throughout its TBO period. All such time shall be recorded.',
    ],
  },

  fcu: {
    title: 'Fuel Control Unit',
    items: [
      'On the accessory section. Meters fuel flow to the engine from engine inlet temperature and power lever position.',
    ],
  },

  startcontrol: {
    title: 'Start Control Unit',
    items: [
      'A mechanical fuel control valve operated by the condition lever.',
      'Out of FUEL CUTOFF, it opens and lets fuel into the primary fuel manifold. At FUEL CUTOFF it closes.',
    ],
  },

  nozzles: {
    title: 'Engine Fuel Nozzles',
    items: [
      '14 fuel spray nozzles in the combustion chamber.',
    ],
  },

  purge: {
    title: 'Fuel Control Unit Purge',
    items: [
      'A purge solenoid valve in the fuel return line opens during the starting cycle.',
      'Vapor trapped in the fuel control unit is purged to the nacelle tank.',
      'Open while the igniters operate, spring loaded closed otherwise.',
    ],
  },

  collector: {
    title: 'Fuel Drain Collector System',
    items: [
      'The collector tank, below the engine accessory section, collects residual fuel from the flow divider.',
      'The collector pump automatically transfers it back to the nacelle tank.',
      'Electrical power for the drain collector pumps is derived from the No. 1 and No. 2 bus feeders.',
    ],
  },

  // ── Crossfeed ──────────────────────────────────────────────────────────────

  crossfeedvalve: {
    title: 'Crossfeed Valve',
    items: [
      'In the left system. Spring loaded closed and electrically opened.',
      'Normally powered by the No. 1 fuel bus; also connected to the hot battery bus.',
      'CROSSFEED switch: OPEN, AUTO and CLOSED. Left in AUTO under normal flight conditions.',
      'AUTO: stays closed until boost pressure, LH, RH or both, drops from a nominal 30 psi to 5 psi.',
      'OPEN: electrically opened regardless of the pressure sensing or pressure warning circuitry. Fuel in either system may supply both engines.',
      'CLOSED: the two halves of the fuel system are separated. With a boost pump inoperative, the engine operates from its own fuel supply on suction lift.',
      'Do not operate with the crossfeed in the OPEN mode with both boost pumps operating. Fuel may be inadvertently crossfed from either fuel system to both engines because of normal variances in pump pressure.',
      'Crossfeed does not transfer fuel from one tank system to the other. It allows one engine to receive fuel from the opposite tank system.',
      'To remedy an imbalance: with the crossfeed switch in the OPEN position, place the boost pump switch for the system with less fuel to the OFF position.',
      'When crossfeeding, if the feeding tank is run dry, both engines will flame out.',
      'TW-4 SOP: cross-feed should not be used routinely to balance fuel loads.',
    ],
    photos: [
      { src: '/systems/t44cfuel/crossfeed-valve.webp', caption: 'Crossfeed valve, left wheelwell' },
    ],
  },

  crossfeedline: {
    title: 'Crossfeed Line',
    items: [
      'A continuous stainless steel line that passes through the pressure vessel just forward of the main spar.',
      'Fuel will not gravitate through the crossfeed system.',
    ],
  },

  thermalrelief: {
    title: 'Thermal Relief Bypass',
    items: [
      'Volume expansion in the fuel system is relieved by a thermal pressure relief valve.',
      'Normally, thermal expansion occurs only during hot weather when the aircraft is static on the ground.',
      'The right fuel system has a thermal relief valve and line from the crossfeed line.',
    ],
  },

  // ── Vents ──────────────────────────────────────────────────────────────────

  vents: {
    title: 'Fuel Vents',
    items: [
      'A heated extended vent coupled to a recessed ram scoop vent, on the underside of the wing.',
      'The ram scoop is the backup should the heated vent become blocked.',
      'Both vents are connected to the same vent line and provide ram air pressure to prevent the tanks from collapsing as they lose fuel to the engines.',
      'As fuel is warmed and expands, it vents through the vent system and flows overboard out of the heated vent.',
      'Heated by the FUEL VENT, LEFT and RIGHT circuit breaker switches on the pilot inboard subpanel.',
      'Overfill fuel from the nacelle tank flows back into the wing tanks through the vent lines.',
    ],
    photos: [
      { src: '/systems/t44cfuel/fuel-vents.webp', caption: 'Fuel ram air and heated fuel vents' },
    ],
  },

  siphonbreak: {
    title: 'Siphon Break Line',
    items: [
      'Opens when a negative pressure is sensed in the vent system. Air let into the vent system breaks the siphoning action.',
      'Exterior inspection: Siphon break vent — Clear.',
    ],
    photos: [
      { src: '/systems/t44cfuel/siphon-break-vent.webp', caption: 'Siphon break vent' },
    ],
  },

  flamearrestor: { title: 'Flame Arrestor' },

  // ── Fuel management panel ──────────────────────────────────────────────────

  qtysw: {
    title: 'FUEL QUANTITY TOTAL-NACELLE Switch',
    items: [
      'TOTAL: total fuel remaining in the system.',
      'NACELLE: fuel quantity in the nacelle tanks only.',
      'With a low fuel load, the indicators are more accurate in the NACELLE position.',
    ],
  },

  gauge: {
    title: 'Fuel Quantity Indicator',
    items: [
      'Indicates in 50-pound increments, nacelle tank only or total.',
      'On the No. 1 fuel bus (left) or No. 2 fuel bus (right), through the QTY IND circuit breaker.',
      'Each current limiter is checked by turning on the battery switch and noting operation of the corresponding fuel quantity gauge.',
      'Use of only the indicators could result in significant error, reading high.',
      'Flameout from fuel starvation is possible with an indicator reading as high as 150 lb.',
      'Max fuel split: 100 pounds total, 50 pounds in the nacelle tanks.',
      'TW-4 SOP: minimum fuel at 265 pounds per side (yellow arc) or less at the point of landing, emergency fuel at 200 pounds per side or less.',
    ],
  },

  transmitters: {
    title: 'Fuel Quantity Transmitters',
    items: [
      'A fuel capacitance gaging system with a single fuel quantity gage for each wing fuel system.',
      'Five capacitance-type probes each side.',
    ],
  },

  // ── Lights ─────────────────────────────────────────────────────────────────

  anncrossfeed: {
    title: 'FUEL CROSSFEED Light',
    items: [
      'Yellow. The electrically opened crossfeed valve is open.',
      'The same circuit that opens the crossfeed valve illuminates the light, so it may remain illuminated if the valve closes because of malfunction.',
      'On the hot battery bus.',
    ],
  },

  // ── Power ──────────────────────────────────────────────────────────────────

  fuelbus: {
    title: 'No. 1 Fuel Bus',
    items: [
      'Fed from the left main bus. Carries the LH firewall valve, LH boost pump, LH transfer pump, LH fuel pressure warning, LH fuel quantity indicator and the crossfeed valve.',
      'The firewall valve, boost pump and crossfeed valve are dually powered by the hot battery bus.',
      'Lost with a left generator failure and a same-side current limiter failure, or with the opposite-side current limiter failed and the battery drained or secured.',
      'Crossfeed will not auto-switch with LH boost fail. Manual crossfeed required.',
      'Unable to detect LH boost fail: no LH FUEL PRESSURE light.',
      'LH transfer pump and NO FUEL TRANSFER light lost: up to 28 gallons trapped in the LH wing tanks, range reduced.',
      'LH fuel will indicate 0 lb. LH fuel planning will need to be estimated using LH fuel flow.',
    ],
  },

  fuelbus2: {
    title: 'No. 2 Fuel Bus',
    items: [
      'Fed from the right main bus. Carries the RH firewall valve, RH boost pump, RH transfer pump, RH fuel pressure warning and RH fuel quantity indicator.',
      'The firewall valve and boost pump are dually powered by the hot battery bus.',
      'The crossfeed valve is on the No. 1 fuel bus and the hot battery bus.',
      'Lost with a right generator failure and a same-side current limiter failure, or with the opposite-side current limiter failed and the battery drained or secured.',
      'Crossfeed will not auto-switch with RH boost fail. Manual crossfeed required.',
      'Unable to detect RH boost fail: no RH FUEL PRESSURE light.',
      'RH transfer pump and NO FUEL TRANSFER light lost: up to 28 gallons trapped in the RH wing tanks, range reduced.',
      'RH fuel will indicate 0 lb. RH fuel planning will need to be estimated using RH fuel flow.',
    ],
  },

  // ── Fuel management panel, the rest ─────────────────────────────────────────

  transfertest: {
    title: 'TRANSFER TEST Switch',
    items: [
      'A means to check the operation of either fuel transfer system.',
      'Three positions, spring loaded to the center (OFF) position.',
      'Positioned to L or R, it applies power to the selected transfer pump, bypassing the normal automatic circuit.',
      'With the switch held to L or R and that TRANSFER PUMP switch placed from OFF to AUTO, a momentary flash of the red LH or RH NO FUEL TRANSFER light will occur if the system is operating correctly.',
      'The nacelle tank must contain at least 42 gallons of fuel for a proper test of the respective transfer pump.',
    ],
  },

  restrictor: { title: 'Fuel Transfer Pump Restrictor' },
  drain: {
    title: 'Drain',
    items: [
      'Open each fuel drain daily to drain off any water or other contamination collected in the low places.',
      'Along with the drain on the firewall-mounted fuel filter, there are four other drains: the nacelle tank fuel pump drain, center section tank transfer pump drain, wheelwell drain, and the inboard end of the wing leading edge tank drain.',
    ],
    photos: [
      { src: '/systems/t44cfuel/leading-edge-tank-drain.webp', caption: 'Leading edge tank drain' },
      { src: '/systems/t44cfuel/transfer-pump-drain.webp', caption: 'Transfer pump drain' },
      { src: '/systems/t44cfuel/low-point-fuel-drain.webp', caption: 'Low point fuel drain, left wheelwell' },
      { src: '/systems/t44cfuel/boost-pump-drain.webp', caption: 'Boost pump drain' },
    ],
  },

  hotbus: {
    title: 'Hot Battery Bus',
    items: [
      'The gangbar shuts off all electrical current except the hot battery bus and the AUX BATT.',
      'Fuel items on it: LH and RH fuel boost pumps, LH and RH firewall valves, the crossfeed valve and the crossfeed light.',
      'A drained main battery results in an unpowered hot battery bus.',
    ],
  },
};
