/**
 * 抓取 OpenCode Zen 官方精选模型价目表，并补充公开模型元数据。
 * 用法：node scripts/scrapers/scrape-opencode-zen.mjs
 * 输出：scripts/.cache/opencode-zen-models.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, stripTags } from '../lib/html-table.mjs';

const PAGE_URL = 'https://opencode.ai/console/models';
const API_URL = 'https://opencode.ai/inference/v1/models';
const CACHE = 'scripts/.cache/opencode-zen-models.json';
const MIN_MODELS = 20;

const clean = (html) => stripTags(html).replace(/^List price\s*/, '').trim();

/** 解析基金价与折后价，未列出时返回 null */
function parsePrice(cell) {
  if (!cell) return { now: null, list: null };
  const listMatch = cell.match(/<s\b[^>]*>([\s\S]*?)<\/s>/i);
  const listText = listMatch ? clean(listMatch[1]) : '';
  const current = clean(cell.replace(/<s\b[^>]*>[\s\S]*?<\/s>/gi, ' '));
  const toNumber = (text) => (/^\$[\d.,]+$/.test(text) ? Number(text.replace(/[$,]/g, '')) : null);
  return { now: toNumber(current), list: toNumber(listText) };
}

function parseRow(attrs, body) {
  const id = attrs.match(/data-model="([^"]+)"/)?.[1] ?? '';
  const name = clean(body.match(/data-layer="model-name"[^>]*title="([^"]+)"/)?.[1] ?? '');
  const sale = clean(body.match(/data-layer="sale-tag"[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? '');
  const cell = (type) =>
    body.match(new RegExp(`<td[^>]*data-price-type="${type}"[^>]*>([\\s\\S]*?)<\\/td>`, 'i'))?.[1] ?? null;
  return {
    id,
    name,
    provider: attrs.match(/data-provider="([^"]+)"/)?.[1] ?? '',
    ...(sale ? { sale } : {}),
    capabilities: [...body.matchAll(/data-capability="([^"]+)"/g)].map((match) => match[1]),
    prices: {
      input: parsePrice(cell('input')),
      output: parsePrice(cell('output')),
      cacheRead: parsePrice(cell('cache-read')),
      cacheWrite: parsePrice(cell('cache-write')),
    },
  };
}

const html = await fetchText(PAGE_URL, { timeout: 30000 });
const rows = [...html.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)]
  .filter((match) => /data-layer="model-row"/.test(match[1]))
  .map((match) => parseRow(match[1], match[2]))
  .filter((row) => row.id && row.name && row.prices.input.now !== null && row.prices.output.now !== null);

if (rows.length < MIN_MODELS) {
  throw new Error(`OpenCode Zen 价目表只解析到 ${rows.length} 个模型，低于预期 ${MIN_MODELS} 个`);
}

let apiModels = [];
try {
  const payload = JSON.parse(await fetchText(API_URL, { timeout: 30000 }));
  apiModels = Array.isArray(payload.data) ? payload.data : [];
} catch (error) {
  console.warn(`[scrape] OpenCode 模型元数据抓取失败，本次仅保存价目表：${error.message}`);
}

const apiById = new Map(apiModels.map((model) => [model.id, model]));
const models = rows.map((row) => {
  const meta = apiById.get(row.id);
  if (!meta) return { ...row, meta: null };
  return {
    ...row,
    meta: {
      contextLength: Number(meta.limit?.context) || null,
      maxOutput: Number(meta.limit?.output) || null,
      family: meta.family ?? null,
      type: meta.type ?? null,
      canonicalId: meta.canonical_id ?? null,
    },
  };
});

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  CACHE,
  `${JSON.stringify(
    { fetchedAt: new Date().toISOString(), sourceUrl: PAGE_URL, apiUrl: API_URL, models },
    null,
    2,
  )}\n`,
);

console.log(`[scrape] OpenCode Zen：${models.length} 个模型 -> ${CACHE}（元数据命中 ${rows.filter((row) => apiById.has(row.id)).length} 个）`);
