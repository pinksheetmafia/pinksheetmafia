import { aliasesFrom } from '../epsLimits/controlMatch';
import leftSrc from './images/t45c-left-console.webp';
import mainSrc from './images/t45c-main-panel.webp';
import rightSrc from './images/t45c-right-console.webp';

// The T-45C cockpit poster and its click targets, in the TH-73A's shape (TH73A/th73aPoster.js; T44C/
// t44cPoster.js has the long account of how a record works). Every `box` is [left, top, width,
// height] as FRACTIONS of its own region image. tools/crop-posters.py cuts the three regions from
// the T-45C cockpit poster with the sheet's background left transparent, so they sit on the page
// as Primary's console pictures do: the left console, the main panel (HUD and standby compass
// above it, the gear handle panel, the centre pedestal, the hook and parking brake handles, and
// the MASTER ARM panel), and the right console.
//
// Where each control is, from the NATOPS (A1-T45AC-NFM-000) Ch. 2: the ENGINE switch on the left
// console (§2.1.3.4); the GTS start button on the front face of the throttle grip (§2.1.3.7) and
// the speed brake switch on its inboard side (Figure 2.1-1, §2.8); the J-shaped PARKING BRAKE
// handle on the right vertical console (§2.11.7.2); the AIR FLOW knob on the right console
// (§2.18.4.1). The throttle
// grip is drawn too small here to tell its buttons apart, so the throttle is one target for the
// throttle, its GTS start button, its speed brake switch and its microphone switch (Transmit), as
// Primary's PCL is one target for the PCL and its speed brake.
//
// The images are imported, not served from public/, because an unlisted program's images should
// ship only in the chunk that uses them.

// The spin check names four instruments; the three drawn here each answer it.
const SPIN_CHECK = 'Check altitude, AOA, Airspeed, and turn needle';
const FIRE_CHECK = 'Check for secondary indications of fire';
const DESCENT_MSL = 'Initiate controlled descent to below 18,000 feet MSL';
const DESCENT_CABIN = 'Descend below 10,000 feet cabin altitude.';

// A step that is a thing the pilot does rather than a control is answered by what does it, as
// Primary's stick answers Descent and Climb: a descent by the stick or the altimeter it is flown
// to, a go-around by the throttle, warning the other cockpit by the throttle's ICS switch.

const SPOTS = {
  'main-panel': [
    { box: [0.34, 0.385, 0.068, 0.08], label: 'AOA indicator',
      action: 'Maintain 24 units AOA', actions: ['Maintain 24 units AOA', SPIN_CHECK] },
    { box: [0.148, 0.528, 0.058, 0.075], label: 'Airspeed indicator',
      action: 'Airspeed', actions: ['Airspeed', SPIN_CHECK],
      values: { Airspeed: ['Reduce (as practical)'] } },
    { box: [0.23, 0.528, 0.058, 0.075], label: 'Altimeter',
      action: SPIN_CHECK, actions: [SPIN_CHECK, DESCENT_MSL] },
    // The cabin altimeter on the pedestal: what the decompression and hypoxia descents are flown to.
    { box: [0.49, 0.862, 0.058, 0.072], label: 'Cabin altimeter', action: DESCENT_CABIN },
    // EGT/RPM is read off two gauges; either answers the check. Same action, different `id`. A
    // rising EGT is one of the FIRE light's secondary indications (Figure 12.1-1), so they answer
    // that check too.
    { id: 'rpm', box: [0.688, 0.522, 0.058, 0.075], label: 'RPM indicator',
      action: 'EGT/RPM', actions: ['EGT/RPM', FIRE_CHECK], values: { 'EGT/RPM': ['Check'] } },
    { id: 'tgt', box: [0.75, 0.567, 0.058, 0.075], label: 'TGT indicator',
      action: 'EGT/RPM', actions: ['EGT/RPM', FIRE_CHECK], values: { 'EGT/RPM': ['Check'] } },
    // The warning lights and the FIRE light: the EGT/RPM, OIL PRESS and HYD lights are among the
    // secondary indications of fire Figure 12.1-1 lists.
    { box: [0.573, 0.38, 0.1, 0.075], label: 'Warning lights', action: FIRE_CHECK },
    { box: [0.81, 0.695, 0.075, 0.11], label: 'Hook handle',
      action: 'Hook', values: ['Down (if required)', 'Down'] },
    { box: [0.862, 0.81, 0.083, 0.075], label: 'Parking brake handle',
      action: 'Parking brake handle', values: ['Pull', 'Pull (if required)'] },
  ],
  'left-console': [
    { box: [0.24, 0.19, 0.49, 0.23], label: 'Throttle',
      action: 'Throttle',
      actions: ['Throttle', 'GTS Start Button', 'Speed brakes', 'Minimize throttle movements', 'Transmit',
        'Go around', 'Go-around', 'Warn other cockpit occupant / secure loose items'],
      values: {
        Throttle: ['Off', 'Idle', 'MRT', 'Slowly advance to minimum for safe flight',
          'Minimum for safe flight', 'Set and maintain 78 to 87% rpm', 'Set minimum 80% rpm',
          'Off (allow 30 seconds to drain if practical)'],
        'GTS Start Button': ['Press'],
        'Speed brakes': ['Extend', 'Retract'],
      } },
    { box: [0.79, 0.22, 0.11, 0.045], label: 'ANTI-SKID switch',
      action: 'Anti-skid switch', values: ['Off'] },
    { box: [0.74, 0.28, 0.14, 0.125], label: 'FLAPS/SLATS lever',
      action: 'FLAPS/SLATS lever', values: ['Return to previous setting'] },
    { box: [0.69, 0.54, 0.1, 0.05], label: 'ENGINE switch',
      action: 'Engine switch', values: ['Off'] },
    { box: [0.6, 0.61, 0.2, 0.09], label: 'FUEL SHUTOFF handle',
      action: 'Fuel Shutoff Handle', values: ['Pull'] },
    { box: [0.3, 0.83, 0.18, 0.06], label: 'OBOGS FLOW selector',
      action: 'OBOGS flow selector(s)', values: ['Off'] },
  ],
  'right-console': [
    { box: [0.04, 0.695, 0.25, 0.06], label: 'BATT switches',
      action: 'Batt switches', values: ['Off'] },
    { box: [0.39, 0.695, 0.09, 0.06], label: 'GEN switch',
      action: 'Gen switch', values: ['Off'] },
    { box: [0.07, 0.87, 0.2, 0.1], label: 'AIR FLOW knob',
      action: 'Air Flow Knob', values: ['Off (below 18,000 feet MSL if possible)'] },
  ],
};

// Primary's control stick (public/images/stick.webp), drawn under the main panel between the two
// groups of buttons as Primary draws it. It answers the stick steps, the paddle switch at the base
// of its grip (NATOPS §2.6), and the descents, as Primary's stick answers Descent.
const STICK = {
  box: [0, 0, 1, 1], label: 'Control stick',
  action: 'Lateral stick',
  actions: ['Lateral stick', 'Longitudinal stick', 'Controls', 'Paddle switch', DESCENT_MSL, DESCENT_CABIN],
  values: {
    'Lateral stick': ['Full opposite turn needle', 'Full with turn needle', 'Neutralize'],
    'Longitudinal stick': ['Neutralize'],
    Controls: ['Neutralize / forcibly center rudder pedals'],
    'Paddle switch': ['Press'],
  },
};

// What nothing drawn does, as Primary's short buttons beside its stick: each one answers every
// step that is the same thing in the cockpit. The seat carries the ejection seat, its height
// switch (§2.16.6.5) and the emergency oxygen green ring on its cushion (§2.16.2); the MDC firing
// handle is on the canopy rail (§2.15.3.3); the toe brakes are on the rudder pedals (§2.11.7.3).
export const T45C_BUTTONS = [
  { label: 'Seat / Green ring', action: 'Ejection Seats',
    actions: ['Ejection Seats', 'Seat', 'Emergency oxygen green ring(s)'],
    values: { 'Ejection Seats': ['Safe'], Seat: ['Lower'], 'Emergency oxygen green ring(s)': ['Pull'] } },
  { label: 'Canopy MDC handle', action: 'MDC Firing Handle', values: ['Pull'] },
  { label: 'Mask', action: 'Mask', values: ['On/tight'] },
  { label: 'Rudder pedals / Brakes', action: 'Brakes',
    actions: ['Brakes', 'Rudder pedal', 'Controls'],
    values: {
      Brakes: ['Apply', 'Release prior to crossing the arresting gear', 'Release', 'Apply gradually'],
      'Rudder pedal': ['Full opposite turn needle', 'Smoothly center'],
      Controls: ['Neutralize / forcibly center rudder pedals'],
    } },
  { label: 'Eject / Land', action: 'Eject', actions: ['Eject', 'Land as soon as possible'] },
];

// The steps that hand off to another procedure, named for it, as Primary's PEL, ELP and Airstart.
export const T45C_XREFS = [
  { label: 'Airstart', action: 'Execute airstart' },
  { label: 'Engine failure', action: 'Execute engine failure procedure' },
  { label: 'Abort', action: 'Abort' },
  { label: 'Emergency shutdown / egress', action: 'Execute emergency shutdown / egress' },
  { label: 'Adverse physiological symptoms', action: 'Execute Adverse Physiological Symptoms (as required)' },
];

export const T45C_POSTER = {
  // `?spots=<region>` and `?boxes` work on the live site for this poster while its boxes are
  // first-pass and the program is unlisted. Delete this once the boxes are settled.
  publicSpots: true,
  regions: [
    {
      id: 'main-panel',
      label: 'Main Panel',
      src: mainSrc,
      alt: 'T-45C front cockpit: the HUD and standby compass over the main instrument panel, '
        + 'with the two multifunction displays, the MASTER ARM panel at far left, the landing gear '
        + 'panel at lower left, the centre pedestal and the hook and parking brake handles at lower right',
      spots: SPOTS['main-panel'],
    },
    {
      id: 'left-console',
      label: 'Left Console',
      src: leftSrc,
      alt: 'T-45C left console: the throttle quadrant, the fuel control and engine panel, the '
        + 'fuel shutoff handle and the OBOGS panel',
      spots: SPOTS['left-console'],
    },
    {
      id: 'right-console',
      label: 'Right Console',
      src: rightSrc,
      alt: 'T-45C right console: the NAV, TACAN and radio panels, the IFF, the electrical power '
        + 'panel, the interior and exterior lights and the ECS panel',
      spots: SPOTS['right-console'],
    },
    {
      id: 'stick',
      label: 'Control Stick',
      src: '/images/stick.webp',
      alt: 'Control stick',
      spots: [STICK],
    },
  ],
  actions: [...T45C_BUTTONS, ...T45C_XREFS],
};

export const T45C_ALIASES = aliasesFrom(T45C_POSTER);

export const t45cRegion = (id) => T45C_POSTER.regions.find((r) => r.id === id);
