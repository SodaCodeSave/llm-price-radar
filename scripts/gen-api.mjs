/**
 * 生成只读价格 API：public/api/pricing.json 与 public/api/meta.json。
 * 站点本身不发起请求，这两份文件是给外部集成方直接拉取的静态产物。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/api');

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

/** 输出稳定的 JSON，字段顺序固定便于做 diff */
function stable(value) {
  return `${JSON.stringify(value, null, 0)}\n`;
}

const dataset = await readJson(resolve(root, 'src/data/pricing.json'));
const leaderboard = await readJson(resolve(root, 'src/data/aa-leaderboard.json')).catch(() => null);

const vendors = dataset.vendors.map((vendor) => ({
  id: vendor.id,
  name: vendor.name,
  shortName: vendor.shortName,
  badge: vendor.badge ?? null,
  region: vendor.region ?? null,
  homepage: vendor.homepage,
  pricingUrl: vendor.pricingUrl,
}));

const models = dataset.models.map((model) => ({
  id: model.id,
  vendorId: model.vendorId,
  name: model.name,
  modelId: model.modelId,
  aliases: model.aliases ?? [],
  category: model.category ?? null,
  contextLength: model.contextLength ?? null,
  maxOutput: model.maxOutput ?? null,
  input: model.input,
  cachedInput: model.cachedInput ?? null,
  output: model.output,
  unit: model.unit ?? 'per_1m_tokens',
  free: Boolean(model.free),
  tiers: model.tiers ?? [],
  tags: model.tags ?? [],
  sourceUrl: model.sourceUrl ?? null,
  updatedAt: model.updatedAt,
}));

const payload = {
  schemaVersion: dataset.schemaVersion,
  currency: dataset.currency ?? 'CNY',
  generatedAt: dataset.generatedAt,
  vendors,
  models,
};

const meta = {
  name: 'LLM Price Radar 只读 API',
  generatedAt: dataset.generatedAt,
  schemaVersion: dataset.schemaVersion,
  currency: dataset.currency ?? 'CNY',
  counts: {
    vendors: vendors.length,
    models: models.length,
    withCachePrice: models.filter((model) => model.cachedInput !== null).length,
    withTiers: models.filter((model) => model.tiers.length > 0).length,
  },
  leaderboard: leaderboard
    ? { fetchedAt: leaderboard.fetchedAt, source: leaderboard.source, models: leaderboard.models.length }
    : null,
  files: {
    pricing: 'pricing.json',
    meta: 'meta.json',
  },
  notes: [
    '价格为各平台官方公示价，单位为元 / 百万 tokens（unit 指明原始计价单位）。',
    'tiers 为峰谷或长度分档，condition 是官方条件原文。',
    '免费额度条目 free 为 true，不代表持续可用。',
  ],
};

await mkdir(outDir, { recursive: true });
await writeFile(resolve(outDir, 'pricing.json'), stable(payload));
await writeFile(resolve(outDir, 'meta.json'), stable(meta));
console.log(`[api] ${models.length} 个模型 / ${vendors.length} 家平台 → public/api`);
