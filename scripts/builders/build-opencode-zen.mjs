/**
 * 把 OpenCode Zen 官方美元单价折算为元/百万 tokens，并合并进价格库。
 * 用法：node scripts/builders/build-opencode-zen.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.OPENCODE_ZEN_MODELS ?? 'scripts/.cache/opencode-zen-models.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'opencode-zen';
const USD_TO_CNY = 7.2;
const SOURCE_URL = 'https://opencode.ai/console/models';
const MIN_MODELS = 20;

/** 官方定价页的提供方映射到项目内品牌名 */
const BRAND_MAP = {
  'Z.ai': { origin: '智谱', icon: 'Zhipu' },
  DeepSeek: { origin: 'DeepSeek', icon: 'DeepSeek' },
  Anthropic: { origin: 'Anthropic', icon: 'Anthropic' },
  Google: { origin: 'Google', icon: 'Google' },
  OpenAI: { origin: 'OpenAI', icon: 'OpenAI' },
  'xAI': { origin: 'xAI', icon: 'XAI' },
  'Moonshot AI': { origin: 'Kimi', icon: 'Kimi' },
  MiniMax: { origin: 'MiniMax', icon: 'Minimax' },
  Mistral: { origin: 'Mistral', icon: 'Mistral' },
  Meta: { origin: 'Meta', icon: 'Meta' },
  Alibaba: { origin: '千问', icon: 'Qwen' },
};

const VENDOR = {
  id: VENDOR_ID,
  name: 'OpenCode Zen',
  shortName: 'Zen',
  color: '#F59E0B',
  homepage: 'https://opencode.ai',
  pricingUrl: SOURCE_URL,
  apiKeysUrl: 'https://opencode.ai/docs/console/api#personal-api-keys',
  keyHint: 'oc_sk_...',
  note: '原 OpenCode Zen 已更名为 Console Models；官方按美元/百万 tokens 刊例计价，此处按固定汇率 1 USD = 7.2 CNY 折算。精选模型按折后价收录，充值另收 4.6% + $0.31 手续费。',
  icon: 'OpenCode',
  badge: '聚合平台',
  region: 'overseas',
  apiBase: 'https://opencode.ai/inference/openai/v1',
  anthropicBase: 'https://opencode.ai/inference/anthropic/v1',
  compat: ['openai', 'anthropic', 'gemini'],
  authScheme: 'Authorization: Bearer（Console 个人 API Key）',
  docsUrl: 'https://opencode.ai/docs/console/models',
  sdk: ['openai', 'anthropic'],
  apiVerifiedAt: '2026-12-08',
  apiBaseNote: '模型 ID 在 OpenCode 配置里写作 opencode/<model-id>；文本模型可按原生协议调用，也能经其他协议由 Console 自动转换。',
};

/** 美元/百万 tokens 转人民币/百万 tokens */
function perMillion(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return null;
  return Number((Number(value) * USD_TO_CNY).toFixed(4));
}

const usdPrice = (value) => (value === null || value === undefined ? '未列出' : `$${Number(value.toPrecision(6))}/百万 tokens`);

function categoryOf(model) {
  if (model.meta?.type === 'embedding') return 'embedding';
  const caps = new Set(model.capabilities);
  if (caps.has('images')) return 'vision';
  if (caps.has('reasoning')) return 'reasoning';
  return 'chat';
}

function tagsOf(model) {
  const caps = new Set(model.capabilities);
  const tags = [];
  if (caps.has('reasoning')) tags.push('深度思考');
  if (caps.has('tools')) tags.push('Function Call');
  if (caps.has('images')) tags.push('视觉理解');
  if ((model.meta?.contextLength ?? 0) >= 1_000_000) tags.push('长上下文');
  return tags;
}

function noteOf(model) {
  const { input, output, cacheRead, cacheWrite } = model.prices;
  const parts = [
    `OpenCode Zen 官方价：输入 ${usdPrice(input.now)}、输出 ${usdPrice(output.now)}`,
  ];
  if (input.list !== null && output.list !== null) {
    parts.push(`，原价 ${usdPrice(input.list)} / ${usdPrice(output.list)}`);
  }
  parts.push(`，按 1 USD = ${USD_TO_CNY} CNY 折算为元/百万 tokens；实际计费以平台为准。`);
  if (cacheRead.now !== null) {
    parts.push(`缓存命中 ${usdPrice(cacheRead.now)}${cacheRead.list !== null ? `（原价 ${usdPrice(cacheRead.list)}）` : ''}。`);
  }
  if (cacheWrite.now !== null) parts.push(`缓存写入 ${usdPrice(cacheWrite.now)}。`);
  if (model.sale) parts.push(`页面标注「${model.sale}」，折扣可能调整。`);
  parts.push('充值另收 4.6% + $0.31 手续费，长上下文与批量调用按官方规则另计。');
  return parts.join('');
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const rows = Array.isArray(cache.models) ? cache.models : [];
const models = [];

for (const model of rows) {
  const input = perMillion(model.prices?.input?.now);
  const output = perMillion(model.prices?.output?.now);
  if (input === null || output === null) continue;

  const cachedInput = perMillion(model.prices?.cacheRead?.now);
  const brand = BRAND_MAP[model.provider] ?? {};
  models.push({
    id: `opencode-zen-${model.id}`,
    vendorId: VENDOR_ID,
    name: model.name,
    modelId: model.id,
    ...(brand.origin ? { originVendor: brand.origin } : {}),
    ...(brand.icon ? { iconBrand: brand.icon } : {}),
    ...(model.meta?.contextLength ? { contextLength: model.meta.contextLength } : {}),
    ...(model.meta?.maxOutput ? { maxOutput: model.meta.maxOutput } : {}),
    category: categoryOf(model),
    input,
    ...(cachedInput !== null ? { cachedInput } : {}),
    output,
    unit: 'per_1m_tokens',
    free: input === 0 && output === 0,
    tags: tagsOf(model),
    note: noteOf(model),
    sourceUrl: SOURCE_URL,
  });
}

if (models.length < MIN_MODELS) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 ${MIN_MODELS} 个，未写入 ${TARGET}`);
  process.exit(1);
}

const ids = new Set(models.map((model) => model.id));
if (ids.size !== models.length) {
  console.error('[build] OpenCode Zen 模型 ID 存在冲突，未写入数据');
  process.exit(1);
}

const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const vendorExists = dataset.vendors.some((vendor) => vendor.id === VENDOR_ID);
if (!vendorExists) dataset.vendors.push(VENDOR);
mergeVendorModels(dataset, VENDOR_ID, models, VENDOR_ID);
if (!vendorExists) dataset.generatedAt = new Date().toISOString();
writeJsonIfChanged(TARGET, dataset, VENDOR_ID);

console.log(`[build] OpenCode Zen ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
