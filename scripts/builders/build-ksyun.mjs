/**
 * 把金山云星流模型服务的人民币价合并进价格库。
 * 用法：node scripts/builders/build-ksyun.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';
import { commonCategory, commonTags } from '../lib/price-usd.mjs';

const CACHE = process.env.KSYUN_MODELS ?? 'scripts/.cache/ksyun-models.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'ksyun';
const PAGE_URL = 'https://docs.ksyun.com/documents/45801';
const MIN_MODELS = 20;

const VENDOR = {
  id: VENDOR_ID,
  name: '金山云星流',
  shortName: '金山云',
  color: '#00A0E9',
  homepage: 'https://www.ksyun.com',
  pricingUrl: PAGE_URL,
  keyHint: '...',
  note: '金山云星流模型服务，按 Token 后付费；官方价按元/百万 tokens 公示，命中缓存输入与批量推理单独计价。每个文本模型赠送 100 万 Tokens 免费额度。',
  icon: 'Unbranded',
  badge: '聚合平台',
  region: 'domestic',
  docsUrl: PAGE_URL,
};

const ORIGIN = {
  Minimax: 'MiniMax',
  Qwen: '千问',
  ZhipuAI: '智谱',
  DeepSeek: 'DeepSeek',
  '月之暗面': 'Kimi',
  Xiaomi: '小米',
  豆包: '豆包',
  腾讯: '腾讯混元',
};

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const grouped = new Map();
for (const row of cache.models ?? []) {
  if (!grouped.has(row.id)) grouped.set(row.id, []);
  grouped.get(row.id).push(row);
}

const models = [];
for (const [id, rows] of grouped) {
  const base = rows[0];
  const tiers = rows.slice(1).filter((row) => row.condition).map((row) => ({
    condition: row.condition,
    input: row.input,
    cachedInput: row.cachedInput,
    output: row.output,
  }));
  const extra = [];
  if (base.batchInput !== null) extra.push(`批量推理输入 ¥${base.batchInput}、输出 ¥${base.batchOutput ?? '未列出'}/百万 tokens。`);
  if (base.explicitCacheInput !== null) extra.push(`命中显式缓存输入 ¥${base.explicitCacheInput}/百万 tokens。`);
  if (base.cacheWrite5m !== null) extra.push(`5min 写入缓存 ¥${base.cacheWrite5m}/百万 tokens。`);
  if (base.cacheWrite1h !== null) extra.push(`1h 写入缓存 ¥${base.cacheWrite1h}/百万 tokens。`);
  models.push({
    id: `ksyun-${id}`,
    vendorId: VENDOR_ID,
    name: base.name,
    modelId: base.modelId,
    originVendor: ORIGIN[base.provider] ?? base.provider,
    ...(base.contextLength ? { contextLength: base.contextLength } : {}),
    category: commonCategory(base.name),
    input: base.input,
    ...(base.cachedInput !== null ? { cachedInput: base.cachedInput } : {}),
    output: base.output,
    unit: 'per_1m_tokens',
    free: base.input === 0 && base.output === 0,
    ...(tiers.length ? { tiers } : {}),
    tags: commonTags(base.name, base.contextLength),
    note: `金山云官方价：输入 ¥${base.input}、输出 ¥${base.output}/百万 tokens${base.cachedInput !== null ? `，命中缓存输入 ¥${base.cachedInput}/百万 tokens` : ''}；实际计费以平台为准。${extra.join('')}`,
    sourceUrl: PAGE_URL,
  });
}

if (models.length < MIN_MODELS) {
  console.error(`[build] 金山云仅解析到 ${models.length} 个模型，未写入 ${TARGET}`);
  process.exit(1);
}

const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const exists = dataset.vendors.some((vendor) => vendor.id === VENDOR_ID);
if (!exists) dataset.vendors.push(VENDOR);
mergeVendorModels(dataset, VENDOR_ID, models, VENDOR_ID);
if (!exists) dataset.generatedAt = new Date().toISOString();
writeJsonIfChanged(TARGET, dataset, VENDOR_ID);
console.log(`[build] 金山云 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
