/**
 * 把百度千帆抓取结果合并进 src/data/pricing.json。
 * 官方按元/千 tokens 公示，统一折算为元/百万 tokens；
 * 峰谷价以高峰为基准，长度分档以最低档为基准，其余进 tiers。
 *
 * 用法：node scripts/builders/build-baidu.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.BAIDU_TABLES ?? 'scripts/.cache/baidu-tables.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'baidu';
const SOURCE_URL = 'https://cloud.baidu.com/doc/qianfan/s/wmh4sv6ya';

const slugName = (text) => String(text).toLowerCase().replace(/\s+/g, '-');

/** 「活动价：0.001 原价：0.002」取活动价，纯数字原样返回 */
function priceOf(text) {
  const raw = String(text ?? '').trim();
  if (!raw || raw === '-') return null;
  const activity = raw.match(/活动价[：:]\s*([0-9.]+)/);
  if (activity) return Number(activity[1]);
  const match = raw.match(/^([0-9]+(?:\.[0-9]+)?)/);
  return match ? Number(match[1]) : null;
}

/** 千 token 价折算成百万 token 价 */
function scale(price, unit) {
  if (price === null) return null;
  if (/千\s*tokens/i.test(unit ?? '')) return Number((price * 1000).toFixed(4));
  return price;
}

/** 子项 / 服务内容 -> 计费类型 / 时段 / 长度档 */
function parseItem(item) {
  const text = String(item ?? '');
  const kind = /命中缓存/.test(text) ? 'cached' : /输入/.test(text) ? 'input' : /输出/.test(text) ? 'output' : null;
  const period = /空闲/.test(text) ? '空闲时段（22:00–次日 8:00）' : /高峰/.test(text) ? '高峰时段（8:00–22:00）' : '';
  let condition = '';
  let ceiling = null;

  const range = text.match(/([0-9]+)\s*[kK]\s*<\s*输入\s*<=?\s*([0-9]+)\s*[kK]/) ?? text.match(/\(([0-9]+)k\s*,\s*([0-9]+)\]/i);
  const upper = text.match(/输入\s*<=?\s*([0-9]+)\s*[kK]/) ?? text.match(/\[\s*0\s*,\s*([0-9]+)\s*[kK]\s*\]/i);
  if (range) {
    condition = `输入 ${range[1]}K–${range[2]}K`;
    ceiling = Number(range[2]) * 1000;
  } else if (upper) {
    condition = `输入 ≤ ${upper[1]}K`;
    ceiling = Number(upper[1]) * 1000;
  }
  return { kind, period, condition, ceiling };
}

/** 分组标签（Qwen3.5）与具体规格（Qwen3.5-397B-A17B）同时出现时，用带参数规模的那一列 */
function resolveName(family, version) {
  const base = String(family ?? '').replace(/（.*?）/g, '').trim();
  const variant = String(version ?? '').trim();
  if (variant && /-[0-9.]+B/i.test(variant) && !new RegExp(`^${base}-[0-9.]+B`, 'i').test(base)) return variant;
  return base || variant;
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));

const groups = new Map();
const seen = new Set();
for (const rows of cache.tables ?? []) {
  const header = rows[0] ?? [];
  const col = (name) => header.findIndex((cell) => cell.includes(name));
  const nameCol = col('模型名称');
  const itemCol = col('子项');
  const priceCol = col('在线推理');
  const unitCol = col('单位');
  if (nameCol < 0 || itemCol < 0 || priceCol < 0) continue;

  for (const row of rows.slice(1)) {
    if (!/tokens/i.test(row[unitCol] ?? '')) continue; // 按页 / 按张计费的模型不并入
    const name = resolveName(row[nameCol], row[nameCol + 1]);
    const kindText = row[itemCol] ?? '';
    const kind = /命中缓存/.test(kindText) ? 'cached' : /输出/.test(kindText) ? 'output' : /输入/.test(kindText) ? 'input' : null;
    const conditionText = `${row[itemCol - 1] ?? ''} ${kindText}`.trim();
    const item = { ...parseItem(conditionText), kind };
    const price = scale(priceOf(row[priceCol]), row[unitCol]);
    if (!name || !item.kind || price === null) continue;

    const key = `${name}|${item.kind}|${item.period}|${item.condition}|${price}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (!groups.has(name)) groups.set(name, { name, entries: [], ceiling: null });
    const group = groups.get(name);
    group.entries.push({ ...item, price });
    if (item.ceiling) group.ceiling = Math.max(group.ceiling ?? 0, item.ceiling);
  }
}

const models = [];
for (const group of groups.values()) {
  const pick = (kind, period) =>
    group.entries.find((entry) => entry.kind === kind && entry.period === period && !entry.condition) ??
    group.entries.find((entry) => entry.kind === kind && entry.period === period);
  const baseInput = pick('input', '高峰时段（8:00–22:00）') ?? pick('input', '');
  if (!baseInput) continue;
  const baseOutput = pick('output', baseInput.period) ?? pick('output', '');
  const baseCached = pick('cached', baseInput.period) ?? pick('cached', '');

  const tiers = group.entries
    .filter((entry) => entry !== baseInput && entry.kind === 'input')
    .map((entry) => {
      const output =
        group.entries.find(
          (item) => item.kind === 'output' && item.period === entry.period && item.condition === entry.condition,
        ) ?? baseOutput;
      const cached = group.entries.find(
        (item) => item.kind === 'cached' && item.period === entry.period && item.condition === entry.condition,
      );
      return {
        condition: [entry.period, entry.condition].filter(Boolean).join(' · ') || '其它档位',
        input: entry.price,
        cachedInput: cached?.price ?? null,
        output: output?.price ?? null,
        unit: 'per_1m_tokens',
      };
    });

  const note = ['官方按元/千 tokens 公示，此处折算为元/百万 tokens。'];
  if (group.entries.some((entry) => entry.period)) {
    note.push('高峰时段 8:00–22:00，空闲时段 22:00–次日 8:00。');
  }

  models.push({
    id: `baidu-${slugName(group.name)}`,
    vendorId: VENDOR_ID,
    name: group.name,
    modelId: group.name.toLowerCase().replace(/\s+/g, '-'),
    contextLength: group.ceiling,
    category: 'chat',
    input: baseInput.price,
    cachedInput: baseCached?.price ?? null,
    output: baseOutput?.price ?? null,
    unit: 'per_1m_tokens',
    note: note.join(' '),
    sourceUrl: SOURCE_URL,
    ...(tiers.length ? { tiers } : {}),
  });
}

if (models.length < 8) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 8 个，未写入 ${TARGET}`);
  process.exit(1);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'baidu');
writeJsonIfChanged(TARGET, dataset, 'baidu');

console.log(`[build] 百度千帆 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models) {
  console.log(`   ${model.name} | ${model.input}/${model.cachedInput ?? '—'}/${model.output} | ${model.tiers?.length ?? 0} 档`);
}
