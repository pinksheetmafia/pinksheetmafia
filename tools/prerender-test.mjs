#!/usr/bin/env node
//
// Checks netlify/edge-functions/lib/render.js: which addresses it answers, and the page it makes
// from a mirror record, injected into public/index.html.
//
//   node tools/prerender-test.mjs
//
// Exits non-zero if any check fails.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const R = await import(pathToFileURL(path.join(ROOT, 'netlify', 'edge-functions', 'lib', 'render.js')));
const shell = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');

let failures = 0;
function ok(condition, message) {
  console.log(`${condition ? 'PASS' : 'FAIL'} ${message}`);
  if (!condition) failures += 1;
}

const item = R.routeOf('/t44c/discuss/full-panel-approach-to-stalls');
ok(item?.kind === 'item' && item.slug === 'full-panel-approach-to-stalls' && item.mount.ns === 'advanced', 'an item address is read');
ok(R.itemUrl(item) === `${R.MIRROR}/items/advanced/full-panel-approach-to-stalls.json`, 'and its mirror record found');
ok(R.routeOf('/t54a/discuss/e/I2101')?.syllabus === 't54a-me', 'an event of the built-in syllabus');
ok(R.routeOf('/t44c/discuss/s/t44c-e2d/e/I2101')?.syllabus === 't44c-e2d', 'an event of another syllabus');
for (const p of ['/t44c/discuss', '/t44c/discuss/upload', '/t44c/discuss/b/I21', '/t44c/discuss/x/history', '/t44c/eps-limits/x', '/foo/discuss/x']) {
  ok(R.routeOf(p) === null, `${p} is left alone`);
}

ok(R.canonicalPath(R.routeOf('/t44c/discuss/s/t44c-p8/e/FAM2105'), '/t44c/discuss/s/t44c-p8/e/FAM2105') === '/t44c/discuss/e/FAM2105', "the tab's own syllabus under /s/ names the short address as canonical");
ok(R.canonicalPath(R.routeOf('/t44c/discuss/s/t44c-e2d/e/FAM2105'), '/t44c/discuss/s/t44c-e2d/e/FAM2105') === '/t44c/discuss/s/t44c-e2d/e/FAM2105', 'another syllabus keeps its own');

const record = {
  slug: 'full-panel-approach-to-stalls',
  item: {
    title: 'Full-panel approach-to-stalls',
    aircraft: 'T-44C',
    lede: 'Approaches to stalls are practiced in order to **recognize** an approaching stall <quickly>.',
    numbers: [{ id: 'n1', label: 'Entry airspeed', value: '150 KIAS', refs: [1] }],
    sections: [{
      id: 's1',
      title: 'Dirty, power on',
      unit: 'VT-31',
      numbered: true,
      refs: [1],
      items: [{ id: 'a', text: 'Power - 400 ft-lbs.' }, { id: 'b', decision: true, text: 'If the horn sounds:' }, { id: 'c', kind: 'warning', text: 'Recover.' }],
    }],
    references: [{ n: 1, work: 'ME FTI', loc: '§104 — High-Work', pages: 'p. 1-15' }],
  },
};
const page = R.renderItem(record, item);
ok(page.title === 'Full-panel approach-to-stalls (T-44C) | Pink Sheet Mafia', 'the title names the page and aircraft');
ok(page.description.startsWith('Approaches to stalls are practiced in order to recognize'), 'the description is the lede, plain');
ok(page.html.includes('&lt;quickly&gt;') && page.html.includes('<strong>recognize</strong>'), 'text is escaped and bold kept');
ok(page.html.includes('<h2>Dirty, power on (VT-31 only)</h2>') && page.html.includes('<em>If the horn sounds:</em>') && page.html.includes('<strong>WARNING:</strong> Recover.'), 'sections, conditions and NWCs');
ok(page.html.includes('<li>ME FTI, §104 — High-Work, p. 1-15</li>'), 'references');

const out = R.inject(shell, { ...page, url: 'https://pinksheetmafia.com/t44c/discuss/full-panel-approach-to-stalls' });
ok(out.includes('<title>Full-panel approach-to-stalls (T-44C) | Pink Sheet Mafia</title>'), 'the shell takes the title');
ok((out.match(/<title>/g) || []).length === 1, 'once');
ok(out.includes(`<meta name="description" content="${R.esc(page.description)}" />`) && (out.match(/<meta name="description"/g) || []).length === 1, 'and the description, once');
ok((out.match(/og:title/g) || []).length === 1 && out.includes('og:title" content="Full-panel approach-to-stalls (T-44C)"'), 'one og:title, the page\'s');
ok(out.includes('og:image') && out.includes('rel="canonical" href="https://pinksheetmafia.com/t44c/discuss/full-panel-approach-to-stalls"'), 'keeps the image, adds the canonical address');
ok(/<div id="root"><article class="psm-prerender">/.test(out), 'the text goes in #root');
ok(out.includes('<link rel="alternate" type="text/markdown" href="https://pinksheetmafia.com/md/advanced/full-panel-approach-to-stalls.md" />'), 'the head names the markdown copy');
ok(page.html.includes('<a href="https://pinksheetmafia.com/llms.txt">'), 'an item page points to llms.txt');
ok(shell.includes('<a href="https://pinksheetmafia.com/llms.txt">') && shell.includes('rel="alternate" type="text/plain" href="https://pinksheetmafia.com/llms.txt"'), 'the shell points agents to llms.txt');
ok(out.includes('html.js .psm-prerender { display: none; }') && out.includes("classList.add('js')"), 'and is hidden from readers running the app');

const syllabus = {
  name: 'T-44C P-8',
  doc: { courseLength: { rows: [{ label: 'USN P-8' }, { label: 'USMC C-130' }] }, postFlows: [{ label: 'E-6' }, { label: 'USMC C-130' }], events: [{ id: 'I2101', title: 'Basic Instruments', items: [{ label: 'Instrument crosscheck', slug: 'instrument-crosscheck' }, { label: 'no page' }] }] },
};
const ev = R.renderEvent(syllabus, R.routeOf('/t44c/discuss/e/I2101'));
ok(ev.title === 'I2101 Basic Instruments discussion items (T-44C P-8) | Pink Sheet Mafia', 'an event page is titled');
ok(ev.description === 'T-44C I2101 discussion items: Instrument crosscheck, no page. Pipelines: USN P-8, USMC C-130, E-6.', 'and described by its items and pipelines');
ok(ev.html.includes('<a href="/t44c/discuss/instrument-crosscheck">Instrument crosscheck</a>') && ev.html.includes('<li>no page</li>'), 'its items are linked');
ok(ev.html.includes('https://pinksheetmafia.com/md/syllabi/t44c-p8/I2101.md') && ev.html.includes('/llms.txt'), 'an event page points to its own text and llms.txt');
ok(R.renderEvent(syllabus, R.routeOf('/t44c/discuss/e/X9999')) === null, 'an unknown event is passed through');

// The pages that are tools: titled by address, in the app and on the server alike.
const TITLES_SRC = path.join(ROOT, 'src', 'components', 'pageTitles.js');
const TITLES_EDGE = path.join(ROOT, 'netlify', 'edge-functions', 'lib', 'pageTitles.js');
const lf = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
ok(lf(TITLES_SRC) === lf(TITLES_EDGE), "the app's and the server's page titles are the same file");
const T = await import(pathToFileURL(TITLES_EDGE));
const menu = [...lf(path.join(ROOT, 'src', 'components', 'programs.js')).matchAll(/\{ to: '([^']+)'/g)].map((m) => m[1]);
const menuTitles = menu.map(T.pathTitle);
ok(menu.length > 25 && menuTitles.every(Boolean), 'every tab on the menu has a title');
ok(new Set(menuTitles).size === menu.length, 'and no two share one');
ok(T.pathTitle('/primary/systems/hyds') === 'T-6B Hydraulic System Diagram', 'a tab within a page has its own');
ok(T.pathTitle('/nife/questions/q/abc') === 'NIFE Practice Questions', 'an address with none takes the one above it');
ok(T.pathTitle('/t44c/discuss/e/I2101') === 'I2101 discussion items (T-44C)' && T.pathTitle('/primary/discuss/s/x') === 'T-6B Primary Discussion Items', 'the Discussion Items addresses');
ok(T.pathTitle('/') === null && T.pathTitle('/foo') === null && T.fullTitle(null) === T.HOME_TITLE, "anything else goes by the site's");
ok(shell.includes(`<title>${T.HOME_TITLE}</title>`), 'which is what index.html says');
const tool = R.injectTitle(shell, T.fullTitle(T.pathTitle('/nife/nav')));
ok(tool.includes('<title>NIFE Nav, FR&amp;R and Weather Problems | Pink Sheet Mafia</title>') && tool.includes('og:title" content="NIFE Nav, FR&amp;R and Weather Problems"') && tool.includes('name="description"'), 'the shell takes a title alone');
const edge = (await import(pathToFileURL(path.join(ROOT, 'netlify', 'edge-functions', 'prerender.js')))).default;
const served = await edge(new Request('https://pinksheetmafia.com/t44c/bi'), { next: async () => new Response(shell, { headers: { 'content-type': 'text/html' } }) });
ok((await served.text()).includes('<title>T-44C Instrument Sim | Pink Sheet Mafia</title>'), 'and the edge function serves it');


// What a search engine is told about every other address.
const canon = (p) => R.toolPage(p).canonical;
ok(canon('/') === '/' && canon('/nife/about') === '/nife/about', 'the landing and About pages name themselves');
ok(canon('/primary/eps-limits/') === '/primary/eps-limits' && canon('/primary/eps-limits/cockpit') === '/primary/eps-limits' && canon('/primary/eps-limits/limits') === '/primary/eps-limits/limits', 'a tab a page opens on goes by the page');
ok(canon('/nife/questions/q/abc') === '/nife/questions' && canon('/primary/inav/arcing') === '/primary/inav', 'an address with no page of its own goes by the one above it');
ok(canon('/primary/briefs/contact') === '/primary/briefs/contact', 'a brief names itself');
ok(canon('/primary/discuss/s/delta-primary') === '/primary/discuss' && canon('/primary/discuss/s/delta-primary/b/FAM21') === '/primary/discuss/b/FAM21' && canon('/primary/discuss/s/echo/b/FAM21') === '/primary/discuss/s/echo/b/FAM21', "the tab's own syllabus goes by the short address");
ok(['/primary/discuss/x/history', '/primary/discuss/upload', '/nife/questions/upload', '/primary/briefs/x/history'].every((p) => R.toolPage(p).noindex), 'histories and forms are not indexed');
ok(R.toolPage('/zzz').missing && R.toolPage('/nife/zzz').missing, 'an address with no page is missing');
const { TOOL_PAGES, HIDDEN_BASES } = await import(pathToFileURL(path.join(ROOT, 'lambda', 'discussApi', 'agentText.mjs')));
ok(TOOL_PAGES.every((p) => canon(p) === p), 'every tool page in the sitemap is its own canonical address');
const drafts = new Set([...lf(path.join(ROOT, 'src', 'components', 'programs.js')).matchAll(/\{ to: '([^']+)'[^}]*draft: true/g)].map((m) => m[1]));
const hiddenTab = (p) => HIDDEN_BASES.some((b) => p.startsWith(`${b}/`));
ok(!TOOL_PAGES.some(hiddenTab) && HIDDEN_BASES.every((b) => R.hiddenBase(`${b}/about`)), 'a hidden program is out of the sitemap, and the edge function knows it');
const unlisted = menu.filter((p) => !drafts.has(p) && !p.endsWith('/discuss') && !hiddenTab(p) && !TOOL_PAGES.includes(p));
ok(!unlisted.length, `and every tab on the menu is in it ${unlisted.join(' ')}`);
const bases = lf(path.join(ROOT, 'public', '_redirects'));
ok([...new Set(menu.map((p) => p.split('/')[1]))].every((b) => new RegExp(`^/${b}/\\*\\s+/index.html\\s+200$`, 'm').test(bases)), 'every program is served (_redirects)');

const visit = async (p, mirror) => {
  const real = globalThis.fetch;
  globalThis.fetch = async () => mirror;
  try {
    const res = await edge(new Request(`https://pinksheetmafia.com${p}`), { next: async () => new Response(shell, { headers: { 'content-type': 'text/html' } }) });
    return { status: res.status, html: await res.text() };
  } finally { globalThis.fetch = real; }
};
const home = await visit('/');
ok(home.status === 200 && home.html.includes('rel="canonical" href="https://pinksheetmafia.com/"'), 'the landing page is served with its address');
const edgeModule = await import(pathToFileURL(path.join(ROOT, 'netlify', 'edge-functions', 'prerender.js')));
ok(await edge(new Request('https://pinksheetmafia.com/', { method: 'POST', body: 'x' }), { next: () => { throw new Error('read'); } }) === undefined, 'the feedback form, posted to /, is passed on untouched');
ok(Object.keys(edgeModule.config).join() === 'path', 'the edge config holds only what Netlify is known to accept');
const gone = await visit('/t44c/discuss/nothing-here', new Response('', { status: 403 }));
ok(gone.status === 404 && gone.html.includes('noindex') && !gone.html.includes('rel="canonical"'), 'an item that does not exist answers 404');
const down = await visit('/t44c/discuss/nothing-here', new Response('', { status: 503 }));
ok(down.status === 200 && !down.html.includes('noindex'), 'a mirror outage does not');
const stub = await visit('/t44c/discuss/scatter-plan', new Response(JSON.stringify({ item: { title: 'Scatter plan', stub: true } })));
ok(stub.status === 200 && stub.html.includes('noindex'), 'a page not written yet is not indexed');
const hid = await visit('/t45c/discuss/g-warm', new Response(JSON.stringify({ item: { title: 'G-warm', sections: [] } })));
ok(hid.status === 200 && hid.html.includes('noindex') && !hid.html.includes('<article class="psm-prerender">') && !hid.html.includes('rel="canonical"'), 'a hidden program is served by link, noindex, with no text');

// Every page says something of its own under its title.
const DESC = await import(pathToFileURL(TITLES_EDGE));
const said = new Map();
for (const p of TOOL_PAGES) {
  const d = DESC.pathDescription(p);
  ok(d && !said.has(d), `${p} has a description of its own`);
  said.set(d, p);
}
ok(shell.includes(`content="${DESC.HOME_DESCRIPTION}"`), "the landing page's is index.html's");
const toolHtml = (await visit('/primary/systems/oil')).html;
ok(toolHtml.includes(`<meta name="description" content="${R.esc(DESC.pathDescription('/primary/systems/oil'))}" />`) && (toolHtml.match(/<meta name="description"/g) || []).length === 1, 'and the server sends it, once');
const briefIndex = new Response(JSON.stringify({ briefs: [{ id: 'fam-vnav-inav', title: 'T-6B FAM Briefing Guide', aircraft: 'T-6B', unit: 'TW-4' }] }));
const brief = (await visit('/primary/briefs/fam-vnav-inav', briefIndex)).html;
ok(brief.includes('<title>T-6B FAM Briefing Guide (T-6B) | Pink Sheet Mafia</title>') && brief.includes('content="T-6B FAM Briefing Guide, TW-4: the T-6B brief'), 'a brief is named from the index');
const sylIndex = new Response(JSON.stringify({ syllabi: [{ id: 'echo', name: 'Echo Syllabus' }] }));
ok((await visit('/primary/discuss/s/echo', sylIndex)).html.includes('<title>Echo Syllabus Discussion Items | Pink Sheet Mafia</title>'), 'and another syllabus');

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
