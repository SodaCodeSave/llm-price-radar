/**
 * 把小米 MiMo 抓取结果合并进 src/data/pricing.json。
 * 实时推理为基准价，批量推理（五折）进 tiers；美元表与联网服务不并入。
 *
 * 用法：node scripts/builders/build-mimo.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.MIMO_ROWS ?? 'scripts/.cache/mimo-tables.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'mimo';
const SOURCE_URL = 'https://platform.xiaomimimo.com/docs/pricing';

const num = (text) => {
  const match = String(text ?? '').match(/([0-9]+(?:\.[0-9]+)?)/);
  return match ? Number(match[1]) : null;
};
const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-|-$/g, '');

if (!existsSync(CACHE)) {
  console.warn('[build] 没有新的抓取结果，跳过本次写入，沿用现有数据');
  process.exit(0);
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const rows = cache.rows ?? [];
const header = rows[0] ?? [];
const col = (name) => header.findIndex((cell) => cell.includes(name));
const nameCol = col('模型名称');
const hitCol = col('命中缓存');
const missCol = col('未命中缓存');
const outCol = col('输出');

const groups = new Map();
let mode = '';
for (const row of rows.slice(1)) {
  const hasMode = row.length > 4;
  const type = hasMode ? row[0] : mode;
  const name = (hasMode ? row[1] : row[0])?.trim();
  mode = type;
  if (!name || !/^mimo-/i.test(name)) continue;

  const offset = hasMode ? 0 : 1;
  const input = num(row[missCol - offset]);
  const output = num(row[outCol - offset]);
  if (input === null || output === null) continue;

  if (!groups.has(name)) groups.set(name, { name, entries: [] });
  groups.get(name).entries.push({
    type,
    input,
    cachedInput: num(row[hitCol - offset]),
    output,
  });
}

const models = [];
for (const group of groups.values()) {
  const base = group.entries.find((entry) => /实时/.test(entry.type)) ?? group.entries[0];
  const tiers = group.entries
    .filter((entry) => entry !== base)
    .map((entry) => ({
      condition: /批量/.test(entry.type) ? '批量推理（五折）' : entry.type || '其它档位',
      input: entry.input,
      cachedInput: entry.cachedInput,
      output: entry.output,
      unit: 'per_1m_tokens',
    }));

  models.push({
    id: `mimo-${slug(group.name)}`,
    vendorId: VENDOR_ID,
    name: group.name,
    modelId: group.name,
    category: 'chat',
    input: base.input,
    cachedInput: base.cachedInput,
    output: base.output,
    unit: 'per_1m_tokens',
    ...(tiers.length ? { tiers } : {}),
    note: '小米 MiMo 官方按量计费，单位为元/百万 tokens；缓存写入限时免费，联网搜索按次另计。',
    sourceUrl: SOURCE_URL,
  });
}

if (models.length < 3) {
  console.warn(`::warning title=小米 MiMo 抓取异常::仅解析到 ${models.length} 个模型，低于预期 3 个，本次跳过，沿用旧数据`);
  process.exit(0);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'mimo');
writeJsonIfChanged(TARGET, dataset, 'mimo');

console.log(`[build] 小米 MiMo ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models) {
  console.log(`   ${model.name} | ${model.input}/${model.cachedInput ?? '—'}/${model.output} | ${model.tiers?.length ?? 0} 档`);
}
