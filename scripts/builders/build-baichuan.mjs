/**
 * 把百川智能抓取结果合并进 src/data/pricing.json。
 * 官方按元/千 tokens 公示，这里折算成元/百万 tokens；
 * 单列价格的模型是「输入输出合并计价」，此时输入价 = 输出价。
 *
 * 用法：node scripts/builders/build-baichuan.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.BC_ROWS ?? 'scripts/.cache/bc-rows.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'baichuan';
const SOURCE_URL = 'https://platform.baichuan-ai.com/prices';
const SCALE = 1000;

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const round = (value) => (Number.isFinite(value) ? Number(value.toFixed(4)) : null);

/** 元/千 tokens -> 元/百万 tokens */
function toMillion(text) {
  const match = String(text).match(/([0-9]+(?:\.[0-9]+)?)/);
  return match ? round(Number(match[1]) * SCALE) : null;
}

function contextOf(text) {
  const match = String(text ?? '').match(/([0-9]+(?:\.[0-9]+)?)\s*([kKmM])/);
  if (!match) return null;
  return Math.round(Number(match[1]) * (/m/i.test(match[2]) ? 1_000_000 : 1000));
}

/** 单行价格：优先拆「输入 / 输出」，只有一个数就是合并计价 */
function priceOf(text) {
  const raw = String(text ?? '');
  const input = raw.match(/输入[：:]\s*([0-9.]+)/);
  const output = raw.match(/输出[：:]\s*([0-9.]+)/);
  if (input && output) {
    return { input: round(Number(input[1]) * SCALE), output: round(Number(output[1]) * SCALE), merged: false };
  }
  const single = raw.match(/([0-9]+(?:\.[0-9]+)?)\s*元/);
  if (!single) return null;
  const value = round(Number(single[1]) * SCALE);
  return { input: value, output: value, merged: true };
}

if (!existsSync(CACHE)) {
  console.warn('[build] 没有新的抓取结果，跳过本次写入，沿用现有数据');
  process.exit(0);
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));

/** 对话模型：按模型名归组，时间分档进 tiers */
function buildChat(rows) {
  const groups = new Map();
  let current = null;
  for (const row of rows) {
    if (!row.some(Boolean)) continue;
    const nameMatch = String(row[0] ?? '').match(/^模型调用\s+(.+)$/);
    if (nameMatch) {
      const name = nameMatch[1].trim();
      // 同一模型可能按多个时段重复出现，复用已有分组
      if (!groups.has(name)) {
        groups.set(name, { name, context: contextOf(row[1]), note: row[4] ?? '', tiers: [] });
      }
      current = groups.get(name);
      const price = priceOf(row[3]);
      if (price) current.tiers.push({ period: row[2] ?? '', ...price });
      continue;
    }
    // 换行续写的时段价：| 8:00 ~ 24:00 | 0.02元/千tokens |
    if (current && /元\s*\/\s*千/.test(row.join(' '))) {
      const price = priceOf(row[1] ?? row[0]);
      if (price) current.tiers.push({ period: row[0], ...price });
    }
  }
  return [...groups.values()].filter((group) => group.tiers.length);
}

const models = [];

for (const group of buildChat(cache.chat ?? [])) {
  // 时段价取覆盖白天的那条作基准，其余进 tiers
  const base = group.tiers.find((tier) => /8:00\s*~\s*24:00/.test(tier.period)) ?? group.tiers.at(-1);
  if (!base) continue;
  const tiers = group.tiers
    .filter((tier) => tier !== base)
    .map((tier) => ({
      condition: tier.period ? `${tier.period} 时段` : '其它档位',
      input: tier.input,
      output: tier.output,
      unit: 'per_1m_tokens',
    }));

  const notes = [];
  if (base.merged) notes.push('官方按输入输出合并计价，此处输入价与输出价取同一单价。');
  if (group.note) notes.push(group.note);

  models.push({
    id: `bc-${slug(group.name)}`,
    vendorId: VENDOR_ID,
    name: group.name,
    modelId: group.name,
    contextLength: group.context,
    category: 'chat',
    input: base.input,
    output: base.output,
    unit: 'per_1m_tokens',
    ...(notes.length ? { note: notes.join(' ') } : {}),
    sourceUrl: SOURCE_URL,
    ...(tiers.length ? { tiers } : {}),
  });
}

/** 向量模型：表头是 计费项 / 时间 / 价格 */
for (const row of cache.embedding ?? []) {
  const nameMatch = String(row[0] ?? '').match(/^模型调用\s+(.+)$/);
  if (!nameMatch) continue;
  const price = priceOf(row.at(-1));
  if (!price) continue;
  models.push({
    id: `bc-${slug(nameMatch[1])}`,
    vendorId: VENDOR_ID,
    name: nameMatch[1].trim(),
    modelId: nameMatch[1].trim(),
    category: 'embedding',
    input: price.input,
    output: null,
    unit: 'per_1m_tokens',
    note: '向量模型按输入 tokens 计费。',
    sourceUrl: SOURCE_URL,
  });
}

if (models.length < 6) {
  console.warn(`::warning title=百川抓取异常::仅解析到 ${models.length} 个模型，低于预期 6 个，本次跳过，沿用旧数据`);
  process.exit(0);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'baichuan');
writeJsonIfChanged(TARGET, dataset, 'baichuan');

console.log(`[build] 百川智能 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models) {
  console.log(`   ${model.name} | 输入 ${model.input} 输出 ${model.output} | ${model.tiers?.length ?? 0} 档`);
}
