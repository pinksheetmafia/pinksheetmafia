// The pilot defined waypoints kept in the FMS's data base (NATOPS §20.3.2.3.5, Fig. 20.3-30): the
// points that bound the working areas, which the pilot route list's area routes are made of.
//
// Seagull (In Flight Guide, Seagull Training Area), each a radial and distance from the Corpus
// Christi VORTAC: the CRP 100/33, 072/50, 100/60, 130/33.8, 130/60, 156/60 and 141/39, and where
// the THX 100R (on which the CRP 072/50 lies) meets the CRP 60 DME arc, the CRP 076.7/60.
// Cheetah: its six GPS points (Corpus Course Rules Manual, CHEETAH), in the manual's order.
// Foxtrot: the four outer corners of the course rules map's own drawing of it.
// A point made from a navaid is named for it and numbered (CRP01). ESTIMATE: which number is
// which point, and Cheetah's and Foxtrot's names: the aircraft's own are in no publication on hand.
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
  CRP01: crp(100, 33),
  CRP02: crp(72, 50),
  CRP03: crp(76.7, 60),
  CRP04: crp(100, 60),
  CRP05: crp(130, 33.8),
  CRP06: crp(130, 60),
  CRP07: crp(156, 60),
  CRP08: crp(141, 39),
  CHE01: gps(26, 55.39, 97, 21.31),
  CHE02: gps(26, 54.99, 97, 10.43),
  CHE03: gps(26, 32.95, 97, 19.37),
  CHE04: gps(26, 33.48, 97, 3.71),
  CHE05: gps(26, 10.12, 97, 17.40),
  CHE06: gps(26, 10.12, 96, 58.30),
  FOX01: gps(28, 5.58, 96, 45.70),
  FOX02: gps(28, 19.94, 96, 20.84),
  FOX03: gps(28, 29.75, 96, 28.29),
  FOX04: gps(28, 10.67, 96, 51.97),
};
