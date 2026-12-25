// ─────────────────────────────────────────────────────────────────────────────
//  T-44C Propeller System: modal content (rendered by the shared BriefingModal and InfoModal)
//
//  A study reference, not a substitute for the publication. Figures and behaviour are
//  NATOPS §2.8 (Propellers) and Figure 2.8-1 (Propeller and Governors); the limits are
//  §4.2.2 and Figure 4.3-1; the lights are Figure 12.2-1. NATOPS leaves the beta system out
//  of its figure: the beta valve, the reversing linkage and the blade angles are from the
//  P-564 Systems Course handout (Ch. 4, Figures 4-3 and 4-4), as are part descriptions
//  NATOPS does not give. Where the two disagree, NATOPS wins.
//
//  EP entries carry the procedure's steps only, from NATOPS §15.14. The notes, warnings
//  and cautions are left out: go to the publication for those.
// ─────────────────────────────────────────────────────────────────────────────

export const T44C_PROP_VERBATIM = {
  heading: 'Propellers NATOPS Intro',
  quote: `"A three-bladed aluminum propeller is installed on each engine. These propellers are hydraulically controlled, constant-speed, full-feathering, and reversible. Each propeller is controlled by engine oil acting through an engine-driven propeller governor. Feathering is accomplished by the feathering springs assisted by centrifugal force applied to the blade shank counterweights. Governor-boosted engine oil pressure moves the propeller blades to the high rpm (low-pitch) hydraulic stop and into reverse pitch. Low pitch propeller position is determined by a mechanically actuated hydraulic stop."`,
};

// Red for a limit, amber for what trips or protects.
export const T44C_PROP_NUMBERS = {
  heading: 'Propeller System Numbers',
  items: [
    { section: 'Governors' },
    { value: '1,800 to 2,200 rpm', label: 'Normal operating range the primary governor regulates within (green arc)', highlight: false },
    { value: '2,200 rpm', label: 'Red line. HIGH RPM: the static rpm the propeller may attain, depending upon power lever position', highlight: 'warning' },
    { value: '900 to 1,100 rpm', label: 'Power levers at idle, condition levers at low idle', highlight: false },
    { value: '2,288 ±40 rpm', label: 'Overspeed governor cuts in (primary governor exceeding 2,200 rpm by more than 4 percent)', highlight: true },
    { value: '2,332 rpm', label: 'Pneumatic section of the primary governor acts as a fuel topping governor (2,200 rpm + 6 percent)', highlight: true },
    { value: '2,100 rpm', label: 'Maximum the pneumatic section allows in the reverse range', highlight: true },
    { value: '1,900 to 2,100 rpm', label: 'Overspeed governor reset by the PROP GOV TEST switch', highlight: false },
    { value: '375 to 400 psi', label: 'Governor pump', highlight: false },
    { value: '2,420 rpm', label: 'Exceeding this may result in reduction gearbox failure and/or Np turbine damage', highlight: 'warning' },

    { section: 'Autofeather' },
    { value: '90 ±2 percent N1', label: 'Power lever position both levers must be at or above for the system to arm', highlight: false },
    { value: '410 ±50 lb-ft', label: 'First torque switch: turns off the autofeather system for the opposite engine', highlight: true },
    { value: '200 ±40 lb-ft', label: 'Second torque switch: completes the circuit to the dump valve of its own propeller', highlight: true },
    { value: '500 lb-ft', label: 'Minimum on the operating engine for Alternate Prop Feathering', highlight: false },
    { value: '200 rpm', label: 'Approximately what a fully feathered prop still turns at with the engine running', highlight: false },

    { section: 'Synchrophaser' },
    { value: '±30 rpm', label: 'Limit of the system from the governor setting', highlight: true },
    { value: '6 seconds', label: 'Approximately, for the actuator to recenter', highlight: false },

    { section: 'Blade Angles' },
    { value: '87°', label: 'Feather', highlight: false },
    { value: '25° to 35°', label: 'Approximate cruise', highlight: false },
    { value: '15°', label: 'Low pitch stop (power lever at IDLE)', highlight: false },
    { value: '-5°', label: 'Zero thrust (top of the reverse range marks)', highlight: false },
    { value: '-11°', label: 'Maximum reverse', highlight: false },

    { section: 'Acceleration' },
    { value: '2 seconds', label: 'Maximum time', highlight: 'warning' },
    { value: '2,420 rpm', label: 'Np', highlight: 'warning' },
    { value: '102.6 percent', label: 'N1', highlight: 'warning' },
    { value: '2,100 lb-ft', label: 'Torque', highlight: 'warning' },
    { value: '850 °C', label: 'ITT', highlight: 'warning' },

    { section: 'Maximum Reverse' },
    { value: '1 minute', label: 'Maximum time', highlight: 'warning' },
    { value: '2,100 rpm', label: 'Np', highlight: 'warning' },
    { value: '86 percent', label: 'N1', highlight: 'warning' },
    { value: '790 °C', label: 'ITT', highlight: 'warning' },
  ],
};

export const T44C_PROP_ANNUNCIATORS = {
  heading: 'Propeller System Annunciator Lights',
  items: [
    {
      label: 'LH / RH AUTOFEATHER ARMED',
      color: 'advisory',
      cause: 'Indicates autofeather system is armed.',
      response: 'Extinguishes if either propeller autofeathers or if the system is disarmed by retarding one power lever or placing the autofeather switch OFF.',
    },
    {
      label: 'PROP SYNC ON',
      color: 'caution',
      cause: 'Landing gear has been extended with prop sync system still on.',
      response: 'Discontinue prop sync system before landing.',
    },
    {
      label: 'PROP REV NOT READY',
      color: 'caution',
      cause: 'Prop levers not in HIGH RPM with landing gear handle down.',
      response: 'Place prop levers in HIGH RPM.',
    },
  ],
};

export const T44C_PROP_EPS = {
  heading: 'Propeller Emergency Procedures',
  items: [
    {
      title: 'PRIMARY GOVERNOR FAILURE/MALFUNCTION',
      subtitle: 'If the prop governor fails, the prop will either feather or overspeed.',
      memory: true,
      indications: [
        'Uncommanded and uncontrollable prop overspeed greater than 2,200 rpm. The overspeed governor will maintain a maximum prop speed of 2,288 ±40 rpm, but may not control minimum blade angle.',
        'Failed in the feather condition: thrust lost, torque increases, prop rpm decreases.',
      ],
      procedure: [
        'Attempt to adjust prop rpm to normal operating range by manipulating the prop lever. If normal rpm limits are restored, continue operation.',
        'If normal governing range cannot be maintained, as soon as practicable accomplish the following:',
        'Power lever — IDLE.',
        'Prop lever — FEATHER.',
        'Alternate Prop Feathering Checklist — As required.',
        'Land as soon as possible.',
      ],
    },
    {
      title: 'PROP LINKAGE FAILURE',
      subtitle: 'If the prop governor control linkage fails, the affected prop will go to 2,200 rpm or maintain the last rpm setting.',
      memory: false,
      procedure: [
        'Manipulate the prop lever to positively determine if the cockpit-prop control is lost.',
        'If cockpit prop control is lost and rpm remains within safe limits, match the opposite prop\'s speed with the uncontrolled one and land as soon as practicable.',
      ],
    },
    {
      title: 'ALTERNATE PROP FEATHERING',
      subtitle: 'If the prop linkage or governor fails and when the prop has not feathered by itself or the normal feathering procedures are ineffective, the prop can be feathered utilizing the autofeather system.',
      memory: false,
      procedure: [
        'Condition lever (failed prop) — FUEL CUTOFF.',
        'Power lever (operating engine) — Ensure a minimum of 500 lb-ft.',
        'Autofeather switch — Hold in TEST until the prop feathers.',
        'Emergency Shutdown Checklist — Execute.',
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
//  COMPONENT INFO: click-through detail, keyed to the targets in T44CPropDiagram.js.
//  A record with a title and no items names its part and opens nothing.
// ─────────────────────────────────────────────────────────────────────────────

export const T44C_PROP_INFO = {

  oilsupply: {
    title: 'Engine Oil Supply',
    items: [
      'Engine oil provides the hydraulic control in the propeller system.',
      'Higher oil pressure decreases the blade angle. A loss of oil pressure results in the propeller feathering.',
    ],
  },

  pump: {
    title: 'Governor Pump',
    items: [
      'The pitch and speed of each propeller are controlled by engine oil, boosted by a governor pump (375-400 psi) acting through the engine driven Primary Governor.',
    ],
  },
  relief: { title: 'Relief Valve' },

  primary: {
    title: 'Primary Propeller Governor',
    items: [
      'Each propeller lever establishes rpm for the respective propeller by altering the setting of a primary governor attached to the propeller gear reduction housing.',
      'The primary governor controls the prop rpm for the entire normal range of rpm by sensing the flyweight rotation against the speeder spring and metering oil through the pilot valve.',
      'If the propeller governor fails, the propeller will either feather or overspeed.',
      'The engine with the disabled prop may be operated to provide electrical power.',
    ],
    photos: [
      { src: '/systems/t44cprop/engine-front-and-accessory-sections.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },

  control: {
    title: 'Propeller Control',
    items: [
      'Each prop lever sets the rpm for its respective propeller by adjusting the speeder spring tension on top of the primary governor.',
      'If the prop governor control linkage fails, the affected prop will go to 2,200 rpm or maintain the last rpm setting.',
    ],
    photos: [
      { src: '/systems/t44cprop/quadrant-to-engine.webp', caption: 'Systems Course handout Figure 3-3, Power Quadrant Controls' },
      { src: '/systems/t44cprop/quadrant-lever-notes.webp', caption: 'Systems Course handout Figure 3-3, Power Quadrant Controls' },
    ],
  },
  speeder: { title: 'Speeder Spring' },
  flyweights: { title: 'Flyweights' },
  pilotvalve: { title: 'Pilot Valve' },
  spline: { title: 'Drive Spline' },
  oildump: { title: 'Oil Dump' },

  topping: {
    title: 'Fuel Topping Governor',
    items: [
      'The primary governor incorporates a pneumatic section which has an airline connected to the fuel control unit.',
      'If a propeller should stick or move too slowly during a transient condition, the corresponding governor would be unable to prevent an overspeed condition.',
      'To provide for this contingency, the pneumatic section of the primary governor acts as a fuel topping governor when the propeller rpm exceeds 2,332 rpm (2,200 rpm + 6 percent).',
      'This limits the fuel flow into the engine, thereby reducing the power driving the propeller.',
      'During propeller operation in the reverse range, the pneumatic section of the primary governor will be reset to allow a maximum of 2,100 rpm.',
    ],
  },

  overspeed: {
    title: 'Overspeed Governor',
    items: [
      'Should a primary governor malfunction (exceeding 2,200 rpm by more than 4 percent), an overspeed governor cuts in (2,288 ±40 rpm), dumping oil from the propeller to prevent rpm from exceeding safe limits.',
      'The overspeed governor may not control minimum blade angle.',
    ],
    photos: [
      { src: '/systems/t44cprop/engine-front-and-accessory-sections.webp', caption: 'Systems Course handout Figure 3-1, PT6A-34B Engine' },
    ],
  },
  rpmadjust: { title: 'RPM Adjustment (2288 RPM)' },

  reset: {
    title: 'Reset Solenoid for Governor Test Function',
    items: [
      'A solenoid actuated by the PROP GOV TEST switch enables the overspeed governor to be reset for test purposes (1,900 to 2,100 rpm).',
    ],
  },

  dumpvalve: {
    title: 'Autofeather Solenoid',
    items: [
      'Attached to the overspeed governor is the autofeather solenoid which automatically dumps oil to feather the propeller in the event of a severe power loss.',
      'Switch actuation applies current through an autofeather relay to a corresponding dump valve, causing the release of oil pressure that holds an established pitch angle on the blades of the affected propeller.',
      'Following the release of oil pressure, feathering movement is accomplished by the feathering springs assisted by centrifugal force applied to the blade shank counterweights.',
    ],
  },

  betavalve: {
    title: 'Beta Valve',
    items: [
      'Low pitch propeller position is determined by a mechanically actuated hydraulic stop.',
      'Power lever movement in the beta range (area from IDLE to REVERSE, 15 to -5° blade angle) controls propeller pitch only.',
      'Certain failures of the primary governor will cause the speed control as well as the beta valve to be inoperative.',
      'NATOPS Figure 2.8-1 omits the beta system. It is drawn here after the Systems Course handout, Figure 4-4.',
    ],
  },

  cambox: {
    title: 'Cam Box',
    items: [
      'Moving the power levers aft of IDLE without the engine running will result in damage to the reverse linkage mechanism.',
      'To prevent damage to reversing linkage, propeller levers must be in HIGH RPM position prior to propeller reversing.',
    ],
    photos: [
      { src: '/systems/t44cprop/quadrant-to-engine.webp', caption: 'Systems Course handout Figure 3-3, Power Quadrant Controls' },
      { src: '/systems/t44cprop/quadrant-lever-notes.webp', caption: 'Systems Course handout Figure 3-3, Power Quadrant Controls' },
    ],
  },

  lowstop: {
    title: 'Blade Angles',
    items: [
      'Feather at 87°.',
      'Approximate cruise at 25 to 35°.',
      'Low pitch stop at 15°.',
      'Zero thrust at -5°.',
      'Reverse at -11°.',
    ],
    photos: [
      { src: '/systems/t44cprop/blade-angle-idle.webp', caption: 'Systems Course handout Figure 4-3, Specific Blade Angles' },
      { src: '/systems/t44cprop/blade-angle-top-of-reverse.webp', caption: 'Systems Course handout Figure 4-3, Specific Blade Angles' },
      { src: '/systems/t44cprop/blade-angle-max-reverse.webp', caption: 'Systems Course handout Figure 4-3, Specific Blade Angles' },
    ],
  },

  blades: {
    title: 'Propeller',
    items: [
      'A three-bladed aluminum propeller is installed on each engine.',
      'These propellers are hydraulically controlled, constant-speed, full-feathering, and reversible.',
      'The blades are twisted to maintain even thrust.',
    ],
    photos: [
      { src: '/systems/t44cprop/spinner-deice-boots.webp', caption: 'Spinner and blade deicing boots' },
      { src: '/systems/t44cprop/prop-blade.webp', caption: 'Propeller blade' },
    ],
  },

  servo: {
    title: 'Servo Piston',
    items: [
      'Governor-boosted engine oil pressure moves the propeller blades to the high rpm (low-pitch) hydraulic stop and into reverse pitch.',
    ],
  },

  spring: {
    title: 'Feathering Spring',
    items: [
      'Feather springs and counterweights will normally feather the propeller anytime there is loss of boosted propeller governor oil pressure, including engine shutdowns on the ground and during any situation in which the propeller is not turning.',
    ],
  },

  counterweight: {
    title: 'Counterweight',
    items: [
      'The propellers consist of three aluminum blades with over-center bladeshank counterweights.',
      'Feathering is accomplished by the feathering springs assisted by centrifugal force applied to the blade shank counterweights.',
    ],
  },
  linkage: { title: 'Pitch Change Linkage' },
  seal: { title: 'Piston Seal' },

  powerlever: {
    title: 'Power Levers',
    items: [
      'The power levers regulate developed power from idle to maximum and operate so that forward movement increases N1.',
      'Distinct movement (pulling up and then aft on the power lever) is required to obtain beta or reverse thrust.',
      'Power lever movement in the beta range (area from IDLE to REVERSE, 15 to -5° blade angle) controls propeller pitch only.',
      'In the REVERSE range (-5 to -11° blade angle), power lever movement controls both N1 rpm and propeller pitch.',
      'The best power lever position for taxi is generally at the boundary of beta and reverse where an increase in engine rpm and engine noise is first detected.',
      'With the autofeather switch in the ARMED position, retarding one or both power levers below the 90% position will completely disengage the autofeather system.',
    ],
    photos: [
      { src: '/systems/t44cprop/quadrant-to-engine.webp', caption: 'Systems Course handout Figure 3-3, Power Quadrant Controls' },
      { src: '/systems/t44cprop/quadrant-lever-notes.webp', caption: 'Systems Course handout Figure 3-3, Power Quadrant Controls' },
    ],
  },

  proplever: {
    title: 'Propeller Levers',
    items: [
      'Two propeller levers on the control pedestal placarded PROP are used to regulate propeller speeds.',
      'Each lever controls a primary governor that acts to regulate propeller speeds within the normal operating range of 1,800 to 2,200 rpm.',
      'The full forward position is placarded TAKEOFF, LANDING AND REVERSE, and also HIGH RPM. Full aft position is placarded FEATHER.',
      'As a lever is moved aft, passing through the propeller governing range but stopping at the feathering detent, propeller rpm will correspondingly decrease to the lowest limit.',
      'Moving a propeller lever aft past the detent into FEATHER will feather the propeller.',
      'To unfeather, the propeller lever is pushed forward into the governing range.',
      'With the power levers at idle and the condition levers at low idle, propeller rpm should read between 900 and 1,100 rpm.',
    ],
  },

  condlever: {
    title: 'Condition Levers',
    items: [
      'The condition levers are used to start or stop fuel supply to a corresponding engine and control engine idle speeds.',
      'The levers have three placarded positions: FUEL CUTOFF, LOW IDLE, and HI IDLE.',
      'The start control unit is a mechanical fuel control valve operated by the condition levers.',
      'Placed in the FUEL CUTOFF position, the start control unit is closed and fuel flow to the corresponding engine is terminated.',
      'Forward movement of the levers from the FUEL CUTOFF position will set the fuel control units to provide a minimum of 51-percent N1 in the LOW IDLE position (normally 51 to 54 percent) and a minimum of 70 percent in the HI IDLE position (normally 70 to 73 percent).',
    ],
  },

  afswitch: {
    title: 'AUTOFEATHER Switch',
    items: [
      'Autofeathering is controlled by a propeller AUTOFEATHER switch on the left subpanel.',
      'The three-position switch is placarded ARM, OFF, and TEST and is spring loaded from TEST to OFF.',
      'The ARM position is used during takeoff, landing, and at the discretion of the Aircraft Commander.',
      'The TEST position of the switch enables the pilot to check readiness of the autofeather systems below 90 ±2 percent N1.',
      'If the prop linkage or governor fails and when the prop has not feathered by itself or the normal feathering procedures are ineffective, the prop can be feathered utilizing the autofeather system.',
    ],
  },

  govtest: {
    title: 'PROP GOV TEST Switch',
    items: [
      'One two-position switch on the left subpanel is provided for operational test of the propeller systems.',
      'A solenoid actuated by the PROP GOV TEST switch enables the overspeed governor to be reset for test purposes (1,900 to 2,100 rpm).',
      'The propeller governor test circuit(s) are protected by a circuit breaker placarded PROP GOV located in the ENGINE group on the copilot outboard subpanel.',
    ],
  },

  syncswitch: {
    title: 'PROP SYNC Switch',
    items: [
      'One two-position switch located on the control quadrant is placarded PROP SYNC ON -- OFF and completes the circuit for propeller synchronization.',
      'System operation requires synchronization of the propellers in the normal manner and then selecting ON position of the PROP SYNC switch.',
      'When the switch is placed in the OFF position, the actuator will automatically run to the center range before stopping.',
    ],
    photos: [
      { src: '/systems/t44cprop/prop-sync-switch.webp', caption: 'PROP SYNC switch' },
    ],
  },

  gear: {
    title: 'Landing Gear Handle',
    items: [
      'One yellow caution light placarded PROP REV NOT READY, on the annunciator panel, alerts the pilot NOT to reverse the propellers.',
      'It illuminates when the landing gear selector handle is down and the propeller levers are NOT at the HIGH RPM position.',
      'If the synchrophaser system is in use and the landing gear is extended (as in an approach for landing), a yellow annunciator light placarded PROP SYNC ON will illuminate.',
    ],
  },

  np: {
    title: 'Propeller Tachometer',
    items: [
      'Green arc 1,800 to 2,200 rpm, red line at 2,200 rpm.',
      'When a lever is placed at HIGH RPM, the propeller may attain a static rpm of 2,200, depending upon power lever position.',
    ],
  },
  torque: { title: 'Torquemeter' },
  n1: { title: 'Gas Generator Tachometer (N1)' },

  autofeather: {
    title: 'Autofeather System',
    items: [
      'An automatic feathering system, if armed, will sense loss of torque oil pressure and will feather an unpowered propeller.',
      'Automatic feathering can occur only when the propeller AUTOFEATHER switch is in the ARM position, both power levers are at a position that would normally correspond to 90 ±2 percent N1 or greater, and the torque value of one engine drops below 200 ±40 lb-ft.',
      'The autofeather system has a cross-interlocking safety feature designed into the control circuit to prevent automatic feathering of both propellers.',
      'Before a propeller feathers automatically, the interlock disarms the autofeather circuit of the opposite propeller.',
      'After feathering has occurred for one propeller, the opposite propeller can be feathered only by the manual control.',
      'Do not pull the power levers to idle during the autofeathering sequence as the autofeather system would be disarmed while feathering.',
    ],
  },

  leverswitch: {
    title: 'Power Lever Switches',
    items: [
      'Complete arming of the system is accomplished when both power levers are advanced to or above a position corresponding to 90-percent N1 and the autofeather switch is in the ARMED position.',
      'The TEST position of the autofeather system allows the 90% N1 power lever micro-switch to be bypassed to facilitate ground testing of the autofeather system.',
    ],
  },

  switch410: {
    title: 'Torque Switch, 410 ±50 lb-ft',
    items: [
      'When the affected engine drops below 410 ±50 lb-ft torque, the first torque sensing switch turns off the autofeather system for the opposite engine and deenergizes the opposite engine\'s autofeather light.',
    ],
  },

  switch200: {
    title: 'Torque Switch, 200 ±40 lb-ft',
    items: [
      'When the affected engine drops below 200 ±40 lb-ft torque, the second torque sensing switch causes the autofeather system to activate, completing the circuit to the solenoid.',
    ],
  },

  sync: {
    title: 'Propeller Synchrophaser',
    items: [
      'The propeller synchrophaser system is designed for in-flight use only.',
      'When in use, the system will automatically "slave" the right propeller rpm to the left "master" propeller.',
      'One function is to synchronize the propellers to the same prop rpm read on the gauge. This lowers the ambient noise level in the cabin.',
      'The other function is to phase the blades so that no two blades pass the fuselage at the same time, which reduces airframe stress.',
      'To prevent the right propeller from losing excessive rpm if the left propeller is feathered while the synchrophaser is in use, the system is limited to ±30 rpm from the governor setting.',
      'Right propeller may not fully feather with propeller sync on.',
    ],
  },

  speedpickup: {
    title: 'Magnetic Speed Pickup',
    items: [
      'Both props have a magnetic speed pickup mounted in their overspeed governor and three magnetic phase pickups mounted on their de-ice slip ring which transmits electronic pulses to a control unit.',
    ],
  },

  phasepickup: {
    title: 'Magnetic Phase Pickups',
    items: [
      'Both props have a magnetic speed pickup mounted in their overspeed governor and three magnetic phase pickups mounted on their de-ice slip ring which transmits electronic pulses to a control unit.',
    ],
  },

  controlunit: {
    title: 'Control Unit',
    items: [
      'The control unit converts any pulse rate differences into correction commands and these correction commands are then transmitted to an actuator motor mounted on the right engine.',
    ],
  },

  actuator: {
    title: 'Actuator Motor',
    items: [
      'The actuator motor then "trims" the right propeller governor assembly to exactly match the left propeller rpm while leaving the propeller control lever position constant.',
      'If the synchrophaser system is unable to adjust the right propeller to the left, the actuator has reached its travel limit.',
      'To recenter the actuator: PROP SYNC switch OFF, synchronize the propellers manually, PROP SYNC switch ON.',
      'The recentering process will take approximately 6 seconds.',
    ],
  },
};
