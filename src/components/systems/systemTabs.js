// The seven systems that have a diagram: the :tab value in /primary/systems/:tab and its nav label.
//
// Split out from Systems.js so a consumer can name a system without importing the diagrams
// themselves — the discuss item pages link here, and pulling Systems.js in would drag all seven
// schematics into the discuss bundle.
//
// Adding a system: one line here, plus its component in the DIAGRAMS map in Systems.js.
// In the order the syllabus briefs them (Echo, FAM4201 to FAM4302). An `unlisted` system is
// reached by its address only: it has no button in the sub-navbar unless it is the one open,
// and the page opens on the first listed system.
export const SYSTEM_TABS = [
  { id: 'engine', label: 'Engine' },
  { id: 'hyds',  label: 'Hydraulics' },
  { id: 'oil',   label: 'Oil' },
  { id: 'prop',  label: 'Propeller' },
  { id: 'elec',  label: 'Electrical' },
  { id: 'obogs', label: 'OBOGS' },
  { id: 'fuel',  label: 'Fuel' },
];

// The T-44C's systems, at /t44c/systems/:tab.
export const T44C_SYSTEM_TABS = [
  { id: 'fuel', label: 'Fuel' },
  { id: 'elec', label: 'Electrical' },
  { id: 'prop', label: 'Propeller' },
  { id: 'engine', label: 'Engines' },
];
