# CLAUDE.md

Guidance for AI coding agents working in this repository. Start with `README.md` for setup. A
maintainer's machine may also have a `CLAUDE.local.md` (gitignored) with deployment notes and
more detailed guidance; where present, it applies too.

## Working for a contributor

Most contributors are naval aviators with no coding background, working in plain language.

- **Explain in their terms.** Say what changed on the page, not which component. Show the change
  running at `http://localhost:3000` before calling it done, and say exactly where to click.
- **Work on a branch in their fork and finish with a pull request** against
  `pinksheetmafia/pinksheetmafia` `main`. Describe it in plain language: what was wrong, what it
  says now, and the publication, section and page that says so. Never push to this repository's
  `main`: a push there deploys the live site and the server.
- **Community content is not in this repository.** Discussion Items pages, briefs, shared jet logs,
  NIFE questions, docs and links, and the course rules text live on the server. To change those,
  the contributor clicks `[edit]` (or the equivalent) on pinksheetmafia.com.
- **A local copy reads and writes the live server.** `npm start` shows real content, and anything
  published from it goes live. Don't publish, vote or submit from a local copy unless that is the
  intent.
- **Never run admin tools or anything against production.** Scripts that need `X-Admin-Token` or
  AWS credentials are for the maintainer.
- **Every factual change needs a source.** Ask for the publication, section and page (a photo or
  PDF of the page is ideal) and read it before writing. Reference publications are not in the
  repository (`_reference-docs/` is gitignored). Without a source, don't make the change.
- **Nothing marked CUI, FOUO or classified goes in**, in code, a commit, an image or a PR.
- **No personal details.** No real names, ranks, personal emails, phone numbers or personal
  accounts in files, commits, PRs or issues. Contact is pinksheetmafia@gmail.com. Tools that
  publish take the author from `--author` or the `PSM_AUTHOR` environment variable; never type a
  default author into a tool.

## Commands

```bash
npm start        # Dev server at http://localhost:3000
npm run build    # Production build → /build
npm test         # Tests (interactive watch mode)
```

On Windows PowerShell, set environment variables first (`$env:PORT=3100; npm start`).

## What this is

**pinksheetmafia.com**: a free, community-built naval aviation training site, a React (Create
React App) single-page app deployed on Netlify, with a small AWS backend (Lambda, DynamoDB, S3).

Programs, each under its own path: NIFE (C172, `/nife`), Primary (T-6B, `/primary`; `/tw4` is
its old address and redirects), and Advanced: T-44C (`/t44c`), T-54A (`/t54a`), TH-73A
(`/th73a`), T-45C (`/t45c`). Programs and their tabs are declared in
`src/components/programs.js` (`PROGRAMS`, `PROGRAM_TABS`). A program or tab can be `unlisted`
(reachable by link, off the menus) or `hidden` (also kept out of search engines and agent text).

## Architecture

- **Routing** (`App.js`): paths are namespaced by program. Pages with tabs take a `:tab` param and
  navigate with `useNavigate`. Every page but the landing page is `React.lazy`.
- **Draft flags** such as `discuss: 'draft'` are read through `shown()`, never for truth.
- **Large data files** are edited directly: `EPDivsData.js`, `QuadfoldData.js`,
  `CourseRulesFeatures.js`, `*ModalData.js`. `QuadfoldData.js.bak` is a backup; don't import it.
- **Runtime CSVs** in `public/` (`TTC.csv`, `Cruise.csv`, `Airport Info.csv`) feed the jet logs.
- **Filesystem**: never create a file whose name differs from an existing one only by case. Some
  development machines are case-insensitive and the build server is not.
- **Page titles and descriptions**: `src/components/pageTitles.js`, copied to
  `netlify/edge-functions/lib/`. A new tab needs a row in both; `node tools/prerender-test.mjs`
  checks them.
- **Server-rendered pages**: the Netlify Edge Function `netlify/edge-functions/prerender.js` serves
  titles, descriptions and text for item and event pages, canonical addresses and `noindex`.
  `public/_redirects` holds the SPA fallback, the real redirects and one row per program.
- **Page views**: `src/components/pageviews.js` counts views without identifying anyone.

## Styling

- All global classes are in `src/style.css` (no CSS modules, no inline styles, except the systems
  diagrams, which compute theirs).
- Brand colours `#01202C` and `#003B4F` with teal accents. No neon, no bright gradients, no
  background, border and text all in one colour family.
- **Light and dark themes**: every colour is a token from the `:root` block of `style.css`,
  redefined under `html[data-theme="dark"]`. Use the role names (`--surface`, `--ink`,
  `--ink-accent`, `--line`, `--btn`, `--band`, `--wash`, …), never a raw grey or white. Status
  colours stay literal. The nav, sub-nav and footer are brand navy in both themes.
- Instrument faces (HSI, PFD, gauges) are dark in both themes.

## Systems diagrams

`src/components/systems/<system>/`: an SVG diagram (`T6B*Diagram.js`) and pure data
(`*ModalData.js`, no JSX). Shared chrome is in `DiagramShell.js`. Principles: follow the NATOPS
figure's geometry and simplify by removing, never rearranging; every part has a click target;
interactions change the schematic; text is short and plain and never rounds a figure; EICAS
entries are minimal (the exact message, a one-sentence cause, the EP name). Red, amber and green
only for warning, caution and advisory.

## Discussion Items

Community-edited pages distilling the syllabus's **Discuss Items** into what a student says at the
brief. Code in `src/components/discuss/`, backend in `lambda/discussApi/`.

### Server model

- Pages and syllabi are revisioned DynamoDB rows written through `lambda/discussApi`, mirrored to
  S3 as JSON (and markdown for agents). The site reads only the mirror.
- **Writes are revisions.** A save is conditional on the newest revision (stale saves get 409).
  Nothing is deleted; undo is a restore from History.
- Every page and syllabus carries `aircraft` and `school`.
- Local development: `node tools/discuss-dev-server.js --reset`, then point
  `REACT_APP_DISCUSS_API` and `REACT_APP_DISCUSS_MIRROR` at it.

### Routes

Under a program's `/discuss`: `/` all events (course flow chart), `/e/:event` event, `/b/:block`
block, `/:item` item page, `/:item/history`, `/upload`, `/edit`, `/s/:syllabus` for another
syllabus. **An item has exactly one URL**; event context is the `?from=` query only. Declare new
routes before the `:item` catch-all.

### Syllabus model

- **One page per discuss item, never per event.** Each event stores its own wording as the row
  `label`; events own no content.
- Event rows: `{ slug, label }` a page, `{ href, label }` elsewhere on the site, `{ label }` no
  page yet, `{ label, noPage: true }` deliberately no page. Never collapse these or delete a row.
- Whether a block is briefed is a per-block flag read through `hasDiscussItems()` /
  `briefedBlocksIn()` / `briefedEvents()`; never re-derive it.
- Course-flow charts are generated from the syllabus PDF's figure (`jppt/flowExtract.js`, with a
  Python twin in `tools/extract-jppt-flow.py` that must stay in step) and edited in the flow
  editor. Don't hand-edit generated fixtures.
- Uploaded syllabus PDFs are parsed in the browser (`jppt/parseJppt.js`); the PDF never leaves it.

### Page content

An item page has `lede`, a `numbers` box, `sections` (with optional `subsections`), optional
`seeAlso`, `references`, `note` and `gouge`.

- **Ids are stable**: add ids, never rename or renumber them, and never show them.
- The lede summarizes the page and applies to every student. Squadron or wing material goes in a
  section titled with that publication's name and marked with its unit.
- Headings: sentence case, noun phrases, no questions or second person.
- `**bold**` is the only inline markup. Prose by default; lists only for parallel sets, sequences
  or quick lookups.
- Numbers box: terse, with digits, units as spoken (`210 knots GS`).
- Figures need `alt` text distinct from the caption; a publication's figure is cropped as-is and
  captioned with its figure number.
- **Random gouge** is the informal, uncited block under the lede. It is outside the style and
  sourcing rules; never move it into sections or cite it.

### Sourcing and prose

Writing a page is **compilation, not composition**. Every sentence is source text (verbatim or
trimmed) or a plain structural sentence asserting nothing beyond a source.

- Keep the source's register and vocabulary.
- No "X, not Y" antithesis, verbless emphatic fragments, editorial framing ("note that", "the
  point is"), unsourced comparisons, aphorisms or colloquial verbs. No invented topic sentences or
  closing summaries.
- Authority for the T-6B: NATOPS > TO 1T-6B-1CL-1 > stage FTI > wing/squadron SOP > AIM/FIH.
- **Removals are rulings.** Read the history summaries before rewriting; don't restore removed
  material.
- **Citations**: `{ n, work, loc, pages }`, the section and its first page only
  (`{ work: 'VNAV FTI', loc: '§403 — Chart Preparation', pages: 'p. 4-5' }`). NATOPS as
  `Ch. N — Section`. `work` is one unambiguous name with no document number. Every block cites or
  carries `unsourced: '<reason>'`. Never invent a citation.
- `tools/discuss-lint.js` checks headings, prose, citations and ids. A clean lint is not proof of
  compliance.

### Reading reference PDFs

`pdftotext -layout` for prose only: it drops degrees, fractions and bullets and shears tables.
Render every table, fraction and figure (`pdftoppm -r 150 -png`) and read the image. NATOPS
warning, caution and note labels are vector art; render to classify them.

### Editing UI

Drafts live in localStorage with their base revision and publish through a dialog; Save and
Publish stay separate. UI words are for students: no maintainer vocabulary (slug, stub, lint), no
ids. No `window.confirm` or `alert`. One editor open at a time.

## Course rules

`/primary/courserules`. The map is code (`public/kml/course-rules*.kml`,
`CourseRulesFeatures*.js`); the words are a server document per wing, edited on the site.
Feature ids come from KML placemark order, so add placemarks only at the end. TW-5's map files are
generated by `tools/courserules-tw5-map.js`; don't hand-edit them.

## Shared jet logs, NIFE questions, docs and briefs

All community-edited on the same revisioned server model (no deletes, 409 on stale saves).

- **Jet logs**: UI in `src/components/jetlogs/`, ops in `lambda/discussApi/jetlogs.mjs`. Route
  parameters are an allowlist; never capture a pilot's own fuel or takeoff figures.
- **NIFE questions**: UI in `src/components/questions/`, ops in `lambda/discussApi/questions.mjs`.
  A question keeps one id for life; approval is decided by the server's vote thresholds, one vote
  per browser (never per IP). Topics and lectures are a document; a saved id is never removed.
- **Docs and links**: `docs/DocsPage.js`, backend `lambda/submitDoc`. Keep the localStorage keys
  as they are; they hold votes already cast.
- **Briefs**: `src/components/briefs/`, ops in `lambda/discussApi/briefs.mjs`, uploaded from a
  brief guide and parsed by one general outline reader (`parseBriefGuide.js`); never add a
  per-guide reader.
- A new request header has to be allowed in the API Gateway CORS settings by the maintainer; say
  so in the PR.

## EPs/Limits

Shared parts in `src/components/epsLimits/`, leaderboard in `src/components/leaderboard/`.
Primary's page (`TW4EPsLimits.js`, `TW4Cockpit.js`) is the reference; the others use `EPDrill`.

- EP data: `{ id, title, rows }`, rows being steps `{ id, critical, text }` ("Control -
  SETTING"), decisions or notes. EP steps come verbatim from the checklist or NATOPS.
- Posters: a control is a hotspot on the image (`box`) or a button. Never cut a schematic into
  pieces, never invent a target for an undrawn control, and put every panel a step touches on
  screen. Run `node tools/check-posters.js` after any poster or EP change.
- Limits sheets are bespoke per school; they never reflow or scroll sideways.
- The T-44C's engine model (`T44C/t44cEngine.js`, tested) drives its gauges from recorded sim
  timings; don't add a behaviour no recording shows.
- The T-44C voice checklists use recorded clips in `public/voice/t44c/`; changing a line needs the
  clips re-recorded by the maintainer (`tools/t44c-voice-record.js`).

## Trainers

- **T-44C Pattern Work** (`practice/t44c/pattern/`): a VFR pattern model (`patternModel.js`, pure
  and tested) with crew calls and single-engine cases from NATOPS and the FTI.
- **T-44C Instrument Sim** (`components/bi/`): instrument patterns, radio navigation and published
  approaches on a simple flight model (`biModel.js`), with a PFD, flight guidance (`fgs.js`) and
  radios after NATOPS. Navigation data comes from the FAA CIFP (`tools/cifp-extract.py` writes
  `navdata.js`); **every approach is transcribed from its real plate**, never invented.
- **Instrument Navigation** (`components/inav/`): radial intercepts, point to point, arcing and
  holding on an HSI after NATOPS, with an FAA chart underlay (`inavModel.js`, tested).

These models are tuned to published figures and instructor technique, not derived from
aerodynamics; values the site estimated are marked `ESTIMATE` in the code.

## About pages and stats

`about/SchoolStats.js` and `about/stats.js`: every figure is counted from data, never typed, and a
missing figure is omitted rather than shown as zero.

## Tools

- `tools/discuss-lint.js`: page rules (`--stage`, `--slug`, `--strict`, …).
- `tools/discuss-inventory.js`: regenerates the page inventories from the mirror; never hand-edit
  them.
- `tools/extract-jppt-flow.py`: see Syllabus model.
- `tools/convert-images.py`: PNG to WebP for `public/`.
- `tools/check-posters.js`: EPs/Limits poster acceptance test.
- `tools/prerender-test.mjs`, `tools/*-api-test.mjs`: tests for the edge function and server ops.
