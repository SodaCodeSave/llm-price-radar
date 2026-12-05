/**
 * 把优刻得优云智算 ModelVerse 的价格行解析成标准模型条目，合并进 src/data/pricing.json。
 * 价格列是一段自然语言，可能包含「输入<=32k：…，输出…」这类长度分档，首档作为基准价，其余进 tiers。
 *
 * 用法：node scripts/builders/build-ucloud.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.UCLOUD_ROWS ?? 'scripts/.cache/ucloud-tables.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'ucloud';
const SOURCE_URL = 'https://compshare.cn/docs/modelverse/price';

const NUM = '([0-9]+(?:\\.[0-9]+)?)';

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** 厂商列（模型 id 前缀）-> 原厂信息 */
const ORIGIN_RULES = [
  [/^deepseek/i, 'DeepSeek', 'DeepSeek'],
  [/^qwen/i, '通义千问', 'Qwen'],
  [/^moonshot/i, '月之暗面', 'Moonshot'],
  [/^baidu/i, '百度', 'Wenxin'],
  [/^zai-org/i, '智谱', 'Zhipu'],
  [/^bytedance/i, '字节跳动', 'ByteDance'],
  [/^minimax/i, 'MiniMax', 'Minimax'],
  [/^streamlake/i, '快手', undefined],
];

function mapOrigin(vendor, modelId) {
  const key = `${vendor} ${modelId}`;
  for (const [re, originVendor, iconBrand] of ORIGIN_RULES) {
    if (re.test(vendor) || re.test(modelId)) return { originVendor, iconBrand };
  }
  return {};
}

function detectCategory(modelId) {
  if (/embedding|bge|gte|rerank/i.test(modelId)) return 'embedding';
  if (/vl|vision/i.test(modelId)) return 'vision';
  if (/coder|code/i.test(modelId)) return 'code';
  if (/think|r1|reason/i.test(modelId)) return 'reasoning';
  return 'chat';
}

/** 从「输入<=32k：」这类片段里取出长度条件 */
function conditionFrom(segment) {
  const match = segment.match(
    new RegExp(
      `(?:[0-9.]+\\s*[kKmM]\\s*)?(?:(?:<=?|≤)\\s*(?:上下文\\s*\\(输入\\)|输入|Tokens?)\\s*(?:(?:<=?|≤)\\s*[0-9.]+\\s*[kKmM])?|(?:上下文\\s*\\(输入\\)|输入|Tokens?)\\s*(?:<=?|≤)\\s*[0-9.]+\\s*[kKmM])`,
      'i',
    ),
  );
  if (!match) return null;
  const text = match[0]
    .replace(/上下文\s*\(输入\)/gi, '输入')
    .replace(/Tokens?/gi, '输入')
    .replace(/≤/g, '<=')
    .replace(/\s+/g, '');
  return `单次请求 ${text}`;
}

/**
 * 解析价格列：按「输入 X 元/百万 tokens」「输出 Y 元/百万 tokens」逐段配对，
 * 每段前的长度条件作为分档条件。
 */
function parsePriceText(text) {
  const inputs = [...text.matchAll(new RegExp(`输入\\s*${NUM}\\s*元\\s*\\/\\s*百万\\s*tokens`, 'gi'))];
  const outputs = [...text.matchAll(new RegExp(`输出\\s*${NUM}\\s*元\\s*\\/\\s*百万\\s*tokens`, 'gi'))];
  if (!inputs.length) return [];

  const pairs = [];
  let cursor = 0;
  inputs.forEach((inputMatch, index) => {
    const outputMatch = outputs[index] ?? null;
    const segment = text.slice(cursor, inputMatch.index);
    cursor = (outputMatch?.index ?? inputMatch.index) + (outputMatch?.[0].length ?? inputMatch[0].length);
    pairs.push({
      condition: conditionFrom(segment),
      input: Number(inputMatch[1]),
      output: outputMatch ? Number(outputMatch[1]) : null,
    });
  });
  return pairs;
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const models = [];
const skipped = [];
const seen = new Set();

let vendor = '';
for (const row of cache.rows ?? []) {
  const [vendorCell, modelCell, priceCell = ''] = row;
  if (vendorCell) vendor = vendorCell;
  const modelId = (modelCell ?? '').trim();
  if (!modelId || modelId === '模型') continue;

  const pairs = parsePriceText(priceCell);
  const usable = pairs.filter((pair) => pair.input !== null && pair.output !== null);
  if (!usable.length) {
    skipped.push(modelId);
    continue;
  }

  const id = `ucloud-${slug(modelId.split('/').pop())}`;
  if (seen.has(id)) continue;
  seen.add(id);

  const baseIndex = Math.max(0, usable.findIndex((pair) => !pair.condition));
  const base = usable[baseIndex];
  const tiers = usable
    .filter((_, index) => index !== baseIndex)
    .map((pair) => ({
      condition: pair.condition ?? '其它输入长度档位',
      input: pair.input,
      output: pair.output,
      unit: 'per_1m_tokens',
    }));

  const name = modelId.split('/').pop();
  const noteParts = [
    '优刻得旗下优云智算 ModelVerse 按量后付费，价格按元/百万 tokens 公示；生图 / 视频 / 语音模型按次或按时长计费，未并入。',
  ];
  if (/batch/i.test(priceCell)) noteParts.push('Batch 批量推理为半价。');
  if (tiers.length) noteParts.push('按单次请求输入长度分档计费，表格展示最低档价格。');

  models.push({
    id,
    vendorId: VENDOR_ID,
    name,
    modelId,
    ...mapOrigin(vendor, modelId),
    contextLength: null,
    category: detectCategory(modelId),
    input: base.input,
    cachedInput: null,
    output: base.output,
    unit: 'per_1m_tokens',
    ...(tiers.length ? { tiers } : {}),
    note: noteParts.join(''),
    sourceUrl: SOURCE_URL,
  });
}

if (models.length < 30) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 30 个，未写入 ${TARGET}`);
  process.exit(1);
}

const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
mergeVendorModels(dataset, VENDOR_ID, models, 'ucloud');
writeJsonIfChanged(TARGET, dataset, 'ucloud');

console.log(`[build] 优云智算 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
if (skipped.length) console.log(`[build] 跳过无法按 token 解析的行 ${skipped.length} 个：${skipped.slice(0, 5).join('、')}`);
