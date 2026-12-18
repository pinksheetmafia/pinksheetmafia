import React from 'react';
import { cardFieldsIn } from '../epsLimits/SingleLimits';
import { GRID } from './t45cGrid';

// Single Mode on the T-45C's limits page: the sheet one box at a time (the card shape and the
// blanks' sizes are in epsLimits/SingleLimits.js), as the TH-73A's (TH73A/th73aCards.js). Each box
// of the engine grid is a card named for its row and column; the two notes, each with blanks, are
// shown under the one box they hang on. Every other line of the sheet is a card, named for its
// section where the line says nothing without it.

export const NOTES = {
  1: {
    fields: ['note1Overshoot', 'note1Seconds'],
    body: (inp) => <>Maximum overshoot of {inp('note1Overshoot')} °C for {inp('note1Seconds')} seconds.</>,
  },
  2: {
    fields: ['note2Overshoot', 'note2Seconds', 'note2Light'],
    body: (inp) => <>Maximum overshoot of {inp('note2Overshoot')} °C for {inp('note2Seconds')} seconds. (The
      EGT/RPM warning light will operate at {inp('note2Light')} ±8 °C.)</>,
  },
  3: {
    fields: ['note3Shift', 'note3Feet', 'note3Degrees'],
    body: (inp) => <>Maximum shift in engine idle rpm between the Poststart and Engine Shutdown checks,
      corrected for standard day, is {inp('note3Shift')} percent. Idle rpm will normally increase
      approximately 1 percent for every {inp('note3Feet')} foot increase in altitude and 1 percent for
      every {inp('note3Degrees')} °C in ambient temperature.</>,
  },
};

const COLUMN_HEADS = ['MAXIMUM N2 RPM (%)', 'MAXIMUM EGT (°C)', 'TIME LIMIT'];
const numbersIn = (marker) => (marker.match(/\d+/g) || []).map(Number);

const gridCards = GRID.flatMap(([row, ...cells]) => cells.flatMap((spec, i) => {
  const [field, marker = '', , after, before] = Array.isArray(spec) ? spec : [spec];
  if (typeof field !== 'string') return [];
  return [{
    title: `${row} / ${COLUMN_HEADS[i]}`,
    fields: [field],
    body: (inp) => <>{before && `${before} `}{inp(field, 'm')}{after && ` ${after}`}{marker && <sup> {marker}</sup>}</>,
    notes: marker ? numbersIn(marker) : [],
  }];
}));

const line = (fields, body, title) => ({ title, fields, body, notes: [] });

const ENGINE = 'ENGINE';
const STARTING = 'STARTING';
const FUEL = 'FUEL';
const SYSTEMS = 'SYSTEM OPERATION LIMITATIONS';
const XWIND = 'MAXIMUM 90° CROSSWIND COMPONENT';
const PROHIBITED = 'PROHIBITED MANEUVERS';
const WEIGHT = 'WEIGHT LIMITATIONS';
const ACCEL = 'ACCELERATION';
const ROLL = 'SIDESLIP AND ROLL';

// In the sheet's order: the grid row by row, then down the left column and the right.
export const CARDS = [
  ...gridCards,

  line(['idleBelowKias', 'idleAboveAlt'], (inp) => <>THROTTLE AT IDLE BELOW {inp('idleBelowKias')} KIAS ABOVE {inp('idleAboveAlt', 'm')} FT MSL</>, ENGINE),
  line(['slowKias', 'slowAboveAlt'], (inp) => <>SLOW THROTTLE MOVEMENTS AT {inp('slowKias', 'm')} KIAS ABOVE {inp('slowAboveAlt', 'm')} FT MSL</>, ENGINE),
  line(['idleBeforeShutdown'], (inp) => <>STABILIZED AT IDLE BEFORE SHUTDOWN: {inp('idleBeforeShutdown')} SEC</>, ENGINE),
  line(['subIdleN2', 'subIdleAlt'], (inp) => <>SUB-IDLE FLAMEOUT RISK BELOW {inp('subIdleN2')} % N2 ABOVE {inp('subIdleAlt', 'm')} FT MSL</>, ENGINE),

  line(['manualAbove20'], (inp) => <>MANUAL FUEL CONTROL, MAX N2 ABOVE 20,000 FT MSL: {inp('manualAbove20')} %</>, ENGINE),
  line(['manualAtOrBelow20'], (inp) => <>MANUAL FUEL CONTROL, MAX N2 AT OR BELOW 20,000 FT MSL: {inp('manualAtOrBelow20')} %</>, ENGINE),

  line(['startMinN2'], (inp) => <>ENGINE: MINIMUM N2 FOR START: {inp('startMinN2')} %</>, STARTING),
  line(['startLightOff'], (inp) => <>ENGINE: LIGHT-OFF WITHIN: {inp('startLightOff')} SEC</>, STARTING),
  line(['startBattVolts'], (inp) => <>ENGINE: MINIMUM VOLTAGE, EACH BATTERY: {inp('startBattVolts')} V</>, STARTING),
  line(['startAttempts', 'startCoolDown'], (inp) => <>ENGINE: MAX {inp('startAttempts')} SUCCESSIVE ATTEMPTS, THEN {inp('startCoolDown')} MIN COOL DOWN</>, STARTING),

  line(['gtsInterval'], (inp) => <>GTS: MINIMUM INTERVAL BETWEEN START ATTEMPTS: {inp('gtsInterval')} MIN</>, STARTING),
  line(['gtsAttempts', 'gtsCoolDown'], (inp) => <>GTS: AFTER {inp('gtsAttempts')} CONSECUTIVE ATTEMPTS: {inp('gtsCoolDown')} MIN</>, STARTING),
  line(['gtsReliable'], (inp) => <>GTS: STARTS NOT RELIABLE ABOVE: {inp('gtsReliable', 'm')} FT MSL</>, STARTING),

  line(['fuelFreeze'], (inp) => <>FREEZE POINT, A++ (F-24), JET A, A++ 100 (F-27): {inp('fuelFreeze')} °C</>, FUEL),
  line(['fuelTatMargin'], (inp) => <>KEEP INDICATED TAT ABOVE FREEZE POINT PLUS: {inp('fuelTatMargin')} °C</>, FUEL),

  line(['maxAltitude'], (inp) => <>MAXIMUM ALTITUDE: {inp('maxAltitude', 'm')} FT MSL</>),
  line(['maxKcas', 'maxMach'], (inp) => <>MAXIMUM AIRSPEED: {inp('maxKcas')} KCAS OR {inp('maxMach')} MACH</>),

  line(['gwTakeoff'], (inp) => <>FIELD TAKEOFF: {inp('gwTakeoff', 'm')} LB</>, WEIGHT),
  line(['gwCatapult'], (inp) => <>CATAPULT: {inp('gwCatapult', 'm')} LB</>, WEIGHT),
  line(['gwLanding'], (inp) => <>FIELD LANDING, FCLP, CARRIER LANDING: {inp('gwLanding', 'm')} LB</>, WEIGHT),

  line(['gSymAbove5', 'gSymBelow5'], (inp) => <>SYMMETRICAL MAX: {inp('gSymAbove5')} G ABOVE 5,000 FT MSL, {inp('gSymBelow5')} G BELOW</>, ACCEL),
  line(['gSymMinSubsonic', 'gSymMinMach'], (inp) => <>SYMMETRICAL MIN: {inp('gSymMinSubsonic')} G BELOW 0.80 MACH, {inp('gSymMinMach')} G AT OR ABOVE</>, ACCEL),
  line(['gUnsymAbove5', 'gUnsymBelow5'], (inp) => <>UNSYMMETRICAL MAX: {inp('gUnsymAbove5')} G ABOVE 5,000 FT MSL, {inp('gUnsymBelow5')} G BELOW</>, ACCEL),
  line(['gUnsymMinSlow', 'gUnsymMinMid', 'gUnsymMinMach'], (inp) => <>UNSYMMETRICAL MIN: {inp('gUnsymMinSlow')} G BELOW 260 KIAS, {inp('gUnsymMinMid')} G TO 0.80 MACH, {inp('gUnsymMinMach')} G AT OR ABOVE</>, ACCEL),
  line(['gReducedAbove'], (inp) => <>LIMITS REDUCED ABOVE GROSS WEIGHT: {inp('gReducedAbove', 'm')} LB</>, ACCEL),

  line(['gGearSym'], (inp) => <>GEAR OR FLAPS DOWN, SYMMETRICAL: {inp('gGearSym', 'm')} G</>, ACCEL),
  line(['gGearUnsym'], (inp) => <>GEAR OR FLAPS DOWN, UNSYMMETRICAL: {inp('gGearUnsym', 'm')} G</>, ACCEL),

  line(['vGear'], (inp) => <>LANDING GEAR, TRANSITION/EXTENDED: {inp('vGear')} KIAS</>, SYSTEMS),
  line(['vFlaps'], (inp) => <>FLAPS/SLATS, TRANSITION/EXTENDED: {inp('vFlaps')} KIAS</>, SYSTEMS),
  line(['vHook'], (inp) => <>ARRESTING HOOK, TRANSITION/EXTENDED: {inp('vHook')} KIAS</>, SYSTEMS),
  line(['windCanopyOpen'], (inp) => <>CANOPY FULL OPEN, STATIONARY AND TOWING: {inp('windCanopyOpen')} KT WIND</>, SYSTEMS),
  line(['windTaxiCanopyOpen'], (inp) => <>TAXI WITH CANOPY FULL OPEN: {inp('windTaxiCanopyOpen')} KT WIND</>, SYSTEMS),
  line(['gsTires'], (inp) => <>TIRES, ON DECK: {inp('gsTires')} KT GROUNDSPEED</>, SYSTEMS),
  line(['gsNws'], (inp) => <>NOSE WHEEL STEERING, ON DECK: {inp('gsNws')} KT GROUNDSPEED</>, SYSTEMS),
  line(['hotRefuelFuel'], (inp) => <>HOT REFUELING, PRECHECK UNSUCCESSFUL: FUEL LEVEL {inp('hotRefuelFuel', 'm')} LB</>, SYSTEMS),

  line(['sideslipKnots'], (inp) => <>MINIMIZE SIDESLIP, GEAR IN TRANSITION OR EXTENDED, ABOVE: {inp('sideslipKnots')} KT</>, ROLL),
  line(['rollMinAoa'], (inp) => <>NO LARGE LATERAL INPUTS BELOW: {inp('rollMinAoa')} UNITS AOA</>, ROLL),
  line(['rollGearDownBank'], (inp) => <>GEAR AND/OR FLAPS/SLATS DOWN, MAXIMUM BANK: {inp('rollGearDownBank')} DEG</>, ROLL),

  line(['rollAKias', 'rollALow', 'rollAHigh', 'rollAHalf'], (inp) => <>CRUISE, 0 TO {inp('rollAKias')} KIAS: 360° FROM {inp('rollALow')} TO {inp('rollAHigh')} G, THEN 180° (360° WITH HALF LATERAL STICK AND HALF RUDDER TO {inp('rollAHalf')} G)</>, ROLL),
  line(['rollBMach', 'rollBLow', 'rollBHigh', 'rollBHalf'], (inp) => <>CRUISE, ABOVE 260 KIAS TO {inp('rollBMach')} MACH: 360° FROM {inp('rollBLow')} TO {inp('rollBHigh')} G, THEN 180° (360° WITH HALF LATERAL STICK AND HALF RUDDER TO {inp('rollBHalf')} G)</>, ROLL),
  line(['rollCLow', 'rollCHigh'], (inp) => <>CRUISE, ABOVE 0.8 MACH: 360° FROM {inp('rollCLow')} TO {inp('rollCHigh')} G, THEN 180°</>, ROLL),

  line(['xwindDry'], (inp) => <>SINGLE AIRCRAFT (DRY RUNWAY): {inp('xwindDry')} KT</>, XWIND),
  line(['xwindWet'], (inp) => <>SINGLE AIRCRAFT (WET RUNWAY): {inp('xwindWet')} KT</>, XWIND),
  line(['xwindSection'], (inp) => <>SECTION TAKEOFF: {inp('xwindSection')} KT</>, XWIND),
  line(['xwindNwsOff'], (inp) => <>NWS OFF/FAILED: {inp('xwindNwsOff')} KT</>, XWIND),
  line(['hiGainTaxi'], (inp) => <>HIGH GAIN NWS ONLY BELOW: {inp('hiGainTaxi')} KT GROUNDSPEED</>),

  line(['pmIntentional'], (inp) => <>INTENTIONAL {inp('pmIntentional', 'l')}</>, PROHIBITED),
  line(['pmCrossControl'], (inp) => <>ROLLING CROSS-CONTROL MANEUVERS OF MORE THAN {inp('pmCrossControl')} DEG BANK ANGLE CHANGE</>, PROHIBITED),
  line(['pmZeroG'], (inp) => <>SUSTAINED ZERO OR NEGATIVE G FLIGHT FOR MORE THAN {inp('pmZeroG')} SEC</>, PROHIBITED),
  line(['pmBetweenG'], (inp) => <>LESS THAN {inp('pmBetweenG')} SEC BETWEEN NEGATIVE G OR ZERO G MANEUVERS</>, PROHIBITED),
  line(['pmLateralAoa'], (inp) => <>LATERAL/DIRECTIONAL INPUTS BELOW {inp('pmLateralAoa')} UNITS AOA</>, PROHIBITED),
  line(['pmEmerFlapsSec', 'pmEmerFlapsRpm'], (inp) => <>EMER FLAPS WITH NORMAL HYD 1 POWER: MAX {inp('pmEmerFlapsSec')} SEC WITH RPM AT OR BELOW {inp('pmEmerFlapsRpm')} %</>, PROHIBITED),

];

export const cardFields = cardFieldsIn(NOTES);
