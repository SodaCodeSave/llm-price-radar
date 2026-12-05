/**
 * 把智谱抓取结果合并进 src/data/pricing.json。
 * 同一模型按输入长度分档时，第一档为基准价，其余进 tiers。
 *
 * 用法：node scripts/builders/build-zhipu.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.ZHIPU_TABLES ?? 'scripts/.cache/zhipu-tables.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'zhipu';
const SOURCE_URL = 'https://docs.bigmodel.cn/cn/guide/start/pricing.md';

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function contextOf(text) {
  const match = String(text ?? '').match(/^([0-9]+(?:\.[0-9]+)?)\s*([kKmM])$/);
  if (!match) return null;
  return Math.round(Number(match[1]) * (/m/i.test(match[2]) ? 1_000_000 : 1000));
}

/** 「免费」按 0 计，「不支持」和「限时免费」都不是 token 单价 */
function priceOf(text) {
  const raw = String(text ?? '').trim();
  if (!raw || raw === '—' || raw === '-') return null;
  if (/免费/.test(raw)) return { value: 0, free: true };
  const match = raw.match(/([0-9]+(?:\.[0-9]+)?)/);
  return match ? { value: Number(match[1]), free: false } : null;
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));

const groups = new Map();
for (const table of cache.tables ?? []) {
  const header = table.rows[0] ?? [];
  const col = (name) => header.findIndex((cell) => cell.includes(name));
  const nameCol = col('模型名称');
  const contextCol = col('上下文');
  const inputCol = col('输入单价');
  const outputCol = col('输出单价');
  const cacheCol = col('缓存命中');
  if (nameCol < 0 || inputCol < 0 || outputCol < 0) continue;

  const category = /视觉/.test(table.section) ? 'vision' : 'chat';
  for (const row of table.rows.slice(1)) {
    const name = row[nameCol];
    const input = priceOf(row[inputCol]);
    const output = priceOf(row[outputCol]);
    if (!name || !input || !output) continue;

    const condition = row[contextCol] ?? '';
    const cached = priceOf(row[cacheCol]);
    if (!groups.has(name)) {
      groups.set(name, {
        name,
        category,
        contextLength: contextOf(condition),
        base: null,
        tiers: [],
        free: input.free && output.free,
        cachedInput: cached && !cached.free ? cached.value : null,
      });
    }
    const group = groups.get(name);
    const entry = {
      condition: condition && !contextOf(condition) ? condition : '',
      input: input.value,
      cachedInput: cached && cached.free === false ? cached.value : null,
      output: output.value,
      unit: 'per_1m_tokens',
    };
    if (!group.base) group.base = entry;
    else group.tiers.push(entry);
  }
}

const models = [];
for (const group of groups.values()) {
  if (!group.base) continue;
  models.push({
    id: group.name.toLowerCase().replace(/\s+/g, '-'),
    vendorId: VENDOR_ID,
    name: group.name,
    modelId: group.name.toLowerCase(),
    contextLength: group.contextLength,
    category: group.category,
    input: group.base.input,
    cachedInput: group.base.cachedInput,
    output: group.base.output,
    unit: 'per_1m_tokens',
    ...(group.free ? { free: true } : {}),
    ...(group.tiers.length ? { tiers: group.tiers } : {}),
    note: '智谱官方平台，部分模型按输入长度分档，缓存命中价单独计费。',
    sourceUrl: SOURCE_URL,
  });
}

if (models.length < 8) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 8 个，未写入 ${TARGET}`);
  process.exit(1);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'zhipu');
writeJsonIfChanged(TARGET, dataset, 'zhipu');

console.log(`[build] 智谱 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models.slice(0, 8)) {
  console.log(`   ${model.name} | ${model.input}/${model.cachedInput ?? '—'}/${model.output} | ${model.tiers?.length ?? 0} 档`);
}
