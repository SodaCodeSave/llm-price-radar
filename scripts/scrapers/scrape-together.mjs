/**
 * 抓取 Together AI 官方 Serverless Inference 价目表。
 * 用法：node scripts/scrapers/scrape-together.mjs
 * 输出：scripts/.cache/together-models.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, parseTables } from '../lib/html-table.mjs';

const URL = 'https://www.together.ai/pricing';
const CACHE = 'scripts/.cache/together-models.json';
const MIN_MODELS = 20;

const html = await fetchText(URL, { timeout: 30000 });
const rows = parseTables(html)[0]?.rows ?? [];

/** 价格单元格形如 "$1.40 $0.26 (cached)"，第二个数为缓存命中价 */
function parseCell(text) {
  const prices = [...String(text).matchAll(/\$[\d.,]+/g)].map((match) => Number(match[0].replace(/[$,]/g, '')));
  const free = /free/i.test(String(text));
  return {
    price: prices[0] ?? (free ? 0 : null),
    cached: prices[1] ?? null,
  };
}

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const links = new Map(
  [...html.matchAll(/<a href="(\/models\/[^"]+)"[\s\S]*?<p[^>]*>([^<]+)<\/p>/g)].map((match) => [
    match[2].trim(),
    match[1].replace('/models/', ''),
  ]),
);

const models = [];
for (const [name, inputCell, outputCell] of rows) {
  const input = parseCell(inputCell);
  const output = parseCell(outputCell);
  if (!name || input.price === null || output.price === null) continue;
  models.push({
    id: links.get(name) ?? slug(name),
    name,
    input: input.price,
    cachedInput: input.cached,
    output: output.price,
  });
}

if (models.length < MIN_MODELS) {
  throw new Error(`Together AI 价目表只解析到 ${models.length} 个模型，低于预期 ${MIN_MODELS} 个`);
}

const ids = new Set(models.map((model) => model.id));
if (ids.size !== models.length) throw new Error('Together AI 模型 ID 存在冲突');

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(CACHE, `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, models }, null, 2)}\n`);
console.log(`[scrape] Together AI：${models.length} 个模型 -> ${CACHE}`);
