// The discussion items as plain text, for AI agents and crawlers.
//
// The site is a single-page app: fetching a page's address returns the empty app shell, and
// the words arrive later as JSON. A fetcher that runs no JavaScript sees nothing. So every
// write that mirrors a page or a syllabus as JSON also mirrors it as markdown, and every index
// rebuild writes /llms.txt (the llmstxt.org convention: what the site holds, and where its
// clean text is) and /sitemap.xml. Netlify proxies /md/*, /llms.txt and /sitemap.xml to the
// bucket (public/_redirects), so all of it is read at pinksheetmafia.com.
//
//   md/<school ns>/<slug>.md     one discussion item
//   md/<school ns>/index.md      every page of one school, A to Z
//   md/syllabi/<id>.md           one syllabus: stages, blocks, events, each event's items
//   llms.txt, sitemap.xml
//
// Everything reachable by link goes in, unlisted programs included; hidden pages and syllabi do
// not, since the site does not serve them either. A school marked `hidden` (the T-45C while it is
// built) is kept out of all of it: no markdown, no llms.txt line, no sitemap
// row; the edge function tells search engines not to index it. Pure: no AWS here.

import { schoolNs } from './namespace.mjs';

// "QOD" (question of the day) is never listed; a syllabus published with
// it still has the rows, so they are dropped here as in discuss/qod.js.
const QOD = /^(?:QOD|question of the day)$/i;
const listed = (e) => ((e && e.items) || []).filter((r) => !QOD.test(String((r && r.label) || '').trim()));

export const SITE = 'https://pinksheetmafia.com';

// Where each school's Discussion Items tab is mounted, and the syllabus it opens on. A
// syllabus that is not its school's built-in one lives under /s/<id>.
export const PROGRAMS = {
  Primary: { base: '/primary/discuss', builtIn: 'delta-primary', name: 'TW-4 / TW-5 Primary', aircraft: 'T-6B' },
  NIFE: { base: '/nife/discuss', builtIn: 'nife-flight', name: 'NIFE', aircraft: 'C172' },
  Advanced: { base: '/t44c/discuss', builtIn: 't44c-p8', name: 'Advanced', aircraft: 'T-44C' },
  'T-54A': { base: '/t54a/discuss', builtIn: 't54a-me', name: 'Advanced', aircraft: 'T-54A' },
  'TH-73A': { base: '/th73a/discuss', builtIn: 'th73a-sna', name: 'Advanced', aircraft: 'TH-73A' },
  'T-45C': { base: '/t45c/discuss', builtIn: 't45c-strike', name: 'Advanced', aircraft: 'T-45C', hidden: true },
};
// A school agents and search engines are told about (see `hidden` above).
export const indexed = (school) => !!PROGRAMS[school] && !PROGRAMS[school].hidden;
const ORDER = ['NIFE', 'Primary', 'Advanced', 'T-54A', 'TH-73A', 'T-45C'];

const programOf = (school) => PROGRAMS[school] || null;

export const mdItemKey = (school, slug) => `md/${schoolNs(school)}/${slug}.md`;
export const mdIndexKey = (school) => `md/${schoolNs(school)}/index.md`;
export const mdSyllabusKey = (id) => `md/syllabi/${id}.md`;
export const mdEventKey = (id, event) => `md/syllabi/${id}/${event}.md`;
export const mdEventIndexKey = (id) => `md/syllabi/${id}/index.md`;
// What llms.txt, the sitemap and other syllabi's event files need to know about a syllabus,
// kept small so an index rebuild reads it rather than every whole syllabus.
export const aboutKey = (id) => `md/syllabi/${id}/about.json`;

export const pageUrl = (school, slug) => {
  const p = programOf(school);
  return p ? `${SITE}${p.base}/${slug}` : null;
};
export const mdUrl = (school, slug) => `${SITE}/${mdItemKey(school, slug)}`;
export function syllabusUrl(school, id) {
  const p = programOf(school);
  if (!p) return null;
  return id === p.builtIn ? `${SITE}${p.base}` : `${SITE}${p.base}/s/${id}`;
}
export function eventUrl(school, syllabusId, eventId) {
  const at = syllabusUrl(school, syllabusId);
  return at ? `${at}/e/${eventId}` : null;
}

const humanize = (slug) => String(slug).replace(/-/g, ' ');
const day = (iso) => (iso ? String(iso).slice(0, 10) : '');
// A markdown table row is one line, so a cell's bullets are parted by breaks.
const bullets = (s) => (s.includes('\n') ? s.replace(/(^|\n+)- /g, (m, b) => `${b ? '<br>' : ''}• `) : s);
const cell = (text) => bullets(String(text ?? '').replace(/\|/g, '\\|')).replace(/\n+/g, ' ');
const cites = (refs) => (refs && refs.length ? ` [${refs.join('][')}]` : '');
const NWC = { warning: 'WARNING', caution: 'CAUTION', note: 'NOTE' };

// A See also entry or hatnote target: a slug of the same school, or { href, label }.
function link(entry, school, titleOf) {
  if (!entry) return null;
  if (typeof entry === 'object') {
    if (!entry.href) return null;
    const href = /^https?:/.test(entry.href) ? entry.href : `${SITE}${entry.href}`;
    return `[${entry.label || entry.href}](${href})`;
  }
  return `[${titleOf(entry) || humanize(entry)}](${mdUrl(school, entry)})`;
}

function listLines(items, numbered, depth = 0) {
  const out = [];
  const pad = '   '.repeat(depth);
  let n = 0;
  for (const x of items || []) {
    // A condition NATOPS prints unnumbered ("If fire is confirmed:") takes no number.
    if (x.decision) {
      out.push(`${pad}*${x.text || ''}*${cites(x.refs)}`);
      continue;
    }
    n += 1;
    const mark = numbered ? `${n}.` : '-';
    const text = x.kind ? `**${NWC[x.kind] || x.kind.toUpperCase()}:** ${x.text || ''}` : (x.text || '');
    out.push(`${pad}${mark} ${text}${cites(x.refs)}`);
    if (x.sub && x.sub.length) out.push(...listLines(x.sub, false, depth + 1));
  }
  return out;
}

function figureLines(f, mirrorUrl) {
  const shots = Array.isArray(f.images) && f.images.length ? f.images : [f];
  const out = [];
  for (const im of shots) {
    if (!im.src) continue;
    const src = /^https?:/.test(im.src) ? im.src : `${mirrorUrl}/${String(im.src).replace(/^\//, '')}`;
    out.push(`![${cell(im.alt || '')}](${src})`);
  }
  if (f.caption) out.push(`*${f.caption}*${cites(f.refs)}`);
  return out;
}

function tableLines(t) {
  const out = [];
  if (t.caption) out.push(`**${t.caption}**${cites(t.refs)}`, '');
  const cols = t.cols || [];
  out.push(`| ${cols.map(cell).join(' | ')} |`, `|${cols.map(() => ' --- ').join('|')}|`);
  for (const row of t.rows || []) out.push(`| ${row.map(cell).join(' | ')} |`);
  return out;
}

function blockLines(b, level, ctx) {
  const out = [];
  const unit = b.unit ? ` (${b.unit} only)` : '';
  out.push(`${'#'.repeat(level)} ${b.title}${unit}`, '');
  const main = (b.main || []).map((e) => link(e, ctx.school, ctx.titleOf)).filter(Boolean);
  if (main.length) out.push(`Main page: ${main.join(', ')}`, '');
  const further = (b.further || []).map((e) => link(e, ctx.school, ctx.titleOf)).filter(Boolean);
  if (further.length) out.push(`Further information: ${further.join(', ')}`, '');
  if (b.refs && b.refs.length) out.push(`Source:${cites(b.refs)}`, '');
  for (const f of b.figures || []) out.push(...figureLines(f, ctx.mirrorUrl), '');
  for (const t of b.tables || []) out.push(...tableLines(t), '');
  for (const p of b.paras || []) out.push(`${p.text || ''}${cites(p.refs)}`, '');
  if (b.items && b.items.length) out.push(...listLines(b.items, !!(b.ep || b.numbered)), '');
  for (const sub of b.subsections || []) out.push(...blockLines(sub, level + 1, ctx));
  return out;
}

// One page as markdown. `record` is the mirror's item record (itemRecord in mirror.mjs).
export function itemMarkdown(record, { titleOf = () => null, mirrorUrl = '' } = {}) {
  const item = record.item || {};
  const school = item.school || '';
  const p = programOf(school);
  const ctx = { school, titleOf, mirrorUrl };
  const out = [`# ${item.title || humanize(record.slug)}`, ''];
  const facts = [
    `Program: ${p ? `${p.name}, ${item.aircraft || p.aircraft}` : [school, item.aircraft].filter(Boolean).join(', ')}`,
    pageUrl(school, record.slug) && `Page: ${pageUrl(school, record.slug)}`,
    `Last updated: ${day(record.contentUpdatedAt || record.updatedAt)}`,
  ].filter(Boolean);
  out.push(...facts.map((f) => `${f}  `), '');
  out.push(
    'A community-written study page from pinksheetmafia.com. Each statement cites the publication it comes from (numbers in brackets, listed under References); the publication is the authority.',
    '',
  );

  if (item.stub) {
    out.push('This page has no content yet.', '');
    if (item.sourcingLead) out.push(`Where to start: ${item.sourcingLead}`, '');
  }
  if (item.note) out.push(`> ${item.note}`, '');
  if (item.lede) out.push(item.lede, '');
  if (item.generated) {
    out.push('This page is a list built on the site from the syllabus (the maneuvers discussed so far), not written text. See the event pages in the syllabus files.', '');
  }

  if (item.numbers && item.numbers.length) {
    out.push('## Numbers', '', '| Item | Value |', '| --- | --- |');
    for (const n of item.numbers) out.push(`| ${cell(n.label)} | ${cell(n.value)}${cites(n.refs)} |`);
    out.push('');
  }

  for (const s of item.sections || []) out.push(...blockLines(s, 2, ctx));

  const seeAlso = (item.seeAlso || []).map((e) => link(e, school, titleOf)).filter(Boolean);
  if (seeAlso.length) out.push('## See also', '', ...seeAlso.map((l) => `- ${l}`), '');

  if (item.references && item.references.length) {
    out.push('## References', '');
    for (const r of item.references) {
      out.push(`${r.n}. ${[r.work, r.loc, r.pages, r.date].filter(Boolean).join(', ')}`);
    }
    out.push('');
  }

  if (item.gouge && item.gouge.length) {
    out.push(
      '## Random gouge',
      '',
      'Uncited facts students added from what they were asked or heard in a brief. Not checked against any publication.',
      '',
      ...item.gouge.map((g) => `- ${g.text}`),
      '',
    );
  }
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

// The pipelines (communities) a syllabus trains, in the publication's own words: its Course
// Data rows, then any community flow chart not already named by one (the P-8 syllabus's E-6).
export function pipelinesOf(doc) {
  const out = ((doc.courseLength || {}).rows || []).map((r) => r.label).filter(Boolean);
  const norm = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '');
  for (const f of doc.postFlows || []) {
    if (f.label && !out.some((o) => norm(o).includes(norm(f.label)))) out.push(f.label);
  }
  return out;
}

const instructionOf = (doc) => [doc.source?.instruction || doc.source?.citation, doc.source?.date].filter(Boolean).join(', ');

export function aboutOf(record) {
  const doc = record.doc || {};
  return {
    id: record.id,
    name: record.name,
    school: record.school || doc.school || '',
    aircraft: record.aircraft || doc.aircraft || '',
    instruction: instructionOf(doc),
    pipelines: pipelinesOf(doc),
    events: (doc.events || []).map((e) => e.id),
  };
}

const eventMdUrl = (id, event) => `${SITE}/${mdEventKey(id, event)}`;
const yamlList = (xs) => `[${xs.map((x) => (/[,:\[\]#]/.test(x) ? JSON.stringify(x) : x)).join(', ')}]`;

function itemRow(row, school, titleOf) {
  if (row.slug) {
    const title = titleOf(row.slug);
    const differs = title && title.toLowerCase() !== String(row.label).toLowerCase();
    return `- [${row.label}](${mdUrl(school, row.slug)})${differs ? ` (page: ${title})` : ''}`;
  }
  if (row.href) return `- [${row.label}](${/^https?:/.test(row.href) ? row.href : SITE + row.href})`;
  return `- ${row.label} (no page yet)`;
}

// One event, small enough that nothing in it is lost to a summary. `siblings` are the same
// school's other syllabi ({ id, name, events }), so an event code two syllabi share says so.
export function eventMarkdown(record, event, { titleOf = () => null, siblings = [] } = {}) {
  const doc = record.doc || {};
  const school = record.school || doc.school || '';
  const p = programOf(school);
  const aircraft = record.aircraft || doc.aircraft || p?.aircraft || '';
  const block = (doc.blocks || []).find((b) => (b.events || []).some((e) => e.id === event.id));
  const pipelines = pipelinesOf(doc);
  const front = [
    '---',
    `event: ${event.id}`,
    event.title ? `title: ${JSON.stringify(event.title)}` : '',
    `aircraft: ${aircraft}`,
    `syllabus: ${record.id}`,
    `syllabus_name: ${JSON.stringify(record.name)}`,
    instructionOf(doc) ? `instruction: ${JSON.stringify(instructionOf(doc))}` : '',
    pipelines.length ? `pipelines: ${yamlList(pipelines)}` : '',
    block ? `block: ${JSON.stringify(`${block.id}${block.title ? ` ${block.title}` : ''}`)}` : '',
    event.media ? `media: ${event.media}` : '',
    event.hours != null ? `hours: ${event.hours}` : '',
    '---',
  ].filter(Boolean);
  const out = [...front, ''];
  const where = String(record.name).includes(aircraft) ? `${record.name} syllabus` : `${aircraft}, ${record.name} syllabus`;
  out.push(`# ${event.id}${event.title ? ` ${event.title}` : ''} (${where})`, '');
  if (pipelines.length) out.push(`Pipelines on this syllabus: ${pipelines.join(', ')}.`, '');
  const url = eventUrl(school, record.id, event.id);
  if (url) out.push(`Event page: ${url}`, '');
  if (event.prereqs) out.push(`Prerequisites: ${event.prereqs}`, '');
  if (event.ssr) out.push(`Special syllabus requirement: ${event.ssr}`, '');
  for (const note of [].concat(event.syllabusNotes || [])) out.push(`Syllabus note: ${note}`, '');
  const items = listed(event);
  if (items.length) {
    out.push('## Discussion items', '', 'In the syllabus\'s own words; each link is that item\'s page as markdown.', '');
    for (const row of items) out.push(itemRow(row, school, titleOf));
    out.push('');
  } else {
    out.push('The syllabus lists no discussion items for this event.', '');
  }
  const others = siblings.filter((x) => x.id !== record.id && (x.events || []).includes(event.id));
  for (const o of others) {
    out.push(`Note: the ${o.name} syllabus also has a ${event.id}, with its own items: ${eventMdUrl(o.id, event.id)}`, '');
  }
  out.push(`All events of this syllabus: ${SITE}/${mdEventIndexKey(record.id)}`);
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

// A syllabus's events, one line each, linking each event's file.
export function eventIndexMarkdown(record) {
  const doc = record.doc || {};
  const school = record.school || doc.school || '';
  const p = programOf(school);
  const pipelines = pipelinesOf(doc);
  const out = [`# ${record.name} syllabus: events`, ''];
  out.push(`Aircraft: ${record.aircraft || doc.aircraft || p?.aircraft || ''}  `);
  if (pipelines.length) out.push(`Pipelines: ${pipelines.join(', ')}  `);
  if (instructionOf(doc)) out.push(`Instruction: ${instructionOf(doc)}  `);
  out.push('', `Each event's file is at ${SITE}/md/syllabi/${record.id}/{EVENT}.md.`, '');
  for (const e of doc.events || []) {
    const n = listed(e).length;
    out.push(`- [${e.id}${e.title ? ` ${e.title}` : ''}](${eventMdUrl(record.id, e.id)})${n ? ` (${n} item${n === 1 ? '' : 's'})` : ''}`);
  }
  return `${out.join('\n')}\n`;
}

// One syllabus: its stages, the blocks of each in flow order, and every event with discussion
// items, each item linked to its page's markdown. Rows with no page are listed as text.
export function syllabusMarkdown(record, { titleOf = () => null } = {}) {
  const doc = record.doc || {};
  const school = record.school || doc.school || '';
  const p = programOf(school);
  const out = [`# ${record.name}${/syllabus$/i.test(record.name) ? '' : ' syllabus'}: discussion items by event`, ''];
  out.push(`Program: ${p ? `${p.name}, ${record.aircraft || p.aircraft}` : school}  `);
  const at = syllabusUrl(school, record.id);
  if (at) out.push(`Page: ${at}  `);
  if (doc.source && (doc.source.title || doc.source.instruction)) {
    out.push(`Syllabus: ${[doc.source.instruction, doc.source.title, doc.source.date].filter(Boolean).join(', ')}  `);
  }
  const pipes = pipelinesOf(doc);
  if (pipes.length) out.push(`Pipelines: ${pipes.join(', ')}  `);
  out.push(`Last updated: ${day(record.updatedAt)}`, '');
  out.push(`Each event lists the discussion items the syllabus assigns it, in the syllabus's own words. A linked item has a page; its markdown is at the link. Each event also has a small file of its own: ${SITE}/md/syllabi/${record.id}/{EVENT}.md (list: ${SITE}/${mdEventIndexKey(record.id)}).`, '');

  const events = new Map((doc.events || []).map((e) => [e.id, e]));
  const stages = doc.stages || [];
  const blocks = doc.blocks || [];
  const stageIds = stages.map((s) => s.id);
  const loose = blocks.filter((b) => !stageIds.includes(b.stage));
  const groups = [...stages.map((s) => ({ s, blocks: blocks.filter((b) => b.stage === s.id) })), { s: null, blocks: loose }];

  for (const { s, blocks: inStage } of groups) {
    const shown = inStage
      .map((b) => ({ b, evs: (b.events || []).map((e) => events.get(e.id) || e).filter((e) => listed(e).length) }))
      .filter((x) => x.evs.length);
    if (!shown.length) continue;
    out.push(`## ${s ? `${s.label} (${s.id})` : 'Other blocks'}`, '');
    for (const { b, evs } of shown) {
      out.push(`### ${b.id}${b.title ? ` ${b.title}` : ''}`, '');
      for (const note of b.syllabusNotes || []) out.push(`- Syllabus note: ${note}`);
      if (b.ssr) out.push(`- Special syllabus requirement: ${b.ssr}`);
      if ((b.syllabusNotes || []).length || b.ssr) out.push('');
      for (const e of evs) {
        const url = eventUrl(school, record.id, e.id);
        out.push(`#### ${e.id}${e.title ? ` ${e.title}` : ''}`, '');
        if (url) out.push(`Event page: ${url}`, '');
        if (e.ssr) out.push(`Special syllabus requirement: ${e.ssr}`, '');
        for (const note of [].concat(e.syllabusNotes || [])) out.push(`Syllabus note: ${note}`, '');
        for (const row of listed(e)) {
          if (row.slug) {
            const title = titleOf(row.slug);
            const differs = title && title.toLowerCase() !== String(row.label).toLowerCase();
            out.push(`- [${row.label}](${mdUrl(school, row.slug)})${differs ? ` (page: ${title})` : ''}`);
          }
          else if (row.href) out.push(`- [${row.label}](${/^https?:/.test(row.href) ? row.href : SITE + row.href})`);
          else out.push(`- ${row.label}`);
        }
        out.push('');
      }
    }
  }
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

const bySchool = (list) => {
  const map = new Map();
  for (const x of list) {
    if (!indexed(x.school)) continue;
    if (!map.has(x.school)) map.set(x.school, []);
    map.get(x.school).push(x);
  }
  return ORDER.filter((s) => map.has(s)).map((s) => [s, map.get(s)]);
};

// Every page of one school, A to Z. `items` are index entries ({ slug, title, school, stub }).
export function schoolIndexMarkdown(school, items) {
  const p = programOf(school);
  const pages = items.filter((x) => !x.stub).sort((a, b) => a.title.localeCompare(b.title));
  const out = [`# ${p.name} ${p.aircraft} discussion items, A to Z`, ''];
  out.push(`${pages.length} pages. Tab: ${SITE}${p.base}`, '');
  for (const x of pages) out.push(`- [${x.title}](${mdUrl(school, x.slug)})`);
  return `${out.join('\n')}\n`;
}

// llms.txt: what the site is, and where each program's text is. Short on purpose: the page
// lists are in each school's index.md, since 1,400 links in one file is more than many
// fetchers read.
export function llmsTxt(items, syllabi, abouts = []) {
  const about = new Map(abouts.map((a) => [a.id, a]));
  const eventPattern = (id) => `${SITE}/md/syllabi/${id}/{EVENT}.md`;
  const out = [
    '# Pink Sheet Mafia',
    '',
    '> Free, community-built study site for U.S. Navy, Marine Corps and Coast Guard flight students. Its Discussion Items are one page per item a training syllabus tells students to discuss before a flight or simulator event, compiled from NATOPS, the Flight Training Instructions (FTI), squadron SOPs and other publications, with every statement cited.',
    '',
    "## Find an event's discussion items",
    '',
    "Find the student's pipeline and aircraft below, then open that line's address with the event code in place of {EVENT} (for example FAM2105). The file lists the event's items, each linked to its page. The same event code can differ between syllabi: use the syllabus the pipeline maps to.",
    '',
  ];
  for (const [school, list] of bySchool(syllabi)) {
    const p = programOf(school);
    for (const s of list) {
      const a = about.get(s.id);
      const pipes = (a && a.pipelines.length) ? a.pipelines : [s.name];
      for (const pipe of pipes) out.push(`- ${pipe}, ${s.aircraft || p.aircraft} (${s.name}${a && a.instruction ? `, ${a.instruction}` : ''}): ${eventPattern(s.id)}`);
    }
  }
  out.push(
    '',
    'Where one pipeline is listed under two syllabi, they are two editions of its syllabus; the instruction number and date tell them apart, and the student\'s own edition decides. Each syllabus also has a list of its events: replace {EVENT}.md with index.md.',
    '',
    '## Find a topic',
    '',
    'Each aircraft has an A-to-Z list of its pages:',
    '',
  );
  for (const [school, list] of bySchool(items)) {
    const p = programOf(school);
    const n = list.filter((x) => !x.stub).length;
    out.push(`- ${p.aircraft} (${n} pages): ${SITE}/${mdIndexKey(school)}`);
  }
  out.push(
    '',
    '## Notes',
    '',
    '- Every file is small plain markdown. The cited publication is the authority; pages are community-edited, and a page\'s "Random gouge" section is uncited.',
    `- Each page's file is at ${SITE}/md/{program}/{page}.md; its address on the site is in the file.`,
  );
  return `${out.join('\n').trim()}\n`;
}

const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The pages that are tools rather than text: the landing page, every tab on the menu
// (src/components/programs.js) and the tabs within them that are pages of their own. A tab that
// its page opens on is left out, since it goes by the page's address (toolPage in
// netlify/edge-functions/lib/render.js). tools/prerender-test.mjs checks the list against both.
export const TOOL_PAGES = [
  '/',
  '/nife/about', '/nife/questions', '/nife/nav', '/nife/nav/jetlog', '/nife/nav/frr', '/nife/nav/weather',
  '/nife/docs', '/nife/eps-limits', '/nife/eps-limits/limits', '/nife/briefs', '/nife/briefs/told',
  '/primary/about', '/primary/eps-limits', '/primary/eps-limits/limits', '/primary/docs',
  '/primary/briefs', '/primary/briefs/told', '/primary/courserules', '/primary/courserules/tw5', '/primary/practice', '/primary/inav',
  '/primary/systems', '/primary/systems/engine', '/primary/systems/prop', '/primary/systems/oil', '/primary/systems/elec',
  '/primary/systems/obogs', '/primary/systems/fuel', '/primary/jetlog',
  '/t44c/about', '/t44c/eps-limits', '/t44c/eps-limits/limits', '/t44c/eps-limits/hollywood',
  '/t44c/eps-limits/cases', '/t44c/docs', '/t44c/briefs', '/t44c/briefs/told', '/t44c/practice',
  '/t44c/pattern', '/t44c/bi', '/t44c/bi/patterns', '/t44c/bi/maneuvers', '/t44c/bi/approaches', '/t44c/bi/fms', '/t44c/systems', '/t44c/systems/elec', '/t44c/systems/prop', '/t44c/systems/engine',
  '/t54a/about', '/t54a/eps-limits', '/t54a/eps-limits/limits', '/t54a/briefs',
  '/th73a/about', '/th73a/eps-limits', '/th73a/eps-limits/limits', '/th73a/briefs',
];
// A hidden school's tool pages (its menu tabs) are left out with the rest of it.
export const HIDDEN_BASES = ['/t45c'];

// The pages a person reads, by their own addresses: the tools, each school's tab, each syllabus and each
// page that has content.
export function sitemapXml(items, syllabi, abouts = []) {
  const about = new Map(abouts.map((a) => [a.id, a]));
  const urls = [];
  const add = (loc, lastmod) => urls.push(`  <url><loc>${xml(loc)}</loc>${lastmod ? `<lastmod>${day(lastmod)}</lastmod>` : ''}</url>`);
  for (const path of TOOL_PAGES) add(`${SITE}${path}`);
  for (const s of syllabi) {
    if (!indexed(s.school)) continue;
    const at = syllabusUrl(s.school, s.id);
    if (at) add(at, s.updatedAt);
    for (const ev of about.get(s.id)?.events || []) add(eventUrl(s.school, s.id, ev), s.updatedAt);
  }
  for (const x of items) {
    if (x.stub || !indexed(x.school)) continue;
    const at = pageUrl(x.school, x.slug);
    if (at) add(at, x.updatedAt);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}
