/**
 * 把 Together AI 官方美元价折算为元/百万 tokens，并合并进价格库。
 * 用法：node scripts/builders/build-together.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';
import { commonCategory, commonTags, originFromName, perMillion, usdNote } from '../lib/price-usd.mjs';

const CACHE = process.env.TOGETHER_MODELS ?? 'scripts/.cache/together-models.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'together';
const PAGE_URL = 'https://www.together.ai/pricing';
const MIN_MODELS = 20;

const VENDOR = {
  id: VENDOR_ID,
  name: 'Together AI',
  shortName: 'Together',
  color: '#0F62FE',
  homepage: 'https://www.together.ai',
  pricingUrl: PAGE_URL,
  apiKeysUrl: 'https://api.together.ai/settings/api-keys',
  keyHint: '...',
  note: '海外推理平台，官方按美元/百万 tokens 刊例计价；按固定汇率 1 USD = 7.2 CNY 折算。收录标准 Serverless 文本模型，地区锁定与 Fast 档单独计价。',
  icon: 'Together',
  badge: '推理平台',
  region: 'overseas',
  apiBase: 'https://api.together.xyz/v1',
  compat: ['openai'],
  authScheme: 'Authorization: Bearer（API Key）',
  docsUrl: 'https://docs.together.ai/docs/quickstart',
  sdk: ['openai', 'together'],
  apiVerifiedAt: '2026-12-08',
  apiBaseNote: 'Chat Completions 接口与 OpenAI 兼容，模型 ID 直接用价目表名称对应的 slug。',
};

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const models = [];
for (const model of cache.models ?? []) {
  const input = perMillion(model.input);
  const output = perMillion(model.output);
  if (input === null || output === null) continue;
  const cachedInput = perMillion(model.cachedInput);
  const origin = originFromName(model.name);
  models.push({
    id: `together-${model.id}`,
    vendorId: VENDOR_ID,
    name: model.name,
    modelId: model.id,
    ...(origin ? { originVendor: origin } : {}),
    category: commonCategory(model.name),
    input,
    ...(cachedInput !== null ? { cachedInput } : {}),
    output,
    unit: 'per_1m_tokens',
    free: input === 0 && output === 0,
    tags: commonTags(model.name, null),
    note: usdNote({ input: model.input, output: model.output, cachedInput: model.cachedInput }),
    sourceUrl: `${PAGE_URL}#serverless-inference`,
  });
}

if (models.length < MIN_MODELS) {
  console.error(`[build] Together AI 仅解析到 ${models.length} 个模型，未写入 ${TARGET}`);
  process.exit(1);
}

const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const exists = dataset.vendors.some((vendor) => vendor.id === VENDOR_ID);
if (!exists) dataset.vendors.push(VENDOR);
mergeVendorModels(dataset, VENDOR_ID, models, VENDOR_ID);
if (!exists) dataset.generatedAt = new Date().toISOString();
writeJsonIfChanged(TARGET, dataset, VENDOR_ID);
console.log(`[build] Together AI ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
