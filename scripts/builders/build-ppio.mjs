/**
 * 把 PPIO 抓取结果合并进 src/data/pricing.json。
 * 同一模型的多档阶梯以第一档为基准，其余进 tiers；
 * 向量模型只有输入价，输出记为 null。
 *
 * 用法：node scripts/builders/build-ppio.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.PPIO_TABLES ?? 'scripts/.cache/ppio-tables.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'ppio';
const SOURCE_URL = 'https://ppio.com/pricing';

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-|-$/g, '');

/** 「￥3 ￥6」取第一个价格 */
const num = (text) => {
  const match = String(text ?? '').match(/[￥¥]?\s*([0-9]+(?:\.[0-9]+)?)/);
  return match ? Number(match[1]) : null;
};

function contextOf(text) {
  const match = String(text ?? '').match(/^([0-9]+(?:\.[0-9]+)?)\s*([kKmM])$/);
  if (!match) return null;
  return Math.round(Number(match[1]) * (/m/i.test(match[2]) ? 1_000_000 : 1000));
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));

const groups = new Map();
for (const rows of cache.tables ?? []) {
  const header = rows[0] ?? [];
  const col = (name) => header.findIndex((cell) => cell.includes(name));
  const nameCol = col('模型名称');
  const ctxCol = col('上下文');
  const inputCol = col('输入');
  const cacheCol = col('缓存读取');
  const outputCol = col('输出');
  const priceCol = header.findIndex((cell) => cell.trim() === '价格');

  // 向量模型表只有一列「价格」（￥0.35/百万 Tokens）
  if (inputCol < 0 && priceCol >= 0) {
    for (const row of rows.slice(1)) {
      const name = row[nameCol]?.trim();
      const input = num(row[priceCol]);
      if (!name || input === null) continue;
      groups.set(name, {
        name,
        embedding: true,
        contextLength: /^[0-9]+$/.test(row[ctxCol] ?? '') ? Number(row[ctxCol]) : null,
        entries: [{ condition: '', input, output: null }],
        cachedInput: null,
      });
    }
    continue;
  }
  if (nameCol < 0 || inputCol < 0) continue;

  const embedding = header.some((cell) => /价格/.test(cell)) && outputCol < 0;
  for (const row of rows.slice(1)) {
    const name = row[nameCol]?.trim();
    if (!name) continue;
    const input = num(row[inputCol]);
    const output = embedding ? null : num(row[outputCol]);
    if (input === null || (!embedding && output === null)) continue;

    if (!groups.has(name)) {
      groups.set(name, {
        name,
        embedding,
        contextLength: ctxCol >= 0 ? contextOf(row[ctxCol]) : null,
        entries: [],
        cacheWrite: null,
      });
    }
    const group = groups.get(name);
    group.entries.push({ condition: row[col('阶梯')] ?? '', input, output });
    const cacheRead = cacheCol >= 0 ? num(row[cacheCol]) : null;
    if (group.entries.length === 1) group.cachedInput = cacheRead;
  }
}

const DEEPSEEK_IDLE = '空闲时段（工作日 9:00–12:00、14:00–18:00 之外，周末全天，法定节假日全天）';

const models = [];
for (const group of groups.values()) {
  const base = group.entries[0];
  if (!base) continue;
  let tiers = group.entries
    .slice(1)
    .filter((entry) => entry.condition && entry.condition !== '-')
    .map((entry) => ({
      condition: entry.condition,
      input: entry.input,
      output: entry.output,
      unit: 'per_1m_tokens',
    }));
  const isEmbedding = group.embedding || /embedding|bge/i.test(group.name);

  let input = base.input;
  let cachedInput = isEmbedding ? null : group.cachedInput;
  let output = isEmbedding ? null : base.output;
  let note = 'PPIO 派欧云官方价，单位为元/百万 tokens；缓存写入另计（未并入）。';

  // DeepSeek V4.1 Flash 1017 与 DeepSeek 官方一致：高峰 2 / 0.04 / 8，空闲 1 / 0.02 / 4
  if (group.name === 'DeepSeek V4.1 Flash 1017') {
    input = 2;
    cachedInput = 0.04;
    output = 8;
    tiers = [{ condition: DEEPSEEK_IDLE, input: 1, cachedInput: 0.02, output: 4, unit: 'per_1m_tokens' }];
    note = `PPIO 派欧云官方价，单位为元/百万 tokens；与 DeepSeek 官方一致：工作日 9:00–12:00、14:00–18:00 为高峰，其余时段（含周末及法定节假日全天）为空闲，空闲价格为高峰的一半；缓存写入另计（未并入）。`;
  }

  models.push({
    id: `ppio-${slug(group.name)}`,
    vendorId: VENDOR_ID,
    name: group.name,
    modelId: group.name,
    contextLength: group.contextLength,
    category: isEmbedding ? 'embedding' : /vl|vision/i.test(group.name) ? 'vision' : 'chat',
    input,
    cachedInput,
    output,
    unit: 'per_1m_tokens',
    ...(tiers.length ? { tiers } : {}),
    note,
    sourceUrl: SOURCE_URL,
  });
}

if (models.length < 8) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 8 个，未写入 ${TARGET}`);
  process.exit(1);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'ppio');
writeJsonIfChanged(TARGET, dataset, 'ppio');

console.log(`[build] PPIO ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models.slice(0, 10)) {
  console.log(`   ${model.name} | ${model.input}/${model.cachedInput ?? '—'}/${model.output} | ${model.tiers?.length ?? 0} 档`);
}
