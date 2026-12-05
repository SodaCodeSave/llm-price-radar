/**
 * 把超算互联网抓取到的价格表合并进 src/data/pricing.json。
 * 语言模型以表中原价作为基准价，向量模型只有输入价。
 *
 * 用法：node scripts/builders/build-scnet.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.SCNET_ROWS ?? 'scripts/.cache/scnet-tables.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'scnet';
const SOURCE_URL = 'https://www.scnet.cn/ac/openapi/doc/2.0/moduleapi/tutorial/modulefee.html';

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const num = (text) => {
  const match = String(text ?? '').match(/([0-9]+(?:\.[0-9]+)?)/);
  return match ? Number(match[1]) : null;
};

/** 「128K」「1M」统一换算成 token 数 */
function parseContext(text) {
  const match = String(text ?? '').match(/([0-9.]+)\s*([kKmM])/);
  if (!match) return null;
  const base = Number(match[1]);
  if (!Number.isFinite(base)) return null;
  return Math.round(base * (/m/i.test(match[2]) ? 1_000_000 : 1000));
}

/** 模型名 -> 原厂品牌（用于取 Logo） */
const ORIGIN_RULES = [
  [/deepseek/i, 'DeepSeek', 'DeepSeek'],
  [/qwen|qwq|通义/i, '通义千问', 'Qwen'],
  [/glm|智谱/i, '智谱', 'Zhipu'],
  [/kimi|moonshot/i, '月之暗面', 'Moonshot'],
  [/minimax/i, 'MiniMax', 'Minimax'],
  [/doubao|豆包/i, '字节跳动', 'Doubao'],
  [/ernie|文心/i, '百度', 'Wenxin'],
  [/hunyuan|混元/i, '腾讯混元', 'Hunyuan'],
  [/step/i, '阶跃星辰', 'Stepfun'],
  [/llama/i, 'Meta', 'Meta'],
];

function mapOrigin(name) {
  for (const [re, originVendor, iconBrand] of ORIGIN_RULES) {
    if (re.test(name)) return { originVendor, iconBrand };
  }
  return {};
}

function detectCategory(name) {
  if (/embedding|bge|gte|向量/i.test(name)) return 'embedding';
  if (/vl|vision|视觉/i.test(name)) return 'vision';
  if (/r1|thinking|reason/i.test(name)) return 'reasoning';
  return 'chat';
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const models = [];

for (const row of cache.chat ?? []) {
  const [name, contextText, inputText, outputText, noteText] = row;
  if (!name || /^模型$/.test(name)) continue;
  const input = num(inputText);
  const output = num(outputText);
  if (input === null || output === null) continue;

  const contextLength = parseContext(contextText);
  const note = [
    '国家超算互联网模型服务，按量后付费，价格按元/百万 tokens 公示。',
    /限时/.test(noteText ?? '') ? '页面标注为限时优惠原价，以平台公告为准。' : '',
  ]
    .filter(Boolean)
    .join('');

  models.push({
    id: `scnet-${slug(name)}`,
    vendorId: VENDOR_ID,
    name,
    modelId: name,
    ...mapOrigin(name),
    contextLength,
    category: detectCategory(name),
    input,
    cachedInput: null,
    output,
    unit: 'per_1m_tokens',
    ...(input === 0 && output === 0 ? { free: true } : {}),
    ...(contextLength && contextLength >= 1_000_000 ? { tags: ['1M 上下文'] } : {}),
    note,
    sourceUrl: SOURCE_URL,
  });
}

for (const row of cache.embedding ?? []) {
  const [name, priceText] = row;
  if (!name || /^模型$/.test(name)) continue;
  const input = num(priceText);
  if (input === null) continue;
  models.push({
    id: `scnet-${slug(name)}`,
    vendorId: VENDOR_ID,
    name,
    modelId: name,
    contextLength: null,
    category: 'embedding',
    input,
    cachedInput: null,
    output: null,
    unit: 'per_1m_tokens',
    note: '国家超算互联网向量模型，按输入 tokens 计费。',
    sourceUrl: SOURCE_URL,
  });
}

if (models.length < 8) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 8 个，未写入 ${TARGET}`);
  process.exit(1);
}

const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
mergeVendorModels(dataset, VENDOR_ID, models, 'scnet');
writeJsonIfChanged(TARGET, dataset, 'scnet');

console.log(`[build] 超算互联网 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
