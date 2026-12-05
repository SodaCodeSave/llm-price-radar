/**
 * 把 DeepSeek 抓取结果合并进 src/data/pricing.json。
 * 以高峰时段为基准价，空闲时段进 tiers。
 *
 * 用法：node scripts/builders/build-deepseek.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.DS_ROWS ?? 'scripts/.cache/ds-rows.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'deepseek';
const SOURCE_URL = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing';

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const num = (text) => {
  const match = String(text ?? '').match(/([0-9]+(?:\.[0-9]+)?)/);
  return match ? Number(match[1]) : null;
};

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const rows = cache.rows ?? [];

/** 表头里模型 id 所在的列（跳过行首的项目列与合并单元格留下的空列） */
const header = rows.find((row) => /^模型$/.test(row[0] ?? '')) ?? [];
const modelCols = header.map((cell, index) => (cell && index > 0 ? index : -1)).filter((index) => index > 0);
const modelIds = modelCols.map((index) => header[index].replace(/\s*\(\d+\)\s*$/, '').trim());

const versionRow = rows.find((row) => /^模型版本/.test(row[0] ?? '')) ?? [];
const versions = modelCols.map((index) => versionRow[index] ?? '');

const contextRow = rows.find((row) => /^上下文长度/.test(row[0] ?? '')) ?? [];
const contextLength = (() => {
  const text = modelCols.map((index) => contextRow[index]).find(Boolean) ?? '';
  const match = text.match(/([0-9.]+)\s*([kKmM])/);
  if (!match) return null;
  return Math.round(Number(match[1]) * (/m/i.test(match[2]) ? 1_000_000 : 1000));
})();

/** 价格区块：项目名 / 时段 / 各模型单价 */
const priceStart = rows.findIndex((row) => /^价格/.test(row[0] ?? ''));
const priceRows = priceStart >= 0 ? rows.slice(priceStart + 1) : [];

const buckets = modelIds.map(() => ({ cached: {}, input: {}, output: {} }));
for (const row of priceRows) {
  const label = row[1] || row[0] || '';
  const period = row[2] || row[1] || '';
  let kind = null;
  if (/缓存命中/.test(label) && !/未命中/.test(label)) kind = 'cached';
  else if (/缓存未命中/.test(label)) kind = 'input';
  else if (/输出/.test(label)) kind = 'output';
  if (!kind || !/空闲|高峰/.test(period)) continue;

  modelIds.forEach((_, index) => {
    const value = num(row[modelCols[index]]);
    if (value !== null) buckets[index][kind][period] = value;
  });
}

const models = [];
modelIds.forEach((modelId, index) => {
  const { cached, input, output } = buckets[index];
  const peak = input['高峰时段'];
  const idle = input['空闲时段'];
  if (peak === undefined || peak === null) return;

  const rawName = versions[index] ?? modelId;
  const name = rawName.replace(/-\d{4}$/, '');
  const tiers = [];
  if (idle !== undefined && idle !== null) {
    tiers.push({
      condition: '空闲时段（工作日 9:00–12:00、14:00–18:00 之外，周末全天，法定节假日全天）',
      input: idle,
      cachedInput: cached['空闲时段'] ?? null,
      output: output['空闲时段'] ?? output['高峰时段'] ?? null,
      unit: 'per_1m_tokens',
    });
  }

  models.push({
    id: modelId.startsWith('deepseek-') ? slug(modelId) : `deepseek-${slug(modelId)}`,
    vendorId: VENDOR_ID,
    name,
    modelId,
    contextLength,
    category: 'reasoning',
    input: peak,
    cachedInput: cached['高峰时段'] ?? null,
    output: output['高峰时段'] ?? null,
    unit: 'per_1m_tokens',
    tags: contextLength ? ['1M 上下文'] : undefined,
    note: '官方直营，区分高峰 / 空闲时段单价：工作日 9:00–12:00、14:00–18:00 为高峰，其余时段（含周末及法定节假日全天）为空闲，空闲价格为高峰的一半。',
    sourceUrl: SOURCE_URL,
    ...(tiers.length ? { tiers } : {}),
  });
});

if (models.length < 2) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 2 个，未写入 ${TARGET}`);
  process.exit(1);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'deepseek');
writeJsonIfChanged(TARGET, dataset, 'deepseek');

console.log(`[build] DeepSeek ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models) {
  console.log(`   ${model.name} | ${model.input}/${model.cachedInput ?? '—'}/${model.output} | ${model.tiers?.length ?? 0} 档`);
}
