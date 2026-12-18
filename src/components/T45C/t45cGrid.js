import React from 'react';

// The T-45C engine grid's layout, shared by the table (T45CLimits.js) and Single Mode's cards:
// NATOPS Figure 4.2-1, F405-RR-401 Operating Limitations, row for row. A cell is a field key,
// `[key, marker]` for a blank the sheet hangs a note on, `[key, '', size, after]` for one with a
// unit printed after it, or one of the sheet's own printed cells.
export const DASH = <span className="t44c-dash">---</span>;

export const GRID = [
  ['MILITARY RATED THRUST (MRT)', 'n2Mrt', 'egtMrt', ['timeMrt', '', 'sm', 'MIN/FLIGHT HOUR']],
  ['TRANSIENT/ACCELERATION', 'n2Trans', 'egtTrans', ['timeTrans', '', 'sm', 'SEC', 'LESS THAN']],
  ['MAXIMUM CONTINUOUS', 'n2MaxCont', 'egtMaxCont', DASH],
  ['IDLE', ['n2Idle', '(3)', 'sm', '±2'], 'egtIdle', DASH],
  ['GROUND START', DASH, ['egtGroundStart', '(1)'], DASH],
  ['AIRSTART', DASH, ['egtAirstart', '(2)'], DASH],
];

export const COLUMNS = ['Maximum N2 rpm (%)', 'Maximum EGT (°C)', 'Time limit'];
