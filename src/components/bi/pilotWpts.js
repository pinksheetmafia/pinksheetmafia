// The pilot defined waypoints kept in the FMS's data base (NATOPS §20.3.2.3.5, Fig. 20.3-30): the
// points that bound the working areas, which the pilot route list's area routes are made of.
// Their names and order are the FMS trainer's pilot waypoint list.
//
// Seagull (In Flight Guide, Seagull Training Area), each a radial and distance from the Corpus
// Christi VORTAC. Central, counterclockwise from its southwest corner: CRP01 to CRP04 (the CRP
// 130/33.8, 130/60, 100/60 and 100/33). North has points of its own: CRP05 the CRP 100/26 the
// course rules lead to, then counterclockwise from the southwest corner CRP10, CRP07, CRP06 and
// CRP08 (the CRP 100/33, 100/60, where the THX 100R meets the CRP 60 DME arc, and the 072/50).
// ESTIMATE: South's two southern corners (CRP11, CRP12) are named by the site.
// Cheetah: CHET1 to CHET4 counterclockwise from the northwest corner (Corpus Course Rules
// Manual, CHEETAH: the four outer of its six GPS points). ESTIMATE: that it is those four.
// Foxtrot: NFOX1 to NFOX4 counterclockwise from the north corner, SFOX1 to SFOX4 from the west
// corner. ESTIMATE: the corners are the course rules map's own drawing of Foxtrot 1 (north) and
// Foxtrot 2 (south).
import FMSDATA from './fmsdata';

const RAD = Math.PI / 180;
const NM = 3440.065; // the earth's radius, NM
// The point `dist` NM from a place on a true bearing, along the great circle.
function from(at, brg, dist) {
  const d = dist / NM;
  const lat1 = at.lat * RAD;
  const lat = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brg * RAD));
  const lon = at.lon * RAD + Math.atan2(Math.sin(brg * RAD) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat));
  return { lat: lat / RAD, lon: lon / RAD };
}
const CRP = FMSDATA.navaids.CRP;
// A radial is magnetic by the station's own declination.
const crp = (radial, dme) => ({ ...from(CRP, radial + CRP.decl, dme), place: 'CRP', radial, dme });
const dm = (d, m) => d + m / 60;
const gps = (latD, latM, lonD, lonM) => ({ lat: dm(latD, latM), lon: -dm(lonD, lonM) });

export const PILOT_WPTS = {
  CRP01: crp(130, 33.8),
  CRP02: crp(130, 60),
  CRP03: crp(100, 60),
  CRP04: crp(100, 33),
  CRP05: crp(100, 26),
  CRP06: crp(76.7, 60),
  CRP07: crp(100, 60),
  CRP08: crp(72, 50),
  CRP10: crp(100, 33),
  CRP11: crp(141, 39),
  CRP12: crp(156, 60),
  CHET1: gps(26, 55.39, 97, 21.31),
  CHET2: gps(26, 10.12, 97, 17.40),
  CHET3: gps(26, 10.12, 96, 58.30),
  CHET4: gps(26, 54.99, 97, 10.43),
  NFOX1: { lat: 28.4958, lon: -96.4716 },
  NFOX2: { lat: 28.3287, lon: -96.6855 },
  NFOX3: { lat: 28.2116, lon: -96.5796 },
  NFOX4: { lat: 28.3323, lon: -96.3473 },
  SFOX1: { lat: 28.1779, lon: -96.8661 },
  SFOX2: { lat: 28.0931, lon: -96.7617 },
  SFOX3: { lat: 28.2116, lon: -96.5796 },
  SFOX4: { lat: 28.3287, lon: -96.6855 },
};
