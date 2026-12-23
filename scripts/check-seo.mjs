/** Verify the actual static HTML produced by the build; no browser or external calls. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const site = (process.env.SITE_URL || 'https://sodacodesave.github.io/llm-price-radar').replace(/\/$/, '');
const read = (file) => readFileSync(path.join(dist, file), 'utf8');
const sitemap = read('sitemap.xml');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
assert.ok(urls.includes(site + '/') && urls.includes(site + '/models/'));
assert.ok(urls.length > 2, 'expected model URLs');
assert.equal(new Set(urls).size, urls.length);
const home = read('index.html');
assert.match(home, /<main class="seo-fallback">/);
assert.match(home, /href="\.\/models\/"/);
assert.match(home, /href="\.\/model\//);
assert.equal(home.match(/seo-fallback:start/g)?.length, 1);
const directory = read('models/index.html');
const directoryLinks = [...directory.matchAll(/href="\.\.\/model\/([^"]+)\/"/g)].map((m) => site + '/model/' + m[1] + '/');
assert.equal(new Set(directoryLinks).size, directoryLinks.length);
assert.deepEqual(new Set(directoryLinks), new Set(urls.filter((u) => u.startsWith(site + '/model/'))));
for (const u of urls) {
  assert.ok(u.startsWith(site + '/') && !u.includes('#'));
  const file = u.slice(site.length + 1) + 'index.html';
  assert.ok(existsSync(path.join(dist, file)), file);
  const html = read(file);
  assert.ok(html.includes(`rel="canonical" href="${u}"`), `Missing canonical: ${u}`);
  assert.doesNotMatch(html, /<meta[^>]+name=["']robots["'][^>]+noindex/i);
  if (u.includes('/model/')) {
    assert.match(html, /<h1>[^<]+<\/h1>/);
    assert.ok(html.includes(site + '/models/'), `Missing catalog link: ${u}`);
    assert.match(html, /<table>/);
  }
}
console.log(`[seo] PASS ${urls.length} crawlable canonical pages, including ${directoryLinks.length} model links; homepage has textual fallback.`);
