/**
 * 把火山方舟抓取结果合并进 src/data/pricing.json。
 * 取「在线推理（常规）」表：输入(非音频) / 缓存命中(非音频) / 输出 作为基准价，
 * 长度分档与峰谷价进 tiers；缓存存储与音频输入价写进说明。
 *
 * 用法：node scripts/builders/build-doubao.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';
import { parseMarkdownTables } from '../lib/markdown.mjs';

const CACHE = process.env.DOUBAO_DOC ?? 'scripts/.cache/doubao-doc.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'doubao';

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-|-$/g, '');

/** 中文版本后缀会被 slug 掉，单独补上避免 id 撞车 */
const suffixOf = (name) => {
  if (/经济版/.test(name)) return '-eco';
  if (/正式版/.test(name)) return '-official';
  return '';
};

/** 官方写法是 Doubao-Seed-2.1-pro，这里统一成词首大写 */
const displayName = (name) =>
  name.replace(/-(pro|lite|turbo|mini|character|translation)$/i, (_, word) => `-${word.charAt(0).toUpperCase()}${word.slice(1)}`);

const num = (text) => {
  const match = String(text ?? '').match(/([0-9]+(?:\.[0-9]+)?)/);
  return match ? Number(match[1]) : null;
};

function contextOf(condition) {
  const match = String(condition ?? '').match(/\[\s*0\s*,\s*([0-9]+)\s*\]/);
  return match ? Number(match[1]) * 1000 : null;
}

function originOf(name) {
  if (/^doubao/i.test(name)) return { originVendor: '豆包', iconBrand: 'Doubao' };
  if (/^glm/i.test(name)) return { originVendor: '智谱', iconBrand: 'Zhipu' };
  if (/^kimi/i.test(name)) return { originVendor: 'Kimi', iconBrand: 'Kimi' };
  if (/^deepseek/i.test(name)) return { originVendor: 'DeepSeek', iconBrand: 'DeepSeek' };
  return {};
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));

const table = parseMarkdownTables(cache.markdown)
  .filter((item) => /在线推理（常规）/.test(item.section))
  .find((item) => item.rows[0]?.some((cell) => cell.includes('输入(非音频)')));
if (!table) throw new Error('未找到火山方舟「在线推理（常规）」价格表');

const header = table.rows[0];
const col = (name) => header.findIndex((cell) => cell.includes(name));
const nameCol = col('模型名称');
const condCol = col('条件');
const inputCol = col('输入(非音频)');
const cacheCol = col('缓存命中(非音频)');
const storeCol = col('缓存存储');
const outputCol = col('输出');

const groups = [];
let current = null;
for (const row of table.rows.slice(1)) {
  const name = row[nameCol]?.trim();
  if (name && !/^\d+$/.test(name)) {
    current = { name, rows: [] };
    groups.push(current);
  }
  if (!current) continue;
  const input = num(row[inputCol]);
  const output = num(row[outputCol]);
  if (input === null || output === null) continue;
  current.rows.push({
    condition: row[condCol] ?? '',
    input,
    cachedInput: num(row[cacheCol]),
    store: num(row[storeCol]),
    output,
    audioInput: num(row[3]),
  });
}

const models = [];
for (const group of groups) {
  let rows = group.rows;
  if (!rows.length) continue;
  const peak = rows.find((row) => /高峰/.test(row.condition));
  if (peak) rows = [peak, ...rows.filter((row) => !/高峰/.test(row.condition))];
  const base = rows[0];
  const tiers = rows.slice(1).map((row) => ({
    condition: /空闲/.test(row.condition)
      ? '空闲时段（工作日 9:00–12:00、14:00–18:00 之外，周末全天，法定节假日全天）'
      : row.condition || '其它档位',
    input: row.input,
    cachedInput: row.cachedInput,
    output: row.output,
    unit: 'per_1m_tokens',
  }));

  const notes = [];
  if (base.store !== null) notes.push(`缓存存储另计 ${base.store} 元/百万 tokens/小时。`);
  if (base.audioInput !== null && base.audioInput > 0) notes.push(`音频输入 ${base.audioInput} 元/百万 tokens。`);
  const contextLength = contextOf(base.condition);

  models.push({
    id: `doubao-${slug(group.name)}${suffixOf(group.name)}`,
    vendorId: VENDOR_ID,
    name: displayName(group.name),
    modelId: slug(group.name),
    ...originOf(group.name),
    contextLength,
    category: 'chat',
    input: base.input,
    cachedInput: base.cachedInput,
    output: base.output,
    unit: 'per_1m_tokens',
    ...(notes.length ? { note: notes.join(' ') } : {}),
    sourceUrl: cache.sourceUrl,
    ...(tiers.length ? { tiers } : {}),
  });
}

if (models.length < 10) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 10 个，未写入 ${TARGET}`);
  process.exit(1);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'doubao');
writeJsonIfChanged(TARGET, dataset, 'doubao');

console.log(`[build] 火山方舟 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models.filter((item) => item.tiers?.length)) {
  console.log(`   ${model.name} | 基准 ${model.input}/${model.output} | ${model.tiers.map((tier) => tier.condition).join('、')}`);
}
