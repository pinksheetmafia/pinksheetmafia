// IndexNow (indexnow.org): tells Bing, and the other engines that share what it is told, that a
// page has changed, so it is fetched again now rather than on the next crawl. The key is public
// by design: public/02368c884a084d762475ce4a5d9f5148.txt on the site proves the site sent it.
//
// Only the function in AWS sends (AWS_LAMBDA_FUNCTION_NAME is set there): the dev server and the
// tests run this code too, and must never announce localhost or a fake page. A failure is logged
// and forgotten, since a save must never fail because a search engine did not answer.

export const INDEXNOW_KEY = '02368c884a084d762475ce4a5d9f5148';
const HOST = 'pinksheetmafia.com';
const ENDPOINT = 'https://api.indexnow.org/indexnow';

// The request announce would send, for the tests.
export function indexNowBody(urls) {
  const urlList = [...new Set(urls.filter(Boolean))].filter((u) => u.startsWith(`https://${HOST}/`)).slice(0, 10000);
  if (!urlList.length) return null;
  return { host: HOST, key: INDEXNOW_KEY, keyLocation: `https://${HOST}/${INDEXNOW_KEY}.txt`, urlList };
}

export async function announce(urls) {
  const body = indexNowBody(urls);
  if (!body || !process.env.AWS_LAMBDA_FUNCTION_NAME) return;
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok && res.status !== 202) console.log(`indexnow: ${res.status} for ${body.urlList.length} urls`);
  } catch (error) {
    console.log(`indexnow: ${error.message}`);
  }
}
