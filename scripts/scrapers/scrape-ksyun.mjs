/**
 * 抓取金山云星流模型服务官方文本模型按量价格。
 * 用法：node scripts/scrapers/scrape-ksyun.mjs
 * 输出：scripts/.cache/ksyun-models.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, parseTables } from '../lib/html-table.mjs';

const URL = 'https://docs.ksyun.com/documents/45801';
const CACHE = 'scripts/.cache/ksyun-models.json';
const MIN_MODELS = 20;

const html = await fetchText(URL, { timeout: 30000 });
const rows = parseTables(html)[0]?.rows.slice(1) ?? [];

/** 价格单元格里的第一个元值，兼容 "0.2元，音频:3元" */
function yuan(text) {
  const match = String(text ?? '').match(/([\d.]+)\s*元/);
  return match ? Number(match[1]) : null;
}

function context(text) {
  const match = String(text ?? '').match(/([\d.]+)\s*([kKmM])/);
  if (!match) return null;
  return Number(match[1]) * (match[2].toLowerCase() === 'm' ? 1_000_000 : 1_000);
}

const slug = (text) => String(text).replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();

const models = [];
let lastProvider = '';
let lastContext = null;
for (const row of rows) {
  if (row[0]) lastProvider = row[0];
  if (row[3]) lastContext = context(row[3]);
  const name = row[1];
  const input = yuan(row[4]);
  const output = yuan(row[8]);
  if (!name || input === null || output === null) continue;
  const tier = row[2] && row[2] !== '—' && row[2] !== '-' ? row[2] : '';
  models.push({
    id: slug(name),
    name,
    modelId: name,
    provider: lastProvider,
    condition: tier,
    input,
    cachedInput: yuan(row[6]),
    explicitCacheInput: yuan(row[7]),
    output,
    contextLength: lastContext,
    batchInput: yuan(row[5]),
    batchOutput: yuan(row[9]),
    cacheWrite5m: yuan(row[10]),
    cacheWrite1h: yuan(row[11]),
  });
}

if (models.length < MIN_MODELS) {
  throw new Error(`金山云价目表只解析到 ${models.length} 个模型，低于预期 ${MIN_MODELS} 个`);
}

const ids = new Set(models.map((model) => `${model.id}:${model.condition}`));
if (ids.size !== models.length) throw new Error('金山云模型档位存在冲突');

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(CACHE, `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, models }, null, 2)}\n`);
console.log(`[scrape] 金山云：${models.length} 个档位 -> ${CACHE}`);
