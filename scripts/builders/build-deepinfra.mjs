/**
 * 把 DeepInfra 官方美元价折算为元/百万 tokens，并合并进价格库。
 * 用法：node scripts/builders/build-deepinfra.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';
import { commonCategory, commonTags, originFromName, perMillion, usdNote } from '../lib/price-usd.mjs';

const CACHE = process.env.DEEPINFRA_MODELS ?? 'scripts/.cache/deepinfra-models.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'deepinfra';
const PAGE_URL = 'https://deepinfra.com/models';
const MIN_MODELS = 50;

const VENDOR = {
  id: VENDOR_ID,
  name: 'DeepInfra',
  shortName: 'DF',
  color: '#FF4D6D',
  homepage: 'https://deepinfra.com',
  pricingUrl: 'https://deepinfra.com/pricing',
  keyHint: '...',
  note: '海外推理平台，官方 API 按美元/百万 tokens 计价；按固定汇率 1 USD = 7.2 CNY 折算。仅收录公开可调用的文本生成模型，已跳过下线与私有模型。',
  icon: 'DeepInfra',
  badge: '推理平台',
  region: 'overseas',
  apiBase: 'https://api.deepinfra.com/v1/openai',
  compat: ['openai'],
  authScheme: 'Authorization: Bearer（API Key）',
  docsUrl: 'https://deepinfra.com/docs',
  sdk: ['openai'],
  apiVerifiedAt: '2026-12-08',
  apiBaseNote: '模型 ID 保留原厂前缀，如 deepseek-ai/DeepSeek-V4；Standard / Priority / Flex 服务档位价格不同，此处按标准档收录。',
};

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const models = [];
for (const model of cache.models ?? []) {
  const input = perMillion(model.input);
  const output = perMillion(model.output);
  if (input === null || output === null) continue;
  const cachedInputUsd = model.cachedRatio ? Number((model.input * model.cachedRatio).toPrecision(6)) : null;
  const cachedInput = perMillion(cachedInputUsd);
  const origin = originFromName(model.name) ?? originFromName(model.provider);
  const extra = [];
  if (model.discount) extra.push(`官方页面标注折扣：${JSON.stringify(model.discount)}，折扣可能调整。`);
  if (model.cachedRatio) extra.push(`缓存命中为输入价的 ${model.cachedRatio} 倍。`);
  models.push({
    id: `deepinfra-${model.id}`,
    vendorId: VENDOR_ID,
    name: model.name,
    modelId: model.modelId,
    ...(origin ? { originVendor: origin } : {}),
    ...(model.contextLength ? { contextLength: model.contextLength } : {}),
    category: commonCategory(`${model.name} ${(model.tags ?? []).join(' ')}`),
    input,
    ...(cachedInput !== null ? { cachedInput } : {}),
    output,
    unit: 'per_1m_tokens',
    free: input === 0 && output === 0,
    tags: commonTags(`${model.name} ${(model.tags ?? []).join(' ')}`, model.contextLength),
    note: usdNote({
      input: model.input,
      output: model.output,
      cachedInput: cachedInputUsd,
      extra,
    }),
    sourceUrl: `${PAGE_URL}/${model.modelId}`,
  });
}

if (models.length < MIN_MODELS) {
  console.error(`[build] DeepInfra 仅解析到 ${models.length} 个模型，未写入 ${TARGET}`);
  process.exit(1);
}

const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const exists = dataset.vendors.some((vendor) => vendor.id === VENDOR_ID);
if (!exists) dataset.vendors.push(VENDOR);
mergeVendorModels(dataset, VENDOR_ID, models, VENDOR_ID);
if (!exists) dataset.generatedAt = new Date().toISOString();
writeJsonIfChanged(TARGET, dataset, VENDOR_ID);
console.log(`[build] DeepInfra ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
