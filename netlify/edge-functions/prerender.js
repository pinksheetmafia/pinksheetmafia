// Netlify Edge Function: every page served with its own title (lib/pageTitles.js), and a
// discussion item or event page served with its own title,
// description, link-preview tags and text, read from the public mirror (see lib/render.js).
// Every other page names its canonical address, and one that does not exist answers 404, with the
// app still in it, so search engines neither file copies nor keep empty pages (toolPage).
// Anything it cannot read is passed through as the plain app, so a mirror hiccup costs a
// crawler a page's text and never costs a student the page.
import {
  SITE, routeOf, itemUrl, syllabusUrl, renderItem, renderEvent, inject, injectTitle, injectAddress,
  canonicalPath, toolPage, hiddenBase, namedPage, describeNamed, MIRROR,
} from './lib/render.js';
import { pathTitle, fullTitle, pathDescription } from './lib/pageTitles.js';

// The record, or null if there is none (S3 answers 403 for a key it does not hold). Any other
// failure throws, so a mirror outage never reads as a page that does not exist.
async function json(url) {
  const res = await fetch(url);
  if (res.ok) return res.json();
  if (res.status === 403 || res.status === 404) return null;
  throw new Error(`mirror answered ${res.status}`);
}

export default async function prerender(request, context) {
  // Not the feedback form, which is posted to /. Returning nothing passes the request on. (Netlify's
  // own `method` setting refuses HEAD and fails the build.)
  if (!['GET', 'HEAD'].includes(request.method)) return undefined;
  const url = new URL(request.url);
  const route = routeOf(url.pathname);
  const response = await context.next();
  // A redirect or a "not modified" has no page to write in.
  if (response.status !== 200 || !(response.headers.get('content-type') || '').includes('text/html')) return response;
  const shell = await response.text();
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  const title = pathTitle(url.pathname);
  let html = shell;
  let { status } = response;
  if (hiddenBase(url.pathname)) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    html = injectAddress(title ? injectTitle(shell, fullTitle(title), pathDescription(url.pathname)) : shell, { noindex: true });
    return new Response(html, { status, headers });
  }
  try {
    let page = null;
    if (!route) {
      const at = toolPage(url.pathname);
      // A brief or another syllabus takes its own name, if the index has it.
      const named = namedPage(url.pathname);
      const index = named ? await json(`${MIRROR}/${named.kind === 'brief' ? 'briefs' : 'syllabi'}/index.json`).catch(() => null) : null;
      const own = named && describeNamed(named, index);
      const shown = own ? injectTitle(shell, fullTitle(own.title), own.description)
        : (title ? injectTitle(shell, fullTitle(title), pathDescription(url.pathname)) : shell);
      html = injectAddress(shown, at);
      if (at.missing) status = 404;
    } else if (route.kind === 'item') {
      const record = await json(itemUrl(route));
      if (record) page = renderItem(record, route);
    } else {
      const record = await json(syllabusUrl(route));
      if (record) page = renderEvent(record, route);
    }
    if (route && !page) {
      html = injectAddress(injectTitle(shell, fullTitle(title), pathDescription(url.pathname)), { missing: true });
      status = 404;
    }
    if (page) html = inject(shell, { ...page, url: `${SITE}${canonicalPath(route, url.pathname)}` });
  } catch (error) {
    console.log(`prerender ${url.pathname}: ${error.message}`);
  }
  return new Response(html, { status, headers });
}

export const config = {
  path: ['/', '/primary/*', '/nife/*', '/t44c/*', '/t54a/*', '/th73a/*', '/t45c/*'],
};
