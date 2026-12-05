/**
 * 把腾讯云 TokenHub 抓取结果解析成标准模型条目，并合并进 src/data/pricing.json。
 * 峰谷价以高峰时段为基准、空闲时段进 tiers；长度分档以低档为基准。
 *
 * 用法：node scripts/build-tokenhub.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const CACHE = process.env.TH_ROWS ?? 'scripts/.cache/th-rows.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'tokenhub';
const SOURCE_URL = 'https://cloud.tencent.com/document/product/1823/130055';

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const num = (text) => {
  const value = String(text ?? '').trim();
  return /^[0-9.]+$/.test(value) ? Number(value) : null;
};

/** 官网未在上表给出的上下文/标签等元数据，按 model 名兜底 */
const EXTRA = {
  'hy4-flash': {
    contextLength: 1000000,
    category: 'reasoning',
    tags: ['1M 上下文', '视觉理解'],
    note: '发布期 5 折优惠已于 2026-11-30 结束，现按目录价结算。',
  },
  hy4: {
    contextLength: 1000000,
    category: 'reasoning',
    tags: ['1M 上下文', 'Agent'],
    note: '2026-12-31 前按 5 折结算。',
  },
  'hy4-preview': { contextLength: 1000000, category: 'reasoning', tags: ['1M 上下文', '预览版'] },
  hy3: { category: 'chat', tags: ['高性价比'] },
  'deepseek/deepseek-flash': {
    contextLength: 1000000,
    category: 'reasoning',
    tags: ['原厂直供', '1M 上下文'],
  },
  'glm-5.3-flash': { category: 'vision', tags: ['视觉理解'] },
  'kimi-k3.1-pro': { contextLength: 1000000, category: 'reasoning', tags: ['1M 上下文', '长程 Agent'] },
  'minimax-m3.1-flash': { category: 'multimodal' },
  'step-5': { category: 'reasoning' },
};

/** 原厂图标：按名称前缀映射 */
function originOf(name) {
  if (/^hy|^hunyuan|^mimo/i.test(name)) return { originVendor: '腾讯混元', iconBrand: 'Hunyuan' };
  if (/^deepseek/i.test(name)) return { originVendor: 'DeepSeek', iconBrand: 'DeepSeek' };
  if (/^glm/i.test(name)) return { originVendor: '智谱', iconBrand: 'Zhipu' };
  if (/^kimi/i.test(name)) return { originVendor: 'Kimi', iconBrand: 'Kimi' };
  if (/^minimax/i.test(name)) return { originVendor: 'MiniMax', iconBrand: 'Minimax' };
  if (/^step/i.test(name)) return { originVendor: '阶跃星辰', iconBrand: 'Stepfun' };
  if (/^qwen/i.test(name)) return { originVendor: '千问', iconBrand: 'Qwen' };
  return {};
}

/** 分档条件文案 */
function conditionOf(row) {
  const period = row[3] ?? '';
  const token = row[2] ?? '';
  if (/空闲/.test(period)) return '空闲时段（工作日 9:00–12:00、14:00–18:00 之外，周末全天）';
  if (/高峰/.test(period)) return '高峰时段';
  if (token && token !== '-') return token;
  return '其它档位';
}

/** 空名行归到上一个模型；一行一档 */
function groupRows(rows) {
  const groups = [];
  let current = null;
  for (const row of rows) {
    const name = row[0]?.trim();
    if (name && !['模型名称', 'model'].includes(name)) {
      current = { name, model: row[1]?.trim() || slug(name), rows: [] };
      groups.push(current);
    }
    if (current && num(row[4]) !== null && num(row[5]) !== null) current.rows.push(row);
  }
  return groups;
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const groups = groupRows(cache.rows ?? []);

const models = [];
const usedIds = new Set();
for (const group of groups) {
  if (!group.rows.length) continue;

  let rows = group.rows;
  // 峰谷价：以高峰时段为基准，空闲时段进 tiers
  const peak = rows.filter((row) => /高峰/.test(row[3] ?? ''));
  if (peak.length) rows = [...peak, ...rows.filter((row) => !/高峰/.test(row[3] ?? ''))];

  const first = rows[0];
  const input = num(first[4]);
  const output = num(first[5]);
  if (input === null || output === null) continue;

  const extra = EXTRA[group.model] ?? {};
  const tiers = rows.slice(1).map((row) => ({
    condition: conditionOf(row),
    input: num(row[4]),
    cachedInput: num(row[6]),
    output: num(row[5]),
    unit: 'per_1m_tokens',
  }));

  const notes = [];
  const write5m = num(first[7]);
  const write1h = num(first[8]);
  if (write5m !== null && write1h !== null) {
    notes.push(`缓存写入另计：5 分钟 ${write5m} 元、1 小时 ${write1h} 元每百万 tokens。`);
  }
  if (rows.length > 1) notes.push('广州地域刊例价，分档见 tiers。');
  if (extra.note) notes.unshift(extra.note);

  let id = `th-${slug(group.name)}`;
  if (usedIds.has(id)) {
    const modelSlug = slug(group.model).replace(/^deepseek-/, '');
    id = `${id}-${modelSlug.split('-').slice(-1)[0] || 'alt'}`;
    let suffix = 2;
    while (usedIds.has(id)) id = `${id}-${suffix++}`;
  }
  usedIds.add(id);

  models.push({
    id,
    vendorId: VENDOR_ID,
    name: group.name,
    modelId: group.model,
    ...originOf(group.name),
    ...(extra.contextLength ? { contextLength: extra.contextLength } : {}),
    ...(extra.category ? { category: extra.category } : { category: 'chat' }),
    input,
    cachedInput: num(first[6]),
    output,
    unit: 'per_1m_tokens',
    ...(extra.tags ? { tags: extra.tags } : {}),
    ...(notes.length ? { note: notes.join('') } : {}),
    sourceUrl: SOURCE_URL,
    updatedAt: new Date().toISOString().slice(0, 10),
    ...(tiers.length ? { tiers } : {}),
  });
}

if (models.length < 10) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 10 个，判定为抓取异常，未写入 ${TARGET}`);
  process.exit(1);
}

const others = dataset.models.filter((m) => m.vendorId !== VENDOR_ID);
dataset.models = [...others, ...models];
dataset.generatedAt = new Date().toISOString();
writeFileSync(TARGET, JSON.stringify(dataset, null, 2) + '\n');

console.log(`[build] TokenHub ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const m of models.filter((m) => m.tiers?.length)) {
  console.log(`   ${m.name} | 基准 ${m.input}/${m.output} | tiers: ${m.tiers.map((t) => t.condition).join('、')}`);
}
