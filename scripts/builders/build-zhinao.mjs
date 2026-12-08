/**
 * 把 360 智脑模型广场的人民币价合并进价格库。
 * 用法：node scripts/builders/build-zhinao.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';
import { commonCategory, commonTags } from '../lib/price-usd.mjs';

const CACHE = process.env.ZHINAO_MODELS ?? 'scripts/.cache/zhinao-models.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'zhinao';
const PAGE_URL = 'https://ai.360.com/open/zh/models';
const MIN_MODELS = 10;

const VENDOR = {
  id: VENDOR_ID,
  name: '360智脑开放平台',
  shortName: '智脑',
  color: '#D93025',
  homepage: 'https://ai.360.com/open',
  pricingUrl: PAGE_URL,
  keyHint: '...',
  note: '360 智脑模型广场，统一接口调度多家供应商，人民币刊例价按每百万 tokens 计；实际路由供应商与价格以控制台为准。',
  icon: 'Ai360',
  badge: '聚合平台',
  region: 'domestic',
  apiBase: 'https://api.360.cn/v1',
  compat: ['openai'],
  authScheme: 'Authorization: Bearer（API Key）',
  docsUrl: 'https://ai.360.com/open/zh/docs',
  sdk: ['openai'],
  apiVerifiedAt: '2026-12-08',
  apiBaseNote: '模型 ID 带供应商前缀，如 minimax/MiniMax-M4；同一模型可由多个供应商调度，此处记录平台展示的统一刊例价。',
};

const ORIGIN = {
  minimax: 'MiniMax',
  stepfun: '阶跃星辰',
  'z-ai': '智谱',
  deepseek: 'DeepSeek',
  qwen: '千问',
  moonshotai: 'Kimi',
  xiaomi: '小米',
  bytedance: '豆包',
  '360zhinao': '360智脑',
  openai: 'OpenAI',
  google: 'Google',
};

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const models = [];
for (const model of cache.models ?? []) {
  models.push({
    id: `zhinao-${model.id}`,
    vendorId: VENDOR_ID,
    name: model.name,
    modelId: model.modelId,
    originVendor: ORIGIN[model.provider] ?? model.provider,
    ...(model.contextLength ? { contextLength: model.contextLength } : {}),
    ...(model.maxOutput ? { maxOutput: model.maxOutput } : {}),
    category: commonCategory(model.name),
    input: model.input,
    ...(model.cachedInput !== null ? { cachedInput: model.cachedInput } : {}),
    output: model.output,
    unit: 'per_1m_tokens',
    free: model.input === 0 && model.output === 0,
    tags: commonTags(model.name, model.contextLength),
    note: `360 智脑官方价：输入 ¥${model.input}、输出 ¥${model.output}/百万 tokens${model.cachedInput !== null ? `，缓存读取 ¥${model.cachedInput}/百万 tokens` : ''}${model.cachedWrite !== null ? `，缓存写入 ¥${model.cachedWrite}/百万 tokens` : ''}；实际计费以平台为准。`,
    sourceUrl: `${PAGE_URL}/${model.modelId}`,
  });
}

if (models.length < MIN_MODELS) {
  console.error(`[build] 360 智脑仅解析到 ${models.length} 个模型，未写入 ${TARGET}`);
  process.exit(1);
}

const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const exists = dataset.vendors.some((vendor) => vendor.id === VENDOR_ID);
if (!exists) dataset.vendors.push(VENDOR);
mergeVendorModels(dataset, VENDOR_ID, models, VENDOR_ID);
if (!exists) dataset.generatedAt = new Date().toISOString();
writeJsonIfChanged(TARGET, dataset, VENDOR_ID);
console.log(`[build] 360 智脑 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
