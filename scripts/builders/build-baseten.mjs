/**
 * 把 Baseten 官方美元价折算为元/百万 tokens，并合并进价格库。
 * 用法：node scripts/builders/build-baseten.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';
import { commonCategory, commonTags, originFromName, perMillion, usdNote } from '../lib/price-usd.mjs';

const CACHE = process.env.BASETEN_MODELS ?? 'scripts/.cache/baseten-models.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'baseten';
const PAGE_URL = 'https://www.baseten.co/pricing/';
const MIN_MODELS = 10;

const VENDOR = {
  id: VENDOR_ID,
  name: 'Baseten',
  shortName: 'BT',
  color: '#18B6A0',
  homepage: 'https://www.baseten.co',
  pricingUrl: PAGE_URL,
  keyHint: '...',
  note: '海外推理平台，Model APIs 按美元/百万 tokens 刊例计价；按固定汇率 1 USD = 7.2 CNY 折算。仅收录同时列出输入与输出单价的按量模型。',
  icon: 'Baseten',
  badge: '推理平台',
  region: 'overseas',
  docsUrl: 'https://docs.baseten.co/inference/overview',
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
    id: `baseten-${model.id}`,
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
    sourceUrl: PAGE_URL,
  });
}

if (models.length < MIN_MODELS) {
  console.error(`[build] Baseten 仅解析到 ${models.length} 个模型，未写入 ${TARGET}`);
  process.exit(1);
}

const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const exists = dataset.vendors.some((vendor) => vendor.id === VENDOR_ID);
if (!exists) dataset.vendors.push(VENDOR);
mergeVendorModels(dataset, VENDOR_ID, models, VENDOR_ID);
if (!exists) dataset.generatedAt = new Date().toISOString();
writeJsonIfChanged(TARGET, dataset, VENDOR_ID);
console.log(`[build] Baseten ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
