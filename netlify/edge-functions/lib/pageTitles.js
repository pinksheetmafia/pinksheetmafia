// What the browser tab, a search result and a link preview call each page, worked out from its
// address. Pure, with no imports.
//
// There are two copies, word for word the same: src/components/pageTitles.js for the app and
// netlify/edge-functions/lib/pageTitles.js for the server, which cannot import from src. Change
// both; tools/prerender-test.mjs fails if they differ or if a tab on the menu has no title.
//
// The aircraft or school comes first, since that is what a student searches by and what is left
// when a narrow tab cuts the title short. A page whose name is in its data (a discussion item,
// an event, a brief) sets a fuller one once it loads (usePageTitle in pageTitle.js).
export const SITE_TITLE = 'Pink Sheet Mafia';
export const HOME_TITLE = `${SITE_TITLE} | Naval Flight Training Study Tools`;
// public/index.html says the same.
export const HOME_DESCRIPTION = 'Free, community-built study tool for naval aviation flight training: NIFE, Primary (T-6B) and Advanced (T-44C, T-54A, TH-73A) discussion items, briefs, EPs and limits, systems and more.';

const AIRCRAFT = {
  nife: 'C172', primary: 'T-6B', t44c: 'T-44C', t54a: 'T-54A', th73a: 'TH-73A', t45c: 'T-45C',
};

// Keyed by address, the longest match winning: an address under one of these with no row of
// its own takes the row above it.
const TITLES = {
  '/nife': 'NIFE Study Tools',
  '/nife/questions': 'NIFE Practice Questions',
  '/nife/questions/sections': 'NIFE Question Topics and Lectures',
  '/nife/questions/upload': 'Upload NIFE Questions',
  '/nife/nav': 'NIFE Nav, FR&R and Weather Problems',
  '/nife/nav/nav': 'NIFE Nav Problems',
  '/nife/nav/jetlog': 'NIFE Jet Log Problems',
  '/nife/nav/frr': 'NIFE FR&R Problems',
  '/nife/nav/weather': 'NIFE Weather Problems',
  '/nife/docs': 'NIFE Gouge, Docs and Links',
  '/nife/eps-limits': 'NIFE C172 EPs and Limits',
  '/nife/eps-limits/eps': 'NIFE C172 Emergency Procedures (EPs)',
  '/nife/eps-limits/limits': 'NIFE C172 Limits',
  '/nife/discuss': 'NIFE Discussion Items',
  '/nife/briefs': 'NIFE Briefs and TOLD Card',
  '/nife/briefs/told': 'NIFE C172 TOLD Card',

  '/primary': 'T-6B Primary Study Tools',
  '/primary/eps-limits': 'T-6B EPs and Limits',
  '/primary/eps-limits/cockpit': 'T-6B Emergency Procedures (EPs)',
  '/primary/eps-limits/limits': 'T-6B Limits',
  '/primary/docs': 'T-6B Primary Gouge, Docs and Links',
  '/primary/discuss': 'T-6B Primary Discussion Items',
  '/primary/briefs': 'T-6B Briefs and TOLD Card',
  '/primary/briefs/told': 'T-6B TOLD Card',
  '/primary/courserules': 'TW-4 Course Rules Map (T-6B)',
  '/primary/courserules/tw5': 'TW-5 Course Rules Map (T-6B)',
  '/primary/practice': 'TW-4 Practice Flight (T-6B)',
  '/primary/practice/forms': 'TW-4 Formation Practice Flight (T-6B)',
  '/primary/inav': 'T-6B Instrument Navigation Trainer',
  '/primary/systems': 'T-6B Systems Diagrams',
  '/primary/systems/hyds': 'T-6B Hydraulic System Diagram',
  '/primary/systems/engine': 'T-6B Engine Diagram',
  '/primary/systems/prop': 'T-6B Propeller System Diagram',
  '/primary/systems/oil': 'T-6B Oil System Diagram',
  '/primary/systems/elec': 'T-6B Electrical System Diagram',
  '/primary/systems/obogs': 'T-6B OBOGS Diagram',
  '/primary/systems/fuel': 'T-6B Fuel System Diagram',
  '/primary/jetlog': 'T-6B Jet Log and Flight Plan',

  '/t44c': 'T-44C Advanced Study Tools',
  '/t44c/eps-limits': 'T-44C EPs and Limits',
  '/t44c/eps-limits/eps': 'T-44C Emergency Procedures (EPs)',
  '/t44c/eps-limits/limits': 'T-44C Limits',
  '/t44c/eps-limits/hollywood': 'T-44C Hollywood Checklists',
  '/t44c/eps-limits/cases': 'T-44C SSE Cases',
  '/t44c/eps-limits/interactive': 'T-44C Interactive EPs',
  '/t44c/eps-limits/voice': 'T-44C Voice Checklists',
  '/t44c/docs': 'T-44C Advanced Gouge, Docs and Links',
  '/t44c/discuss': 'T-44C Advanced Discussion Items',
  '/t44c/briefs': 'T-44C Briefs and TOLD Card',
  '/t44c/briefs/told': 'T-44C TOLD Card',
  '/t44c/practice': 'T-44C Practice Flight',
  '/t44c/pattern': 'T-44C Landing Pattern Work',
  '/t44c/bi': 'T-44C Instrument Sim',
  '/t44c/bi/patterns': 'T-44C BI Patterns',
  '/t44c/bi/maneuvers': 'T-44C BI Maneuvers',
  '/t44c/bi/radio-navigation': 'T-44C Radio Navigation',
  '/t44c/bi/approaches': 'T-44C Local Approaches',
  '/t44c/bi/fms': 'T-44C FMS Trainer',
  '/t44c/systems': 'T-44C Systems Diagrams',
  '/t44c/systems/fuel': 'T-44C Fuel System Diagram',
  '/t44c/systems/elec': 'T-44C Electrical System Diagram',
  '/t44c/systems/prop': 'T-44C Propeller System Diagram',
  '/t44c/systems/engine': 'T-44C Engines Diagram',

  '/t54a': 'T-54A Advanced Study Tools',
  '/t54a/eps-limits': 'T-54A EPs and Limits',
  '/t54a/eps-limits/eps': 'T-54A Emergency Procedures (EPs)',
  '/t54a/eps-limits/limits': 'T-54A Limits',
  '/t54a/docs': 'T-54A Advanced Gouge, Docs and Links',
  '/t54a/discuss': 'T-54A Advanced Discussion Items',
  '/t54a/briefs': 'T-54A Briefs',

  '/th73a': 'TH-73A Advanced Study Tools',
  '/th73a/eps-limits': 'TH-73A EPs and Limits',
  '/th73a/eps-limits/eps': 'TH-73A Emergency Procedures (EPs)',
  '/th73a/eps-limits/limits': 'TH-73A Limits',
  '/th73a/discuss': 'TH-73A Advanced Discussion Items',
  '/th73a/briefs': 'TH-73A Briefs',

  '/t45c': 'T-45C Advanced Study Tools',
  '/t45c/eps-limits': 'T-45C EPs and Limits',
  '/t45c/eps-limits/eps': 'T-45C Emergency Procedures (EPs)',
  '/t45c/eps-limits/limits': 'T-45C Limits',
  '/t45c/discuss': 'T-45C Advanced Discussion Items',
};

const fromSlug = (slug) => {
  const words = slug.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

// What a search result says under each page's title, keyed as TITLES is. An address with none of
// its own takes the one above it (pathDescription). Every page has its own, since search
// engines mark a site down for pages that share one.
const DESCRIPTIONS = {
  '/nife/about': 'What the NIFE study tools cover: C172 practice questions, nav problems, EPs and limits, discussion items, briefs and the TOLD card.',
  '/nife/questions': 'Community-written NIFE practice questions by topic and lecture, each voted on by students, with explanations from the NIFE guide.',
  '/nife/questions/sections': 'The topics and lectures the NIFE practice questions are filed under, kept by the students who write the questions.',
  '/nife/nav': 'Random NIFE navigation problems to work with an E6B: wind, time, speed, distance and fuel.',
  '/nife/nav/jetlog': 'NIFE jet log problems: fill in a flight log leg by leg and check each answer.',
  '/nife/nav/frr': 'NIFE flight rules and regulations problems: weather minimums, fuel reserves and filing requirements.',
  '/nife/nav/weather': 'NIFE weather problems: decode METARs and TAFs and read station models.',
  '/nife/docs': 'Gouge, documents and useful links for NIFE, shared and voted on by students.',
  '/nife/eps-limits': 'Drill the C172 emergency procedures by clicking the cockpit, with a game mode and leaderboard for NIFE students.',
  '/nife/eps-limits/limits': 'Fill-in-the-blank drill of the C172 limits sheet for NIFE: airspeeds, engine, weight and fuel limits.',
  '/nife/discuss': 'Every NIFE flight event and the discussion items it briefs, each item a page with its answer and the publication it comes from.',
  '/nife/briefs': 'NIFE briefs laid out as the card students hold, each item opening to what is said in the brief.',
  '/nife/briefs/told': 'Fill in a C172 takeoff and landing data (TOLD) card for NIFE and check every figure.',

  '/primary/about': 'What the T-6B Primary study tools cover: discussion items, EPs and limits, systems diagrams, course rules, briefs, instrument navigation and more.',
  '/primary/eps-limits': 'Drill the T-6B critical action procedures on an interactive cockpit, with game mode and a leaderboard.',
  '/primary/eps-limits/limits': 'Fill-in-the-blank drill of the T-6B limits sheet: airspeeds, engine, starter, g and fuel limits.',
  '/primary/docs': 'Gouge, documents and useful links for T-6B Primary, shared and voted on by students.',
  '/primary/discuss': 'Every T-6B Primary event and the discussion items it briefs, each item a page with its answer and the publication it comes from.',
  '/primary/briefs': 'T-6B Primary briefs laid out as the card students hold, each item opening to what is said in the brief.',
  '/primary/briefs/told': 'Fill in a T-6B takeoff and landing data (TOLD) card and check every figure.',
  '/primary/courserules': 'Interactive map of the TW-4 course rules at NAS Corpus Christi: routes, outlying fields, working areas and the rule for each leg, with a quiz.',
  '/primary/courserules/tw5': 'Interactive map of the TW-5 course rules at NAS Whiting Field: routes, outlying fields, working areas and the rule for each leg, with a quiz.',
  '/primary/practice': 'Fly a TW-4 T-6B sortie step by step on a map: checklists, radio calls and the course rules.',
  '/primary/practice/forms': 'Practice a TW-4 T-6B formation flight step by step: briefs, calls and positions.',
  '/primary/inav': 'Practice T-6B radial intercepts, point to point, arcing and holding on an HSI around the Corpus Christi VORTAC.',
  '/primary/systems': 'Animated T-6B systems diagrams from NATOPS: engine, hydraulics, oil, propeller, electrical, OBOGS and fuel, each worked from the cockpit.',
  '/primary/systems/hyds': 'Animated T-6B hydraulic system diagram from NATOPS: what each part does, what breaks it and what you see in the cockpit.',
  '/primary/systems/engine': 'Animated T-6B PT6A-68 engine diagram from NATOPS: airflow through the engine, a simulated start, what breaks it and what you see.',
  '/primary/systems/prop': 'Animated T-6B propeller system diagram from NATOPS: what each part does, what breaks it and what you see in the cockpit.',
  '/primary/systems/oil': 'Animated T-6B oil system diagram from NATOPS: what each part does, what breaks it and what you see in the cockpit.',
  '/primary/systems/elec': 'Animated T-6B electrical system diagram from NATOPS: buses, generator and battery, what breaks them and what you see.',
  '/primary/systems/obogs': 'Animated T-6B OBOGS diagram from NATOPS: how the oxygen system works, what breaks it and what you see in the cockpit.',
  '/primary/systems/fuel': 'Animated T-6B fuel system diagram from NATOPS: tanks, pumps and balancing, what breaks it and what you see.',
  '/primary/jetlog': 'Build a T-6B jet log and flight plan: route legs, times and fuel.',

  '/t44c/about': 'What the T-44C Advanced study tools cover: discussion items, EPs and limits, Hollywood checklists, pattern work, an instrument sim and more.',
  '/t44c/eps-limits': 'Drill the T-44C critical action procedures on an interactive cockpit with live engine gauges, game mode and a leaderboard.',
  '/t44c/eps-limits/limits': 'Fill-in-the-blank drill of the T-44C limits: airspeeds, engine, propeller, starter and weight limits from NATOPS.',
  '/t44c/eps-limits/hollywood': 'Run the T-44C Hollywood checklists on the cockpit, starts and engine runup included, with the engines answering every lever.',
  '/t44c/eps-limits/cases': 'Drill the T-44C single-engine (SSE) cases: the crew calls and steps for each engine failure case.',
  '/t44c/eps-limits/interactive': 'Recognise a T-44C failure from the gauges and lights, name it and its EP, then run the procedure on the cockpit.',
  '/t44c/eps-limits/voice': 'The T-44C Hollywood checklists read aloud: you call your seat\'s lines and the other seat answers.',
  '/t44c/docs': 'Gouge, documents and useful links for T-44C Advanced, shared and voted on by students.',
  '/t44c/discuss': 'Every T-44C Advanced event, P-8, E-6, C-130 and E-2D, and the discussion items it briefs, each item a page with its source.',
  '/t44c/briefs': 'T-44C Advanced briefs laid out as the card students hold, each item opening to what is said in the brief.',
  '/t44c/briefs/told': 'Fill in a T-44C takeoff and landing data (TOLD) card and check every figure.',
  '/t44c/practice': 'Fly a T-44C contact sortie step by step on a map: checklists, crew and radio calls, and the pattern at Cabaniss and Navy Corpus.',
  '/t44c/pattern': 'Watch and fly the T-44C VFR landing pattern: every crew call, the FTI procedures, wave-offs and the single-engine cases.',
  '/t44c/bi': 'Fly T-44C radio navigation on a PFD with flight director and autopilot: intercepts, arcs and holding round Corpus Christi.',
  '/t44c/bi/patterns': 'Fly the T-44C basic instrument patterns, the turn pattern, Oscar, Bravo, Charlie and Yankee, on torque, bank and nose.',
  '/t44c/bi/maneuvers': 'Practice T-44C stalls, unusual attitudes and free flight on the PFD or the standby instrument.',
  '/t44c/bi/approaches': 'Fly every navaid approach at the T-44C\'s local airports from its plate, with the autopilot or by hand.',
  '/t44c/bi/fms': 'Work the T-44C flight management system on its CDU: build a flight plan, fly direct-to, holds and RNAV approaches with VNAV.',
  '/t44c/systems': 'Animated T-44C fuel system diagram from NATOPS: tanks, transfer and boost pumps, crossfeed, and what a lost fuel bus takes with it.',
  '/t44c/systems/elec': 'Animated T-44C electrical system diagram from NATOPS: generators, battery, current limiters and buses, and what a failure leaves powered.',
  '/t44c/systems/prop': 'Animated T-44C propeller system diagram from NATOPS: primary and overspeed governors, beta valve, autofeather and synchrophaser, worked from the levers.',
  '/t44c/systems/engine': 'Animated T-44C PT6A-34B engine diagram from NATOPS: the gas path, starting, ignition and fuel control, with start and engine faults to work through.',

  '/t54a/about': 'What the T-54A Advanced study tools cover: discussion items, EPs and limits, checklists and briefs.',
  '/t54a/eps-limits': 'Drill the T-54A emergency procedures and memorized flows on an interactive cockpit, with game mode and a leaderboard.',
  '/t54a/eps-limits/limits': 'Fill-in-the-blank drill of the T-54A limits: airspeeds, engine, propeller and weight limits from NATOPS.',
  '/t54a/docs': 'Gouge, documents and useful links for T-54A Advanced, shared and voted on by students.',
  '/t54a/discuss': 'Every T-54A Advanced event and the discussion items it briefs, each item a page with its answer and the publication it comes from.',
  '/t54a/briefs': 'T-54A Advanced briefs laid out as the card students hold, each item opening to what is said in the brief.',

  '/th73a/about': 'What the TH-73A Advanced study tools cover: discussion items for three syllabi, EPs and limits, and briefs.',
  '/th73a/eps-limits': 'Drill the TH-73A emergency procedure memory items from NATOPS on an interactive cockpit, with a leaderboard.',
  '/th73a/eps-limits/limits': 'Fill-in-the-blank drill of TH-73A limits selected from NATOPS Chapter 4.',
  '/th73a/discuss': 'Every TH-73A Advanced event, SNA, Tilt-Rotor and COPT-R, and the discussion items it briefs, each item a page with its source.',
  '/th73a/briefs': 'TH-73A briefs compiled from NATOPS and the FTIs, laid out as a card, each item opening to what is said.',

  '/t45c/about': 'What the T-45C Advanced study tools cover: discussion items, EPs and limits.',
  '/t45c/eps-limits': 'Drill the T-45C immediate action items on an interactive cockpit.',
  '/t45c/eps-limits/limits': 'Fill-in-the-blank drill of T-45C limits selected from NATOPS Chapter 4.',
  '/t45c/discuss': 'Every T-45C Advanced event and the discussion items it briefs, each item a page with its source.',
};

// A block page, named by its address. A brief or another syllabus is named in its data, which
// the server looks up (netlify/edge-functions/prerender.js).
function namedDescription(base, parts) {
  const [section, ...rest] = parts;
  if (section !== 'discuss') return null;
  const at = rest[0] === 's' ? rest.slice(2) : rest;
  if (at[0] === 'b' && at[1]) return `The ${at[1].toUpperCase()} block (${AIRCRAFT[base]}): its events and the discussion items each one briefs.`;
  return null;
}

// What a search result says under a page's title, or null for an address with no page.
export function pathDescription(pathname) {
  const parts = String(pathname || '').split('/').filter(Boolean).map((p) => p.toLowerCase());
  if (!parts.length) return HOME_DESCRIPTION;
  const base = parts[0] === 'tw4' ? 'primary' : parts[0];
  if (!AIRCRAFT[base]) return null;
  const named = namedDescription(base, parts.slice(1));
  if (named) return named;
  if (parts.length === 1) return DESCRIPTIONS[`/${base}/about`];
  for (let n = parts.length; n > 1; n -= 1) {
    const d = DESCRIPTIONS[`/${[base, ...parts.slice(1, n)].join('/')}`];
    if (d) return d;
  }
  return DESCRIPTIONS[`/${base}/about`] || null;
}

// The pages under a Discussion Items tab, until their data arrives.
function discussTitle(aircraft, rest) {
  const at = rest[0] === 's' ? rest.slice(2) : rest;
  if (at[0] === 'e' && at[1]) return `${at[1].toUpperCase()} discussion items (${aircraft})`;
  if (at[0] === 'b' && at[1]) return `${at[1].toUpperCase()} block (${aircraft})`;
  if (at[0] === 'upload') return 'Submit a JPPT or MCG';
  if (at[0] === 'edit') return `Edit course flow (${aircraft})`;
  if (!at[0] || at[0] === 'e' || at[0] === 'b') return null;
  return `${fromSlug(at[0])}${at[1] === 'history' ? ' history' : ''} (${aircraft})`;
}

// The titled address an address is, or is under: /nife/questions/q/abc -> /nife/questions.
export function titledPath(pathname) {
  const keys = String(pathname || '').split('/').filter(Boolean).map((p) => p.toLowerCase());
  if (keys[0] === 'tw4') keys[0] = 'primary';
  for (let n = keys.length; n > 0; n -= 1) {
    const path = `/${keys.slice(0, n).join('/')}`;
    if (TITLES[path]) return path;
  }
  return null;
}

// A page's name without the site's, or null for an address that has none of its own.
export function pathTitle(pathname) {
  const parts = String(pathname || '').split('/').filter(Boolean);
  if (!parts.length) return null;
  const base = parts[0].toLowerCase() === 'tw4' ? 'primary' : parts[0].toLowerCase();
  if (!AIRCRAFT[base]) return null;
  if ((parts[1] || '').toLowerCase() === 'discuss') {
    const title = discussTitle(AIRCRAFT[base], parts.slice(2));
    if (title) return title;
  }
  return TITLES[titledPath(pathname)] || null;
}

// The whole title, as the tab has it.
export const fullTitle = (title) => (title ? `${title} | ${SITE_TITLE}` : HOME_TITLE);
