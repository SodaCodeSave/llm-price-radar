/**
 * 把七牛云模型广场的 JSON 价格合并进 src/data/pricing.json。
 * 价格按「元 / 千 tokens」公示，这里统一折算成元/百万 tokens；
 * 峰谷价以正常时段为基准、闲时进 tiers，批量推理与长度分档也进 tiers。
 *
 * 用法：node scripts/builders/build-qiniu.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.QINIU_MODELS ?? 'scripts/.cache/qiniu-models.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'qiniu';
const SOURCE_URL = 'https://www.qiniu.com/ai/models';

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** 七牛云 issuer -> 展示用原厂名与图标名 */
const ISSUER_MAP = {
  DeepSeek: ['DeepSeek', 'DeepSeek'],
  zAI: ['智谱', 'Zhipu'],
  Aliyun: ['通义千问', 'Qwen'],
  MiniMax: ['MiniMax', 'Minimax'],
  'Moonshot-Kimi': ['月之暗面', 'Moonshot'],
  ByteDance: ['字节跳动', 'ByteDance'],
  SenseTime: ['商汤', 'SenseNova'],
  Stepfun: ['阶跃星辰', 'Stepfun'],
  Tencent: ['腾讯混元', 'Hunyuan'],
  Xiaomi: ['小米', 'XiaomiMiMo'],
  Meituan: ['美团', 'LongCat'],
};

/** 单价统一折算到元/百万 tokens，非 token 计量返回 null */
function perMillion(detail) {
  if (!detail) return null;
  if (detail.unit_name && !/token/i.test(detail.unit_name)) return null;
  const price = Number(detail.unit_price);
  const size = Number(detail.unit_size) || 1000;
  if (!Number.isFinite(price) || !Number.isFinite(size) || size <= 0) return null;
  return Number(((price * 1_000_000) / size).toFixed(6));
}

const formatTokens = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (num >= 1_000_000) return `${Number((num / 1_000_000).toFixed(2))}M`;
  if (num >= 1000) return `${Math.round(num / 1000)}K`;
  return String(num);
};

function detectCategory(model) {
  const text = `${model.id} ${model.name}`;
  if (/embedding|rerank|bge|gte/i.test(text)) return 'embedding';
  const modalities = model.architecture?.input_modalities ?? [];
  if (modalities.includes('image')) return 'vision';
  if (model.architecture?.reasoning?.supported || /think|r1|reason/i.test(text)) return 'reasoning';
  if (/coder|code/i.test(text)) return 'code';
  return 'chat';
}

/** 从一条 pricing rule 里按优先级取基准价 */
function readRule(rule) {
  const details = rule?.details_v2 ?? {};
  const pick = (keys) => keys.find((key) => perMillion(details[key]) !== null);
  const inputKey = pick(['ncache', 'input', 'nth_input', 'ncache_peak']);
  const outputKey = pick(['output', 'nth_output', 'output_peak']);
  if (!inputKey || !outputKey) return null;
  return {
    input: perMillion(details[inputKey]),
    output: perMillion(details[outputKey]),
    cachedInput: perMillion(details.cache ?? details.cache_peak ?? null),
    details,
  };
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const models = [];

for (const model of cache.models ?? []) {
  if (model.private || model.service_status !== 'available') continue;

  const rules = model.pricing_rules_v2 ?? [];
  const baseRule = readRule(rules[0]);
  if (!baseRule) continue;

  const details = baseRule.details;
  const peak = perMillion(details.ncache_peak) !== null;
  const base = {
    input: peak ? perMillion(details.ncache_peak) : baseRule.input,
    output: peak ? perMillion(details.output_peak) : baseRule.output,
    cachedInput: peak
      ? perMillion(details.cache_peak ?? details.cache ?? null)
      : baseRule.cachedInput,
  };

  const tiers = [];

  if (peak) {
    tiers.push({
      condition: '闲时时段（每日 18:00–次日 08:00）',
      input: perMillion(details.ncache_offpeak),
      cachedInput: perMillion(details.cache_offpeak),
      output: perMillion(details.output_offpeak),
      unit: 'per_1m_tokens',
    });
  }

  if (perMillion(details.th_input) !== null && perMillion(details.th_output) !== null) {
    tiers.push({
      condition: '深度思考模式',
      input: perMillion(details.th_input),
      output: perMillion(details.th_output),
      unit: 'per_1m_tokens',
    });
  }

  if (perMillion(details.bi_input) !== null && perMillion(details.bi_output) !== null) {
    tiers.push({
      condition: '批量推理（Batch）',
      input: perMillion(details.bi_input),
      output: perMillion(details.bi_output),
      unit: 'per_1m_tokens',
    });
  }

  for (const rule of rules.slice(1)) {
    const tier = readRule(rule);
    const lower = formatTokens(rule.input_range?.[0]);
    if (!tier || !lower) continue;
    tiers.push({
      condition: `单次请求输入 ≥ ${lower} tokens`,
      input: tier.input,
      output: tier.output,
      cachedInput: tier.cachedInput,
      unit: 'per_1m_tokens',
    });
  }

  const noteParts = [
    '七牛云 AI 大模型广场按量计费，价格为元/千 tokens 折算后的元/百万 tokens；缓存输入单独计价。',
  ];
  if (peak) noteParts.push('每日 18:00–次日 08:00 为闲时时段，闲时价按倍率下浮。');
  if (perMillion(details.c_cache) !== null) {
    noteParts.push(`缓存创建 ${perMillion(details.c_cache)} 元/百万 tokens，另行计费。`);
  }
  if (details.web_search_req) noteParts.push('联网搜索按次另计。');

  const issuer = ISSUER_MAP[model.issuer] ?? [];
  const contextLength = Number(model.model_constraints?.context_length) || null;
  const maxOutput =
    Number(model.model_constraints?.max_completion_tokens) || Number(model.model_constraints?.max_tokens) || null;
  const tags = [...new Set([...(model.features ?? []), ...(contextLength >= 1_000_000 ? ['1M 上下文'] : [])])];

  models.push({
    id: `qiniu-${slug(model.id)}`,
    vendorId: VENDOR_ID,
    name: model.name,
    modelId: model.id,
    ...(issuer[0] ? { originVendor: issuer[0] } : {}),
    ...(issuer[1] ? { iconBrand: issuer[1] } : {}),
    ...(model.model_alias?.length ? { aliases: model.model_alias } : {}),
    contextLength,
    maxOutput,
    category: detectCategory(model),
    input: base.input,
    cachedInput: base.cachedInput,
    output: base.output,
    unit: 'per_1m_tokens',
    ...(base.input === 0 && base.output === 0 ? { free: true } : {}),
    ...(tiers.length ? { tiers } : {}),
    ...(tags.length ? { tags } : {}),
    note: noteParts.join(''),
    sourceUrl: SOURCE_URL,
  });
}

if (models.length < 50) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 50 个，未写入 ${TARGET}`);
  process.exit(1);
}

const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
mergeVendorModels(dataset, VENDOR_ID, models, 'qiniu');
writeJsonIfChanged(TARGET, dataset, 'qiniu');

console.log(`[build] 七牛云 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
