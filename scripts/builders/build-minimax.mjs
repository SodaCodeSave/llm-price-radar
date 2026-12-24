/**
 * 把 MiniMax 抓取结果合并进 src/data/pricing.json。
 * 单元格里出现两个价格时，前者是标准价、后者是五折后的实际价，取后者。
 * 第二个标签页是优先服务价（标准价 1.5 倍），不并入。
 *
 * 用法：node scripts/builders/build-minimax.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.MINIMAX_TABLES ?? 'scripts/.cache/minimax-tables.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'minimax';
const SOURCE_URL = 'https://platform.minimax.cn/docs/pricing/overview';

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-|-$/g, '');

/** 单元格可能含「原价 折后价」，取最后一个数 */
function num(text) {
  const values = [...String(text ?? '').matchAll(/([0-9]+(?:\.[0-9]+)?)/g)].map((match) => Number(match[1]));
  return values.length ? values.at(-1) : null;
}

/** 「MiniMax-M3 ≤ 512k 输入 tokens 永久五折」拆出模型名与分档条件 */
function splitName(text) {
  const raw = String(text ?? '').trim();
  const period = raw.match(/^(.+?)\s*[（(]\s*(高峰|空闲)\s*[）)]$/);
  if (period) return { name: period[1].trim(), condition: period[2] === '高峰'
    ? '高峰'
    : '空闲时段（北京时间工作日 09:00–12:00、14:00–18:00 之外，周末全天，中国法定节假日全天）' };
  const match = raw.match(/^(.+?)\s+(≤|>)\s*([0-9]+)\s*([kKmM])\s*输入\s*tokens/i);
  if (!match) return { name: raw, condition: '' };
  const size = Number(match[3]) * (/m/i.test(match[4]) ? 1_000_000 : 1000);
  return { name: match[1].trim(), condition: `${match[2]} ${size / 1000}K 输入 tokens` };
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));

const groups = new Map();
for (const rows of cache.tables ?? []) {
  const header = rows[0] ?? [];
  const col = (name) => header.findIndex((cell) => cell.includes(name));
  const nameCol = col('模型');
  const inCol = col('输入价格');
  const outCol = col('输出价格');
  const cacheCol = col('缓存读取');
  if (nameCol < 0 || inCol < 0 || outCol < 0) continue;

  for (const row of rows.slice(1)) {
    const { name, condition } = splitName(row[nameCol]);
    const input = num(row[inCol]);
    const output = num(row[outCol]);
    if (!name || input === null || output === null) continue;

    if (!groups.has(name)) groups.set(name, { name, base: null, tiers: [], seen: new Set() });
    const group = groups.get(name);
    if (group.seen.has(condition)) continue; // 优先服务价重复出现，跳过
    group.seen.add(condition);

    const entry = { condition, input, cachedInput: num(row[cacheCol]), output, unit: 'per_1m_tokens' };
    if (!group.base) group.base = entry;
    else group.tiers.push(entry);
  }
}

const models = [];
for (const group of groups.values()) {
  if (!group.base) continue;
  // 峰谷价格同一模型，始终以高峰价为基准；即便供应商调整行顺序也成立。
  const entries = [group.base, ...group.tiers];
  const peak = entries.find(entry => entry.condition === '高峰');
  if (peak) {
    group.base = peak;
    group.tiers = entries.filter(entry => entry !== peak);
  }
  models.push({
    id: `minimax-${slug(group.name.replace(/^minimax-/i, ''))}`,
    vendorId: VENDOR_ID,
    name: group.name,
    modelId: group.name,
    category: 'chat',
    input: group.base.input,
    cachedInput: group.base.cachedInput,
    output: group.base.output,
    unit: 'per_1m_tokens',
    ...(group.tiers.length ? { tiers: group.tiers } : {}),
    note: peak
      ? 'MiniMax 官方定价；北京时间工作日 09:00–12:00、14:00–18:00 为高峰，其余时段及周末、中国法定节假日全天为空闲。'
      : 'MiniMax 官方定价；M3 系列为永久五折价，优先服务按标准价 1.5 倍计费（未并入）。',
    sourceUrl: SOURCE_URL,
  });
}

if (models.length < 3) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 3 个，未写入 ${TARGET}`);
  process.exit(1);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'minimax');
writeJsonIfChanged(TARGET, dataset, 'minimax');

console.log(`[build] MiniMax ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models) {
  console.log(`   ${model.name} | ${model.input}/${model.cachedInput ?? '—'}/${model.output} | ${model.tiers?.length ?? 0} 档`);
}
