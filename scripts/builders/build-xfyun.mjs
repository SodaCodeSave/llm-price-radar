/**
 * 把讯飞星辰抓取结果合并进 src/data/pricing.json。
 * 只收录开放了推理报价的模型；微调底座（Qwen_v2.x / internlm 等）不进价格速查。
 *
 * 用法：node scripts/builders/build-xfyun.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.XFYUN_MODELS ?? 'scripts/.cache/xfyun-models.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'xfyun';
const SOURCE_URL = 'https://maas.xfyun.cn/modelSquare';

/** 微调底座 / 试验模型，不面向推理定价场景 */
const SKIP = /^(qwen_v2|internlm|spark mini|spark tiny)/i;

function categoryOf(name) {
  if (/embedding|rerank/i.test(name)) return 'embedding';
  if (/ocr|vl|vision/i.test(name)) return 'vision';
  return 'chat';
}

function originOf(name) {
  if (/^glm/i.test(name)) return { originVendor: '智谱', iconBrand: 'Zhipu' };
  if (/^deepseek/i.test(name)) return { originVendor: 'DeepSeek', iconBrand: 'DeepSeek' };
  if (/^kimi/i.test(name)) return { originVendor: 'Kimi', iconBrand: 'Kimi' };
  if (/^minimax/i.test(name)) return { originVendor: 'MiniMax', iconBrand: 'Minimax' };
  if (/^qwen/i.test(name)) return { originVendor: '千问', iconBrand: 'Qwen' };
  if (/^hunyuan/i.test(name)) return { originVendor: '腾讯混元', iconBrand: 'Hunyuan' };
  return {};
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));

const models = [];
const seen = new Set();
for (const model of cache.models ?? []) {
  if (!model.showPrice || !model.price || SKIP.test(model.name) || seen.has(model.name)) continue;
  seen.add(model.name);

  const price = model.price;
  const input = Number(price.inTokensPrice ?? 0);
  const output = Number(price.outTokensPrice ?? 0);
  const category = categoryOf(model.name);
  const isFree = input === 0 && output === 0;

  const notes = [];
  if (Number(price.inTokensOrigPrice) > input) {
    notes.push(`输入原价 ${price.inTokensOrigPrice} 元，现按活动价结算。`);
  }
  if (isFree) notes.push('当前免费开放。');

  models.push({
    id: `xfyun-${model.name.toLowerCase().replace(/\s+/g, '-')}`,
    vendorId: VENDOR_ID,
    name: model.name,
    modelId: model.name,
    ...originOf(model.name),
    category,
    input,
    cachedInput: Number(price.cacheTokensPrice) || null,
    output: category === 'embedding' ? null : output,
    unit: 'per_1m_tokens',
    ...(isFree ? { free: true } : {}),
    ...(notes.length ? { note: notes.join(' ') } : {}),
    sourceUrl: SOURCE_URL,
  });
}

if (models.length < 5) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 5 个，未写入 ${TARGET}`);
  process.exit(1);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'xfyun');
writeJsonIfChanged(TARGET, dataset, 'xfyun');

console.log(`[build] 讯飞星火 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models.slice(0, 10)) console.log(`   ${model.name} | ${model.input}/${model.cachedInput ?? '—'}/${model.output}`);
