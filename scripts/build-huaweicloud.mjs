/**
 * 把华为云抓取结果解析成标准模型条目，并合并进 src/data/pricing.json。
 * 主时段 / 低 Token 档作为基准价，其余档位进 tiers。
 *
 * 用法：node scripts/build-huaweicloud.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const CACHE = process.env.HW_ROWS ?? 'scripts/.cache/hw-rows.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'huaweicloud';
const SOURCE_URL = 'https://support.huaweicloud.com/price-maas/price-maas-0002.html';

const PRICE_URL_NOTE = '按元/百万 tokens 计费；时段1 为 08:00–20:59，时段2 为 21:00–次日 07:59。';

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const num = (text) => {
  const value = String(text ?? '').trim();
  return /^[0-9.]+$/.test(value) ? Number(value) : null;
};

/** 分档条件转成可读文案 */
function conditionText(token, period) {
  if (/时段/.test(period)) {
    return /时段2/.test(period) ? '时段2（21:00–次日 07:59）' : '时段1（08:00–20:59）';
  }
  if (token && token !== '-') return `单次请求 ${token}`;
  return period || '其它档位';
}

/** 按模型名分组，保持抓取顺序 */
function groupRows(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (!/^[A-Za-z][A-Za-z0-9._-]+$/.test(row[0])) continue;
    if (!groups.has(row[0])) groups.set(row[0], []);
    groups.get(row[0]).push(row);
  }
  return groups;
}

/** 原厂图标：GLM 与 DeepSeek 走原厂品牌，盘古用渠道图标兜底 */
function originOf(name) {
  if (/^glm/i.test(name)) return { originVendor: '智谱', iconBrand: 'Zhipu' };
  if (/^deepseek/i.test(name)) return { originVendor: 'DeepSeek', iconBrand: 'DeepSeek' };
  return {};
}

function tagsOf(ability) {
  const tags = [];
  if (/深度思考/.test(ability)) tags.push('深度思考');
  if (/前缀缓存/.test(ability)) tags.push('前缀缓存');
  if (/图像理解/.test(ability)) tags.push('图像理解');
  if (/Function Call/.test(ability)) tags.push('Function Call');
  return tags;
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const groups = groupRows(cache.rows ?? []);
const meta = Object.fromEntries(
  Object.entries(cache.meta ?? {}).map(([key, value]) => [slug(key), value]),
);

const models = [];
for (const [name, rows] of groups) {
  const first = rows[0];
  const [cachedInput, input, output] = [num(first[4]), num(first[5]), num(first[6])];
  if (input === null || output === null) continue;

  const info = meta[slug(name)] ?? {};
  const ability = info.ability ?? '';
  const tiers = rows.slice(1).map((row) => ({
    condition: conditionText(row[2], row[3]),
    input: num(row[5]),
    cachedInput: num(row[4]),
    output: num(row[6]),
    unit: 'per_1m_tokens',
  }));

  const periodNote = rows.length > 1 ? ` ${PRICE_URL_NOTE}` : '';
  models.push({
    id: `hw-${slug(name)}`,
    vendorId: VENDOR_ID,
    name,
    modelId: slug(name),
    ...originOf(name),
    contextLength: info.contextLength ?? null,
    maxOutput: info.maxOutput ?? null,
    category: /深度思考/.test(ability) ? 'reasoning' : 'chat',
    input,
    cachedInput,
    output,
    unit: 'per_1m_tokens',
    tags: tagsOf(ability),
    note: `华为云 ModelArts Studio 预置模型。${periodNote}`,
    sourceUrl: SOURCE_URL,
    updatedAt: new Date().toISOString().slice(0, 10),
    ...(tiers.length ? { tiers } : {}),
  });
}

if (models.length < 5) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 5 个，判定为抓取异常，未写入 ${TARGET}`);
  process.exit(1);
}

const others = dataset.models.filter((m) => m.vendorId !== VENDOR_ID);
dataset.models = [...others, ...models];
dataset.generatedAt = new Date().toISOString();
writeFileSync(TARGET, JSON.stringify(dataset, null, 2) + '\n');

console.log(`[build] 华为云 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const m of models) {
  console.log(`   ${m.name} | 输入 ${m.input} 缓存 ${m.cachedInput ?? '—'} 输出 ${m.output} | ${m.tiers?.length ?? 0} 档`);
}
