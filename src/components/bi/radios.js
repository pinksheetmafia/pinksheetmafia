// The radios: what NAV 1, NAV 2 and the TACAN are tuned to, and what they receive. Pure, so
// radios.test.js pins it. In the T-44C the NAV radios are tuned on the RTU (active and preset, the
// preset line select key swapping them) and the TACAN on its own control head by channel
// (NAVAIR 01-T44AAC-1 §20.3.7.1.6 and §20.3.8). Only the stations in the database (navdata.js, the
// CIFP's, and plates.js HAND) answer; any other frequency or channel is tuned but receives nothing.

import { HAND } from './plates';
import { LOC_KEYS, NAVDATA, localizerRec } from './navdb';

// VHF NAV: 108.00 to 117.95 in 50 kHz steps; a localizer is 108.10 to 111.95 with an odd tenth.
export function parseNav(text) {
  const m = String(text).trim().match(/^(\d{3})(?:\.(\d{1,2}))?$/);
  if (!m) return { error: 'A frequency is 108.00 to 117.95.' };
  const f = Math.round(Number(`${m[1]}.${m[2] || '0'}`) * 100);
  if (f < 10800 || f > 11795 || f % 5) return { error: 'A frequency is 108.00 to 117.95, in steps of .05.' };
  return { freq: (f / 100).toFixed(2) };
}
export const isLocFreq = (freq) => {
  const f = Math.round(Number(freq) * 100);
  return f >= 10810 && f <= 11195 && Math.floor(f / 10) % 2 === 1;
};

// TACAN: channels 1 to 126, X or Y (X when none is said).
export function parseTacan(text) {
  const m = String(text).trim().toUpperCase().match(/^(\d{1,3})\s*([XY]?)$/);
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 126) return { error: 'A channel is 1 to 126, X or Y.' };
  return { chan: `${Number(m[1])}${m[2] || 'X'}` };
}

// The VHF frequency a TACAN channel is paired with (17X to 59Y: 108.00 to 112.25; 70X to 126Y:
// 112.30 to 117.95), or null for a channel with none.
export function pairedFreq(chan) {
  const n = Number(chan.slice(0, -1));
  const y = chan.endsWith('Y') ? 5 : 0;
  if (n >= 17 && n <= 59) return ((10800 + (n - 17) * 10 + y) / 100).toFixed(2);
  if (n >= 70 && n <= 126) return ((11230 + (n - 70) * 10 + y) / 100).toFixed(2);
  return null;
}

// What a NAV radio receives: the localizers on the frequency (`keys`), or the VORs on it (`ids`);
// navdb.js receiveIn takes the one for the approach flown or the nearest. Null when nothing in
// the database is on it.
const VORS = Object.values(NAVDATA.navaids).filter((n) => n.freq && n.kind.startsWith('VOR'));
export function tuneNav(freq) {
  if (!freq) return null;
  if (isLocFreq(freq)) {
    const keys = LOC_KEYS().filter((k) => Number(localizerRec(k).freq).toFixed(2) === freq);
    return keys.length ? { kind: 'LOC', keys } : null;
  }
  const ids = VORS.filter((n) => n.freq === freq).map((n) => n.ident);
  return ids.length ? { kind: 'VOR', ids } : null;
}
// What the TACAN receives: the stations on the channel (`ids`: a TACAN or VORTAC gives bearing
// and distance, a VOR/DME or a localizer's DME distance only), or nothing.
const ON_CHANNEL = [...Object.values(NAVDATA.navaids), ...Object.values(HAND.navaids)].filter((n) => n.chan);
export function tuneTacan(chan) {
  if (!chan) return null;
  const ids = ON_CHANNEL.filter((n) => n.chan === chan).map((n) => n.ident);
  return ids.length ? { kind: 'TACAN', ids } : null;
}

// The stations offered to preselect: VORs and TACANs only (the user, 2026-12-12: no approaches),
// nearest the airport first when one is given.
const near = (list, at) => (at ? [...list].sort((a, b) => dist2(a, at) - dist2(b, at)) : [...list].sort((a, b) => a.ident.localeCompare(b.ident)));
const dist2 = (n, at) => ((n.lat - at.lat) ** 2) + (((n.lon - at.lon) * Math.cos(at.lat * Math.PI / 180)) ** 2);
export const navChoices = (at) => near(VORS, at).map((st) => ({ value: st.freq, label: `${st.ident} ${st.kind} ${Number(st.freq).toFixed(1)}` }));
export const tacanChoices = (at) => near(ON_CHANNEL.filter((n) => n.kind === 'TACAN' || n.kind === 'VORTAC'), at)
  .map((st) => ({ value: st.chan, label: `${st.ident} ${st.kind} ${st.chan}` }));
