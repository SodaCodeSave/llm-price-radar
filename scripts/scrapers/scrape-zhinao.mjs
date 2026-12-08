/**
 * 抓取 360 智脑开放平台模型广场的人民币刊例价。
 * 用法：node scripts/scrapers/scrape-zhinao.mjs
 * 输出：scripts/.cache/zhinao-models.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText } from '../lib/html-table.mjs';

const URL = 'https://ai.360.com/open/zh/models';
const CACHE = 'scripts/.cache/zhinao-models.json';
const MIN_MODELS = 10;

const html = await fetchText(URL, { timeout: 30000 });
const cards = html.split('<div class="rounded-xl border bg-card').slice(1);

/** 卡片里按标签取 "¥5 / 1M tokens" 或数字 */
function field(card, label) {
  const index = card.indexOf(`${label}<!-- -->`);
  if (index < 0) return null;
  const match = card.slice(index, index + 1200).match(/<span class="font-medium">([^<]*)<\/span>/);
  return match?.[1]?.trim() ?? null;
}

function tokenPrice(text) {
  if (!text || !/1M tokens/i.test(text)) return null;
  const value = text.match(/[\d,.]+/)?.[0];
  return value ? Number(value.replace(/,/g, '')) : null;
}

function number(text) {
  if (!text) return null;
  const value = text.match(/[\d,]+/)?.[0];
  return value ? Number(value.replace(/,/g, '')) : null;
}

const slug = (text) => String(text).replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();

const models = [];
for (const card of cards) {
  const id = card.match(/href="\/open\/zh\/models\/([^"]+)"/)?.[1];
  if (!id) continue;
  const [provider, ...rest] = id.split('/');
  const name = rest.join('/') || provider;
  const input = tokenPrice(field(card, '输入价格'));
  const output = tokenPrice(field(card, '输出价格'));
  if (input === null || output === null) continue;
  models.push({
    id: slug(id),
    name,
    modelId: id,
    provider,
    input,
    cachedInput: tokenPrice(field(card, '缓存读取价格')),
    cachedWrite: tokenPrice(field(card, '缓存写入价格')),
    output,
    contextLength: number(field(card, '上下文')),
    maxOutput: number(field(card, '最大输出')),
  });
}

if (models.length < MIN_MODELS) {
  throw new Error(`360 智脑模型广场只解析到 ${models.length} 个模型，低于预期 ${MIN_MODELS} 个`);
}

const ids = new Set(models.map((model) => model.id));
if (ids.size !== models.length) throw new Error('360 智脑模型 ID 存在冲突');

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(CACHE, `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, models }, null, 2)}\n`);
console.log(`[scrape] 360 智脑：${models.length} 个模型 -> ${CACHE}`);
