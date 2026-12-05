/**
 * 把抓取到的硅基流动价格行解析成标准模型条目，并合并进 src/data/pricing.json。
 *
 * 用法：node scripts/builders/build-siliconflow.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.SF_ROWS ?? 'scripts/.cache/sf-rows.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'siliconflow';

/** 模型 id 前缀 -> 原厂信息 */
const ORIGIN_RULES = [
  [/^deepseek-ai\//i, 'DeepSeek', 'DeepSeek'],
  [/^qwen\//i, 'Qwen', 'Qwen'],
  [/^(zai-org|thudm)\//i, '智谱', 'Zhipu'],
  [/^moonshotai\//i, '月之暗面', 'Moonshot'],
  [/^tencent\//i, '腾讯混元', 'Hunyuan'],
  [/^inclusionai\//i, '蚂蚁百灵', 'Ling'],
  [/^minimaxai\//i, 'MiniMax', 'MiniMax'],
  [/^bytedance-seed\//i, '字节跳动', 'ByteDance'],
  [/^meituan-longcat\//i, '美团', 'LongCat'],
  [/^baai\//i, '智源研究院', 'BAAI'],
  [/^paddlepaddle\//i, '百度', 'Baidu'],
  [/^(openmoss-team|openmoss)\//i, 'openmoss', 'OpenMOSS'],
  [/^tongyi-mai\//i, '通义', 'Qwen'],
  [/^xingchenagi\//i, '天翼 AI', 'Tianyi'],
  [/^stepfun-ai\//i, '阶跃星辰', 'Stepfun'],
  [/^baichuan\//i, '百川智能', 'Baichuan'],
  [/^01-ai\//i, '零一万物', 'Yi'],
  [/^meta-llama\//i, 'Meta', 'Meta'],
  [/^mistralai\//i, 'Mistral', 'Mistral'],
  [/^google\//i, 'Google', 'Gemini'],
  [/^openai\//i, 'OpenAI', 'OpenAI'],
];

const CATEGORY_HINTS = [
  [/embedding|bge|gte/i, 'embedding'],
  [/reranker|rerank/i, 'embedding'],
  [/ocr|vl-|vision|-vl/i, 'vision'],
  [/coder|code/i, 'code'],
  [/reason|r1|thinking|-z1/i, 'reasoning'],
];

/** 从模型链接的 target 参数取 model id */
function idFromHref(href) {
  if (!href) return '';
  const m = href.match(/[?&]target=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

function slug(input) {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function parseAmount(token) {
  const text = token.trim();
  if (!text) return null;
  if (/免费|free/i.test(text)) return 0;
  if (text === '-') return null;
  const m = text.match(/¥\s*([0-9.]+)/);
  return m ? Number(m[1]) : null;
}

/**
 * 页面有两种版式：老版把「标签」「金额」分行输出，新版会把它们黏在同一行
 * （如「费用发生时段: 0点～2点/8点～24点¥ 2.00」）。这里先按标签和金额切行，
 * 让下游解析逻辑对两种版式表现一致。
 */
function normalizeLines(raw) {
  return String(raw ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/¥/g, '\n¥')
    .replace(/(费用发生时段[:：]?|输入\s*\[)/g, '\n$1')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** 把行文本拆成 [标签, 值] 序列，一次金额算一项 */
function toItems(lines) {
  const items = [];
  let label = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^输入\s*\[/.test(line)) {
      label = line.replace(/^输入\s*/, '');
      continue;
    }
    if (/^费用发生时段/.test(line)) {
      label = line.replace(/^费用发生时段[:：]\s*/, '').trim();
      continue;
    }
    if (/¥|免费|^-$/.test(line)) {
      items.push({ label, value: line === '-' ? null : parseAmount(line) });
    }
  }
  // 未出现任何标签时，标签沿用上一项，视为单档
  return items;
}

/** 按标签把金额切成三值一组（输入 / 输出 / 缓存） */
function toGroups(items) {
  const groups = [];
  let current = null;
  for (const item of items) {
    const key = item.label ?? null;
    if (!current) {
      current = { condition: key, values: [] };
      groups.push(current);
      current.values.push(item.value);
      continue;
    }
    const sameLabel = current.condition === key;
    if (!sameLabel && current.values.length >= 1) {
      current = { condition: key, values: [] };
      groups.push(current);
    } else if (sameLabel && current.values.length >= 3) {
      current = { condition: key, values: [] };
      groups.push(current);
    }
    current.values.push(item.value);
  }
  return groups.filter((g) => g.values.length > 0);
}

function pickGroups(groups) {
  const shape = (g) => ({ input: g.values[0] ?? null, output: g.values[1] ?? null, cachedInput: g.values[2] ?? null });

  if (groups.length <= 1) {
    return { base: shape(groups[0]), tiers: [] };
  }

  const isRange = groups.some((g) => (g.condition ?? '').includes('['));
  let baseIndex = 0;
  if (isRange) {
    const low = groups.findIndex((g) => /^\[0\s*,/.test(g.condition ?? ''));
    baseIndex = low >= 0 ? low : 0;
  } else {
    // 时段价：以较高价那一档作为标准价，另一档作为分档
    let max = -Infinity;
    groups.forEach((g, i) => {
      const v = g.values[0] ?? 0;
      if (v > max) {
        max = v;
        baseIndex = i;
      }
    });
  }

  const base = shape(groups[baseIndex]);
  const tiers = groups
    .filter((_, i) => i !== baseIndex)
    .map((g) => ({
      condition: g.condition ? normalizeCondition(g.condition) : '其它档位',
      ...shape(g),
      unit: 'per_1m_tokens',
    }));

  return { base, tiers };
}

function normalizeCondition(condition) {
  if (/^\d/.test(condition) && condition.includes('点')) {
    return `费用发生时段 ${condition}`.replace('费用发生时段 费用发生时段', '费用发生时段');
  }
  return `输入 ${condition}`;
}

function detectCategory(modelId) {
  for (const [re, category] of CATEGORY_HINTS) if (re.test(modelId)) return category;
  return 'chat';
}

function mapOrigin(modelId) {
  for (const [re, label, icon] of ORIGIN_RULES) {
    if (re.test(modelId)) return { originVendor: label, iconBrand: icon };
  }
  return { originVendor: undefined, iconBrand: undefined };
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const models = [];
const skipped = [];

for (const row of cache.rows) {
  const raw = row.raw ?? '';
  // 按次 / 按秒 / 按字符计费的模型不进入 token 价格表
  if (/每图片|每秒|每千字符|每万字符/.test(raw)) {
    skipped.push(raw.split('\n')[0]);
    continue;
  }

  const lines = normalizeLines(raw);
  if (lines.length < 2) continue;

  const name = lines[0];
  const inlineId = lines[1] && /^[A-Za-z0-9][A-Za-z0-9._-]*\/\S+$/.test(lines[1]) ? lines[1] : '';
  const modelId = inlineId || idFromHref(row.href);
  if (!modelId || !modelId.includes('/')) continue;

  const items = toItems(lines.slice(inlineId ? 2 : 1));
  if (!items.length) continue;

  const groups = toGroups(items);
  if (!groups.length) continue;
  const { base, tiers } = pickGroups(groups);

  const isFree = base.input === 0 && (base.output === 0 || base.output === null);
  const category = detectCategory(modelId);
  const origin = mapOrigin(modelId);

  models.push({
    id: `sf-${slug(modelId)}`,
    vendorId: VENDOR_ID,
    name: name || modelId,
    modelId,
    ...(origin.originVendor ? { originVendor: origin.originVendor } : {}),
    ...(origin.iconBrand ? { iconBrand: origin.iconBrand } : {}),
    contextLength: null,
    category,
    input: base.input,
    cachedInput: base.cachedInput,
    output: base.output,
    unit: 'per_1m_tokens',
    ...(isFree ? { free: true } : {}),
    ...(tiers.length ? { tiers } : {}),
    tags: modelId.startsWith('Pro/') ? ['Pro 实例'] : undefined,
    sourceUrl: 'https://siliconflow.cn/pricing',
  });
}

// 合并进主数据集
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const existing = dataset.models.filter((m) => m.vendorId === VENDOR_ID).length;

/** 解析数量明显少于现有条目时视为抓取异常，保留原有数据不动，只告警不让工作流变红 */
const floor = Math.max(10, Math.floor(existing * 0.6));
if (models.length < floor) {
  console.warn(
    `::warning title=硅基流动抓取异常::仅解析到 ${models.length} 条，低于现有 ${existing} 条的 60%，本次跳过，沿用旧数据`,
  );
  console.warn(`[build] 原始行样例（共 ${cache.rows.length} 条）：`);
  for (const row of cache.rows.slice(0, 2)) console.warn(`   ${JSON.stringify((row.raw ?? '').slice(0, 300))}`);
  process.exit(0);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'siliconflow');
writeJsonIfChanged(TARGET, dataset, 'siliconflow');

console.log(`[build] 硅基流动 ${models.length} 条 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
console.log(`[build] 跳过按次计费模型 ${skipped.length} 个：${[...new Set(skipped)].slice(0, 8).join('、')}…`);
