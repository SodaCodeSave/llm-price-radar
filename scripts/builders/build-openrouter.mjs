/**
 * 把 OpenRouter 官方美元单价折算为元/百万 tokens，并合并进价格库。
 * 用法：node scripts/builders/build-openrouter.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.OPENROUTER_MODELS ?? 'scripts/.cache/openrouter-models.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'openrouter';
const USD_TO_CNY = 7.2;
const SOURCE_URL = 'https://openrouter.ai/models';
const MIN_MODELS = 200;

/** LobeHub 图标名：与 OpenRouter 模型前缀对应，未列出时用渠道图标 */
const BRAND_MAP = {
  openai: 'OpenAI',
  google: 'Google',
  deepseek: 'DeepSeek',
  qwen: 'Qwen',
  'z-ai': 'Zhipu',
  zai: 'Zhipu',
  minimax: 'Minimax',
  moonshotai: 'Kimi',
  anthropic: 'Anthropic',
  meta: 'Meta',
  mistralai: 'Mistral',
  'x-ai': 'XAI',
  amazon: 'Aws',
  nvidia: 'Nvidia',
  cohere: 'Cohere',
  perplexity: 'Perplexity',
  bytedance: 'ByteDance',
  tencent: 'Hunyuan',
  stepfun: 'Stepfun',
};

const VENDOR = {
  id: VENDOR_ID,
  name: 'OpenRouter',
  shortName: 'OR',
  color: '#8C6DF0',
  homepage: 'https://openrouter.ai',
  pricingUrl: SOURCE_URL,
  apiKeysUrl: 'https://openrouter.ai/keys',
  keyHint: 'sk-or-...',
  note: '海外模型聚合平台，一个 Key 可调用多家原厂模型；官方按美元/token 刊例计价，此处按固定汇率 1 USD = 7.2 CNY 折算。',
  icon: 'OpenRouter',
  badge: '聚合平台',
  region: 'overseas',
};

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** 美元/token 转人民币/百万 tokens */
function perMillion(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return Number((num * 1_000_000 * USD_TO_CNY).toFixed(4));
}

/** 美元原价的展示文本，按每百万 tokens 计 */
const usdPrice = (value) => `$${Number((Number(value) * 1_000_000).toPrecision(6))}/百万 tokens`;

function splitName(raw) {
  const index = String(raw).indexOf(':');
  if (index <= 0) return { name: String(raw).trim(), vendor: '' };
  return {
    name: raw.slice(index + 1).trim(),
    vendor: raw.slice(0, index).trim(),
  };
}

function detectCategory(model, name) {
  const text = `${name} ${model.id}`;
  const input = model.architecture?.input_modalities ?? [];
  const output = model.architecture?.output_modalities ?? [];
  if (/embedding|rerank|bge-|gte-/i.test(text)) return 'embedding';
  if (output.some((item) => /image|video|audio/.test(item))) return 'multimodal';
  if (input.includes('image') || input.includes('video')) return 'vision';
  if (model.supported_parameters?.includes('reasoning') || model.architecture?.reasoning) return 'reasoning';
  if (/coder|code|devstral/i.test(text)) return 'code';
  return 'chat';
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const models = [];

for (const model of cache.models ?? []) {
  const input = perMillion(model.pricing?.prompt);
  const output = perMillion(model.pricing?.completion);
  if (input === null || output === null) continue;

  const { name, vendor } = splitName(model.name);
  if (!name) continue;

  const cachedInput = perMillion(model.pricing?.input_cache_read);
  const contextLength = Number(model.context_length) || null;
  const maxOutput = Number(model.top_provider?.max_completion_tokens) || null;
  const category = detectCategory(model, name);
  const tags = [];
  if (model.is_open_weight) tags.push('开源权重');
  if (model.supported_parameters?.includes('reasoning') || model.architecture?.reasoning) tags.push('深度思考');
  if (category === 'multimodal') tags.push('多模态');
  if (category === 'vision') tags.push('视觉理解');
  if (model.supported_parameters?.includes('tools')) tags.push('Function Call');
  if (contextLength >= 1_000_000) tags.push('长上下文');

  const noteParts = [
    `OpenRouter 官方刊例价：输入 ${usdPrice(model.pricing.prompt)}、输出 ${usdPrice(model.pricing.completion)}，按 1 USD = ${USD_TO_CNY} CNY 折算为元/百万 tokens；实际计费以平台为准。`,
  ];
  if (cachedInput !== null) {
    noteParts.push(`缓存命中原价 ${usdPrice(model.pricing.input_cache_read)}。`);
  }
  noteParts.push('图片、音频、缓存写入与联网搜索等附加服务按量另计。');

  const brandKey = BRAND_MAP[vendor.toLowerCase()];

  models.push({
    id: `openrouter-${slug(model.id)}`,
    vendorId: VENDOR_ID,
    name,
    modelId: model.id,
    ...(vendor ? { originVendor: vendor } : {}),
    ...(brandKey ? { iconBrand: brandKey } : {}),
    contextLength,
    maxOutput,
    category,
    input,
    ...(cachedInput !== null ? { cachedInput } : {}),
    output,
    unit: 'per_1m_tokens',
    ...(input === 0 && output === 0 ? { free: true } : {}),
    ...(tags.length ? { tags: [...new Set(tags)] } : {}),
    note: noteParts.join(''),
    sourceUrl: `https://openrouter.ai/${model.id}`,
  });
}

if (models.length < MIN_MODELS) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 ${MIN_MODELS} 个，未写入 ${TARGET}`);
  process.exit(1);
}

const ids = new Set(models.map((model) => model.id));
if (ids.size !== models.length) {
  console.error('[build] OpenRouter 模型 ID 存在冲突，未写入数据');
  process.exit(1);
}

const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const vendorExists = dataset.vendors.some((vendor) => vendor.id === VENDOR_ID);
if (!vendorExists) dataset.vendors.push(VENDOR);
mergeVendorModels(dataset, VENDOR_ID, models, VENDOR_ID);
if (!vendorExists) dataset.generatedAt = new Date().toISOString();
writeJsonIfChanged(TARGET, dataset, VENDOR_ID);

console.log(`[build] OpenRouter ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
