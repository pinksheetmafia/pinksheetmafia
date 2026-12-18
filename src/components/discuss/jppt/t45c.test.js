import fs from 'fs';
import path from 'path';
import { parseJppt } from './parseJppt';
import { withCommunities } from './pipeline';
import { syllabusStats, weekGroups } from '../../about/stats';
// No Worker in jsdom: this puts pdf.js's worker in-process.
import 'pdfjs-dist/legacy/build/pdf.worker.entry';

// jsdom has no ReadableStream, which pdf.js streams text content through; Node's will do.
if (typeof global.ReadableStream === 'undefined') {
  // eslint-disable-next-line global-require
  global.ReadableStream = require('stream/web').ReadableStream;
}

// The browser parser run against the T-45C's syllabus, CNATRAINST 1542.167D (the T-45C
// Undergraduate Strike and Advanced E-2 Training MCG), the way t54a.test.js runs it against the
// T-54A's. _reference-docs is gitignored, so this skips on a machine without the publication.
//
// Setting T45C_DOCS_OUT also writes the document, which is how tools/t45c-syllabus.js gets
// something to publish.

jest.setTimeout(300000);

const PDF = path.join(__dirname, '..', '..', '..', '..', '_reference-docs', 'T-45C Advanced', 'Fundamental References', 'MCG.pdf');
const OUT = process.env.T45C_DOCS_OUT || null;
const ID = 't45c-strike';
const NAME = 'T-45C Strike';

// One syllabus for two pipelines, as the T-44C's is for P-8, E-6 and C-130: Strike flies all of
// it, and Advanced E-2 stops short. E-2 NFSs fly everything but the AN31, AN41 and AN42 blocks
// (Ch. V, 2. Scheduling a.) and the Tactical Training chapter ("Advanced E-2 NFSs do not
// execute stages within this chapter", Ch. VIII 1.); Course Data 9. gives each its length.
// OCF32 and OCF42 are printed in Chapter VIII, but the Course Training Allocation (pp. xii and
// xiii) does not star the OCF row, and its E-2 totals (41 dual flights and 50.4 hours, 69 OFT
// events and 101.0 hours) come out only with both in: the totals are followed.
const COMMUNITIES = [
  { id: 'strike', label: 'Strike' },
  {
    id: 'e2', label: 'Advanced E-2', dropStages: ['Tactical Training'], dropBlocks: ['AN31', 'AN41', 'AN42'], keepBlocks: ['OCF32', 'OCF42'],
  },
];

(fs.existsSync(PDF) ? describe : describe.skip)('T-45C MCG', () => {
  let doc;
  let strike;
  let e2;
  let published;

  beforeAll(async () => {
    ({ doc } = await parseJppt(fs.readFileSync(PDF)));
    published = withCommunities(doc, COMMUNITIES);
    [strike, e2] = published.postFlows;
    if (OUT) {
      fs.mkdirSync(OUT, { recursive: true });
      fs.writeFileSync(path.join(OUT, `${ID}.json`), JSON.stringify({ id: ID, name: NAME, doc: published }, null, 2));
    }
  });

  // The chart set (2026-12-15): the Simplified Course Flow (p. I-5) is the overview sheet and
  // the five detailed charts (pp. I-7 to I-15) follow it, kinds keyed by colour. What the parse
  // still gets wrong, left for the flow editor: about twenty arrows it cannot resolve (most on
  // the overview and I-13, where lines meet lines), and the ground school's boxes (ENG, ASI,
  // MET...), which no block lists.
  test('reads the publication and its program', () => {
    expect(doc.source.instruction).toBe('CNATRAINST 1542.167D');
    expect(doc.source.date).toBe('12 Nov 2024');
    expect(doc.aircraft).toBe('T-45C');
    expect(doc.school).toBe('T-45C');
    expect(doc.stages.map((s) => s.label)).toEqual([
      'Transition Training', 'Instrument Training', 'Formation Training', 'Tactical Training',
    ]);
    expect(syllabusStats(doc).weeks).toBe(52);
  });

  test('reads every chart, overview first', () => {
    expect(doc.source.flowPage).toBe('I-5 to I-15');
    expect(doc.flow.sheets.map((sh) => sh.caption)).toEqual([
      'SIMPLIFIED COURSE FLOW',
      'GROUND TRAINING AND TRANSITION FLOW',
      'INSTRUMENT, NIGHT TRANSITION, AND FORMATION FLOW',
      'FIELD CARRIER LANDING AND CARRIER QUALIFICATION FLOW',
      'ON, SECTION LOW-LEVEL, STRIKE, AND TAM FLOW',
      'BASIC FIGHTER MANEUVERING AND FIGHTER INTERCEPT FLOW',
    ]);
    expect(doc.flow.sheets[0].overview).toBe(true);
    expect(doc.flow.FRAMES).toHaveLength(6);
  });

  test('keys every box by its colour', () => {
    expect(doc.flow.LEGEND.map((k) => k.label)).toEqual([
      'Video Based Training', 'Night', 'Instructor Based Training', 'Exams/Lab', 'VTD', 'OFT',
      'Flight', 'Check Event', 'Connector', 'Dual Stage Currency',
    ]);
    expect(doc.flow.NODES.filter((n) => n.kind === 'other')).toEqual([]);
    const stages = doc.flow.NODES.filter((n) => n.stage).map((n) => n.label);
    expect(stages).toHaveLength(20);
    expect(stages).toEqual(expect.arrayContaining(['CO/EP', 'TR', 'NTR', 'NFR', 'CQL', 'TAM']));
    const byLabel = (l) => doc.flow.NODES.find((n) => n.label === l && !n.ref);
    expect(byLabel('TR4690').kind).toBe('c-check');
    expect(byLabel('ENG0101-7').kind).toBe('c-vbt');
    // A connector carries the event it names, and is not that event's box.
    const xref = doc.flow.NODES.find((n) => n.ref && n.label === 'TR47S1');
    expect(xref.ref).toEqual(['TR47S1']);
    expect(xref.block).toBeUndefined();
  });

  test('reads solo and check-flight blocks', () => {
    const events = (id) => doc.blocks.find((b) => b.id === id).events.map((e) => e.id);
    expect(events('TR47')).toEqual(['TR47S1']);
    expect(events('TR4690')).toEqual(['TR4690']);
    expect(events('FCL4S')).toEqual(['FCL4S01', 'FCL4S02']);
    expect(events('CQ4S0')).toHaveLength(11);
    expect(events('CQ4S90')).toEqual(['CQ4S90']);
    // The text names only the graded event; the chart's box gives the rest.
    expect(events('IR31')).toEqual(['IR3101', 'IR3102', 'IR3103', 'IR3104', 'IR3105', 'IR3106']);
    expect(events('NTR42')).toEqual(['NTR42S1', 'NTR42S2']);
    expect(doc.flow.NODES.find((n) => n.label === 'CQL4S01-5').block).toBe('CQ4S0');
    expect(doc.blocks).toHaveLength(89);
    expect(doc.blocks.reduce((a, b) => a + b.events.length, 0)).toBe(206);
  });

  test('reads each course length once', () => {
    expect(doc.courseLength.rows).toEqual([
      { label: 'Strike', trainingDays: 241.2, weeks: 52 },
      { label: 'Advanced E-2', trainingDays: 154, weeks: 33 },
    ]);
  });

  // Device/Flight Training Summary (pp. xii and xiii): Strike 13 VTD and 84 OFT events; its
  // stage rows give 71 dual and 38 solo flights (the total line prints 70 dual, though the dual
  // hours add up to its 81.6, and 37 solo, waiving CQ4S91); Advanced E-2 4 VTD, 69 OFT, 41 dual
  // and 23 solo. Flight hours: 81.6 + 33.0 + CQ4S91's 3.6 for Strike, 50.4 + 21.2 for E-2.
  test('each pipeline is the publication\'s own course', () => {
    expect(syllabusStats(published, strike)).toMatchObject({ weeks: 52, trainingDays: 241.2, sims: 97, flights: 109, flightHours: 118.2 });
    expect(syllabusStats(published, e2)).toMatchObject({ weeks: 33, trainingDays: 154, sims: 73, flights: 64, flightHours: 71.6 });
    // Without a community chosen, the syllabus is the whole of it: Strike's.
    expect(syllabusStats(published)).toMatchObject({ weeks: 52, flights: 109 });
    expect(strike.notFlown).toEqual([]);
    expect(e2.notFlown).toEqual(expect.arrayContaining(['AN31', 'AN41', 'AN42', 'TAC41', 'BFM47', 'FTX42']));
    expect(e2.notFlown).not.toContain('OCF42');
    expect(doc.blocks.find((b) => b.id === 'TR45').events.map((e) => e.id)).toEqual(['TR4501', 'TR4502', 'TR4503']);
    // The landing page gives each pipeline its own length.
    expect(weekGroups([{ id: ID, name: NAME, doc: published }]).map((g) => [g.weeks, g.names])).toEqual([
      [52, ['Strike']], [33, ['Advanced E-2']],
    ]);
  });


  test('fits the store', () => {
    expect(Buffer.byteLength(JSON.stringify(doc), 'utf8')).toBeLessThan(350 * 1024);
  });
});
