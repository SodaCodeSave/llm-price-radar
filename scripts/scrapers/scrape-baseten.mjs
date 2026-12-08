/**
 * 抓取 Baseten 官方 Model APIs 按量价目表。
 * 用法：node scripts/scrapers/scrape-baseten.mjs
 * 输出：scripts/.cache/baseten-models.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, stripTags } from '../lib/html-table.mjs';

const URL = 'https://www.baseten.co/pricing/';
const CACHE = 'scripts/.cache/baseten-models.json';
const MIN_MODELS = 10;

const html = await fetchText(URL, { timeout: 30000 });
const blocks = html.split('<div role="row"').slice(1);

/** 价格形如 "$1.25"，"-" 表示未列出 */
const price = (text) => {
  const value = String(text).trim();
  return /^\$[\d.,]+$/.test(value) ? Number(value.replace(/[$,]/g, '')) : null;
};

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const models = [];
for (const block of blocks) {
  const chunk = block.split('<div role="row"')[0];
  const rawName = chunk.match(/_nameCell"[^>]*>[\s\S]*?<\/span>\s*<span>([^<]+)<\/span>/)?.[1];
  const cells = [...chunk.matchAll(/<div role="cell"[^>]*>([\s\S]*?)<\/div>/g)].map((match) =>
    stripTags(match[1]).replace(/^(Input|Cache input|Output)\s*/, '').trim(),
  );
  if (!rawName || cells.length < 3) continue;
  const name = rawName.trim();
  const input = price(cells[0]);
  const output = price(cells[2]);
  if (input === null || output === null) continue;
  models.push({
    id: slug(name),
    name,
    input,
    cachedInput: price(cells[1]),
    output,
  });
}

if (models.length < MIN_MODELS) {
  throw new Error(`Baseten 价目表只解析到 ${models.length} 个模型，低于预期 ${MIN_MODELS} 个`);
}

const ids = new Set(models.map((model) => model.id));
if (ids.size !== models.length) throw new Error('Baseten 模型 ID 存在冲突');

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(CACHE, `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, models }, null, 2)}\n`);
console.log(`[scrape] Baseten：${models.length} 个模型 -> ${CACHE}`);
