import React from 'react';
import useLimitsDrill from '../epsLimits/useLimitsDrill';
import LimitsControls from '../epsLimits/LimitsControls';
import { SingleView, SingleHeader, useDrillSingle } from '../epsLimits/SingleLimits';
import { CARDS, NOTES, cardFields } from './t45cCards';
import { GRID, COLUMNS } from './t45cGrid';
import { T45C_LIMITS, T45C_LIMIT_GROUPS } from './t45cData';

// The T-45C operating limits as a sheet to fill in from memory. As with the TH-73A's
// (TH73A/TH73ALimits.js), there is no limits exam sheet to recreate, so this is the site's own
// selection from NATOPS Chapter 4, each banner naming its section. The answers are data
// (t45cData.js) and the behaviour is the shared drill.
//
// It wears the T-44C sheet's classes (`.t44c-*` in style.css) and keeps their shape: the engine
// grid (Figure 4.2-1) across the top, its notes under it, then two boxed columns of rows. A list
// of one-blank rows is right-aligned, as the T-44C's airspeed list is, so the blanks line up.

function T45CLimits({ isGameActive = false, onGameComplete }) {
  const drill = useLimitsDrill(T45C_LIMITS, T45C_LIMIT_GROUPS, { isGameActive, onGameComplete });
  // Single Mode: the sheet one box at a time (t45cCards.js).
  const { single, inp, onKeyDown } = useDrillSingle(drill, CARDS, cardFields, isGameActive);

  // One blank. `label` is what a screen reader reads; `size` sets how wide it draws.
  const b = (key, label, size = 'md') => (
    <input
      type="text"
      aria-label={label}
      className={`t44c-blank t44c-blank--${size} ${drill.inputClass(key)}`}
      value={drill.value(key)}
      onChange={(e) => drill.onChange(key, e.target.value)}
    />
  );

  const cell = (spec, rowLabel, colLabel) => {
    if (Array.isArray(spec)) {
      const [key, marker, size = 'sm', after, before] = spec;
      return (
        <>
          {before && `${before} `}
          {b(key, `${rowLabel} ${colLabel}`, size)}
          {after && ` ${after}`}
          {marker && <sup> {marker}</sup>}
        </>
      );
    }
    if (typeof spec === 'string') return b(spec, `${rowLabel} ${colLabel}`, 'fill');
    return spec;
  };

  return (
    <div className="limits-eps-container t44c-page" onKeyDown={onKeyDown}>
      <SingleHeader title="T-45C Operating Limits" single={single} isGameActive={isGameActive} />
      <p className="page-subtitle">
        Do not include units, just numbers. For values with a range use the format "min-max" or "min to max".
        There is no T-45C limits exam sheet. This is a custom selection from NATOPS Chapter 4.
      </p>

      {single.on ? <SingleView single={single} notes={NOTES} inp={inp} /> : (
      <div className="t44c-sheet">
        <div className="t44c-gridwrap">
          <table className="t44c-grid">
            <thead>
              <tr>
                <th colSpan={4} className="t44c-banner">F405-RR-401 OPERATING LIMITATIONS (NATOPS FIGURE 4.2-1)</th>
              </tr>
              <tr>
                <th>CONDITION</th>
                <th>MAXIMUM N<sub>2</sub><br />RPM (%)</th>
                <th>MAXIMUM<br />EGT (°C)</th>
                <th>TIME LIMIT</th>
              </tr>
            </thead>
            <tbody>
              {GRID.map(([label, ...cells]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {cells.map((spec, i) => (
                    <td key={COLUMNS[i]}>{cell(spec, label, COLUMNS[i])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="t44c-banner t44c-banner--section">NOTES</div>
        {/* The figure's notes 2, 3 and 4, verbatim, numbered where they hang on the grid. */}
        <ol className="t44c-notes">
          <li>
            Maximum overshoot of {b('note1Overshoot', 'Note 1 overshoot', 'sm')} °C for{' '}
            {b('note1Seconds', 'Note 1 seconds', 'xs')} seconds.
          </li>
          <li>
            Maximum overshoot of {b('note2Overshoot', 'Note 2 overshoot', 'sm')} °C for{' '}
            {b('note2Seconds', 'Note 2 seconds', 'xs')} seconds. (The EGT/RPM warning light will operate at{' '}
            {b('note2Light', 'Note 2 warning light', 'sm')} ±8 °C.)
          </li>
          <li>
            Maximum shift in engine idle rpm between the Poststart and Engine Shutdown checks, corrected for
            standard day, is {b('note3Shift', 'Note 3 idle rpm shift', 'xs')} percent. Idle rpm will normally
            increase approximately 1 percent for every {b('note3Feet', 'Note 3 feet', 'sm')} foot increase in
            altitude and 1 percent for every {b('note3Degrees', 'Note 3 degrees', 'xs')} °C in ambient temperature.
          </li>
        </ol>

        <div className="t44c-cols">
          <section className="t44c-box">
            <div className="t44c-banner t44c-banner--section">ENGINE (§4.2.1, §4.2.2)</div>
            <ul className="t44c-rows">
              <li>THROTTLE AT IDLE BELOW {b('idleBelowKias', 'Throttle at idle below airspeed', 'sm')} KIAS ABOVE {b('idleAboveAlt', 'Throttle at idle above altitude')} FT MSL</li>
              <li>SLOW THROTTLE MOVEMENTS AT {b('slowKias', 'Slow throttle movements airspeeds')} KIAS ABOVE {b('slowAboveAlt', 'Slow throttle movements above altitude')} FT MSL</li>
              <li>STABILIZED AT IDLE BEFORE SHUTDOWN: {b('idleBeforeShutdown', 'Seconds at idle before shutdown', 'xs')} SEC</li>
              <li>SUB-IDLE FLAMEOUT RISK BELOW {b('subIdleN2', 'Sub-idle N2', 'xs')} % N<sub>2</sub> ABOVE {b('subIdleAlt', 'Sub-idle altitude')} FT MSL</li>
              <li>MANUAL FUEL CONTROL, MAX N<sub>2</sub> ABOVE 20,000 FT MSL: {b('manualAbove20', 'Manual fuel max N2 above 20,000 feet', 'xs')} %</li>
              <li>MANUAL FUEL CONTROL, MAX N<sub>2</sub> AT OR BELOW 20,000 FT MSL: {b('manualAtOrBelow20', 'Manual fuel max N2 at or below 20,000 feet', 'xs')} %</li>
            </ul>

            <div className="t44c-banner t44c-banner--section">STARTING (§4.2.3, §4.3)</div>
            <ul className="t44c-rows t44c-rows--right">
              <li>ENGINE: MINIMUM N<sub>2</sub> FOR START: {b('startMinN2', 'Minimum N2 for start', 'xs')} %</li>
              <li>ENGINE: LIGHT-OFF WITHIN: {b('startLightOff', 'Light-off within seconds', 'xs')} SEC</li>
              <li>ENGINE: MINIMUM VOLTAGE, EACH BATTERY: {b('startBattVolts', 'Minimum battery voltage', 'xs')} V</li>
              <li>ENGINE: MAX {b('startAttempts', 'Successive start attempts', 'xs')} SUCCESSIVE ATTEMPTS, THEN {b('startCoolDown', 'Start cool down minutes', 'xs')} MIN COOL DOWN</li>
              <li>GTS: MINIMUM INTERVAL BETWEEN START ATTEMPTS: {b('gtsInterval', 'GTS start interval', 'xs')} MIN</li>
              <li>GTS: AFTER {b('gtsAttempts', 'GTS consecutive attempts', 'xs')} CONSECUTIVE ATTEMPTS: {b('gtsCoolDown', 'GTS cool down minutes', 'xs')} MIN</li>
              <li>GTS: STARTS NOT RELIABLE ABOVE: {b('gtsReliable', 'GTS reliable altitude')} FT MSL</li>
            </ul>

            <div className="t44c-banner t44c-banner--section">FUEL (§4.4)</div>
            <ul className="t44c-rows t44c-rows--right">
              <li>FREEZE POINT, A++ (F-24), JET A, A++ 100 (F-27): {b('fuelFreeze', 'Fuel freeze point', 'sm')} °C</li>
              <li>KEEP INDICATED TAT ABOVE FREEZE POINT PLUS: {b('fuelTatMargin', 'TAT margin', 'xs')} °C</li>
            </ul>

            <div className="t44c-banner t44c-banner--section">ALTITUDE AND AIRSPEED (§4.1.2, FIGURE 4.5-1)</div>
            <ul className="t44c-rows t44c-rows--right">
              <li>MAXIMUM ALTITUDE: {b('maxAltitude', 'Maximum altitude')} FT MSL</li>
              <li>MAXIMUM AIRSPEED: {b('maxKcas', 'Maximum airspeed', 'sm')} KCAS OR {b('maxMach', 'Maximum Mach', 'xs')} MACH</li>
            </ul>

            <div className="t44c-banner t44c-banner--section">WEIGHT LIMITATIONS (§4.5.9)</div>
            <ul className="t44c-rows t44c-rows--right">
              <li>FIELD TAKEOFF: {b('gwTakeoff', 'Field takeoff weight')} LB</li>
              <li>CATAPULT: {b('gwCatapult', 'Catapult weight')} LB</li>
              <li>FIELD LANDING, FCLP, CARRIER LANDING: {b('gwLanding', 'Landing weight')} LB</li>
            </ul>

            <div className="t44c-banner t44c-banner--section">ACCELERATION (§4.5.10, FIGURE 4.5-4)</div>
            <ul className="t44c-rows t44c-rows--right">
              <li>SYMMETRICAL MAX: {b('gSymAbove5', 'Symmetrical max g above 5,000 feet', 'xs')} G ABOVE 5,000 FT MSL, {b('gSymBelow5', 'Symmetrical max g below 5,000 feet', 'xs')} G BELOW</li>
              <li>SYMMETRICAL MIN: {b('gSymMinSubsonic', 'Symmetrical min g below 0.80 Mach', 'xs')} G BELOW 0.80 MACH, {b('gSymMinMach', 'Symmetrical min g at or above 0.80 Mach', 'xs')} G AT OR ABOVE</li>
              <li>UNSYMMETRICAL MAX: {b('gUnsymAbove5', 'Unsymmetrical max g above 5,000 feet', 'xs')} G ABOVE 5,000 FT MSL, {b('gUnsymBelow5', 'Unsymmetrical max g below 5,000 feet', 'xs')} G BELOW</li>
              <li>UNSYMMETRICAL MIN: {b('gUnsymMinSlow', 'Unsymmetrical min g below 260 knots', 'xs')} G BELOW 260 KIAS, {b('gUnsymMinMid', 'Unsymmetrical min g, 260 knots to 0.80 Mach', 'xs')} G TO 0.80 MACH, {b('gUnsymMinMach', 'Unsymmetrical min g at or above 0.80 Mach', 'xs')} G AT OR ABOVE</li>
              <li>LIMITS REDUCED ABOVE GROSS WEIGHT: {b('gReducedAbove', 'Weight above which g limits reduce')} LB</li>
              <li>GEAR OR FLAPS DOWN, SYMMETRICAL: {b('gGearSym', 'Symmetrical g, gear or flaps down', 'sm')} G</li>
              <li>GEAR OR FLAPS DOWN, UNSYMMETRICAL: {b('gGearUnsym', 'Unsymmetrical g, gear or flaps down', 'sm')} G</li>
            </ul>
          </section>

          <section className="t44c-box">
            <div className="t44c-banner t44c-banner--section">SYSTEM OPERATION LIMITATIONS (FIGURE 4.5-2)</div>
            <ul className="t44c-rows t44c-rows--right">
              <li>LANDING GEAR, TRANSITION/EXTENDED: {b('vGear', 'Landing gear airspeed', 'sm')} KIAS</li>
              <li>FLAPS/SLATS, TRANSITION/EXTENDED: {b('vFlaps', 'Flaps/slats airspeed', 'sm')} KIAS</li>
              <li>ARRESTING HOOK, TRANSITION/EXTENDED: {b('vHook', 'Arresting hook airspeed', 'sm')} KIAS</li>
              <li>CANOPY FULL OPEN, STATIONARY AND TOWING: {b('windCanopyOpen', 'Wind, canopy full open', 'sm')} KT WIND</li>
              <li>TAXI WITH CANOPY FULL OPEN: {b('windTaxiCanopyOpen', 'Wind, taxi with canopy open', 'sm')} KT WIND</li>
              <li>TIRES, ON DECK: {b('gsTires', 'Tire groundspeed', 'sm')} KT GROUNDSPEED</li>
              <li>NOSE WHEEL STEERING, ON DECK: {b('gsNws', 'Nose wheel steering groundspeed', 'sm')} KT GROUNDSPEED</li>
              <li>HOT REFUELING, PRECHECK UNSUCCESSFUL: FUEL LEVEL {b('hotRefuelFuel', 'Hot refueling fuel level')} LB</li>
            </ul>

            <div className="t44c-banner t44c-banner--section">SIDESLIP AND ROLL (§4.5.3, §4.5.4, FIGURE 4.5-3)</div>
            <ul className="t44c-rows t44c-rows--right">
              <li>MINIMIZE SIDESLIP, GEAR IN TRANSITION OR EXTENDED, ABOVE: {b('sideslipKnots', 'Sideslip airspeed', 'sm')} KT</li>
              <li>NO LARGE LATERAL INPUTS BELOW: {b('rollMinAoa', 'Lateral input AOA', 'xs')} UNITS AOA</li>
              <li>GEAR AND/OR FLAPS/SLATS DOWN, MAXIMUM BANK: {b('rollGearDownBank', 'Gear down maximum bank', 'xs')} DEG</li>
              <li className="t44c-rows-left">CRUISE, 0 TO {b('rollAKias', 'Roll limits first airspeed band', 'sm')} KIAS: 360° FROM {b('rollALow', 'Roll, first band, 360 degrees from', 'xs')} TO {b('rollAHigh', 'Roll, first band, 360 degrees to', 'xs')} G, THEN 180° (360° WITH HALF LATERAL STICK AND HALF RUDDER TO {b('rollAHalf', 'Roll, first band, half inputs to', 'xs')} G)</li>
              <li className="t44c-rows-left">CRUISE, ABOVE 260 KIAS TO {b('rollBMach', 'Roll limits second band Mach', 'xs')} MACH: 360° FROM {b('rollBLow', 'Roll, second band, 360 degrees from', 'xs')} TO {b('rollBHigh', 'Roll, second band, 360 degrees to', 'xs')} G, THEN 180° (360° WITH HALF LATERAL STICK AND HALF RUDDER TO {b('rollBHalf', 'Roll, second band, half inputs to', 'xs')} G)</li>
              <li className="t44c-rows-left">CRUISE, ABOVE 0.8 MACH: 360° FROM {b('rollCLow', 'Roll, above 0.8 Mach, 360 degrees from', 'xs')} TO {b('rollCHigh', 'Roll, above 0.8 Mach, 360 degrees to', 'xs')} G, THEN 180°</li>
            </ul>

            <div className="t44c-banner t44c-banner--section">MAXIMUM 90° CROSSWIND COMPONENT (§4.5.5)</div>
            <ul className="t44c-rows t44c-rows--right">
              <li>SINGLE AIRCRAFT (DRY RUNWAY): {b('xwindDry', 'Crosswind, dry runway', 'xs')} KT</li>
              <li>SINGLE AIRCRAFT (WET RUNWAY): {b('xwindWet', 'Crosswind, wet runway', 'xs')} KT</li>
              <li>SECTION TAKEOFF: {b('xwindSection', 'Crosswind, section takeoff', 'xs')} KT</li>
              <li>NWS OFF/FAILED: {b('xwindNwsOff', 'Crosswind, NWS off or failed', 'xs')} KT</li>
              <li>HIGH GAIN NWS ONLY BELOW: {b('hiGainTaxi', 'High gain NWS groundspeed', 'xs')} KT GROUNDSPEED</li>
            </ul>

            <div className="t44c-banner t44c-banner--section">PROHIBITED MANEUVERS (§4.5.7)</div>
            <ul className="t44c-rows">
              <li>INTENTIONAL {b('pmIntentional', 'Prohibited intentional maneuvers', 'lg')}</li>
              <li>ROLLING CROSS-CONTROL MANEUVERS OF MORE THAN {b('pmCrossControl', 'Cross-control bank angle change', 'xs')} DEG BANK ANGLE CHANGE</li>
              <li>SUSTAINED ZERO OR NEGATIVE G FLIGHT FOR MORE THAN {b('pmZeroG', 'Zero or negative g seconds', 'xs')} SEC</li>
              <li>LESS THAN {b('pmBetweenG', 'Seconds between zero or negative g maneuvers', 'xs')} SEC BETWEEN NEGATIVE G OR ZERO G MANEUVERS</li>
              <li>LATERAL/DIRECTIONAL INPUTS BELOW {b('pmLateralAoa', 'Lateral/directional input AOA', 'xs')} UNITS AOA</li>
              <li>EMER FLAPS WITH NORMAL HYD 1 POWER: MAX {b('pmEmerFlapsSec', 'EMER FLAPS seconds', 'xs')} SEC WITH RPM AT OR BELOW {b('pmEmerFlapsRpm', 'EMER FLAPS rpm', 'xs')} %</li>
            </ul>
          </section>
        </div>
      </div>
      )}

      <LimitsControls drill={drill} isGameActive={isGameActive} single={single} />
    </div>
  );
}

export default T45CLimits;
