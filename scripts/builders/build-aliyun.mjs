/**
 * 把阿里百炼抓取结果合并进 src/data/pricing.json。
 * 官方按「元/百万 Token」公示：输入一列，输出可能再分非思考 / 思考两列（取后者）。
 * 同一模型的长度分档以第一档为基准，其余进 tiers；只保留「全球」地域。
 *
 * 用法：node scripts/builders/build-aliyun.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.ALIYUN_TABLES ?? 'scripts/.cache/aliyun-tables.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'aliyun';
const SOURCE_URL = 'https://help.aliyun.com/zh/model-studio/model-pricing';

const num = (text) => {
  const match = String(text ?? '').match(/([0-9]+(?:\.[0-9]+)?)/);
  return match ? Number(match[1]) : null;
};

/** 单元格里可能带注释与字面量 \n，模型名只取第一段 */
const cleanName = (text) =>
  String(text ?? '')
    .replace(/\\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')[0];

const isRange = (text) => /Token/i.test(text) && /[<≤>]/.test(text);

function contextOf(range) {
  const upper = String(range ?? '').match(/[≤<]=?\s*([0-9]+(?:\.[0-9]+)?)\s*([kKmM])/);
  if (!upper) return null;
  return Math.round(Number(upper[1]) * (/m/i.test(upper[2]) ? 1_000_000 : 1000));
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));

const groups = new Map();
const seen = new Set();
for (const rows of cache.tables ?? []) {
  const header = rows[0] ?? [];
  const inputCol = header.findIndex((cell) => cell.includes('输入单价'));
  const hasRegion = header.some((cell) => cell.includes('服务部署范围'));
  const hasSubHeader = rows.some((row) => /^非思考模式/.test(row[0] ?? ''));
  const outCol = inputCol + (hasSubHeader ? 2 : 1);
  if (inputCol < 0) continue;

  let current = null;
  for (const row of rows.slice(1)) {
    if (/^(非思考模式|思考模式)/.test(row[0] ?? '')) continue;

    let name;
    let region;
    let range;
    let input;
    let output;

    if (isRange(row[0])) {
      // 续行：只有长度档与价格（输入 / 非思考输出 / 思考输出）
      if (!current) continue;
      name = current.name;
      region = current.region;
      range = row[0];
      const prices = row.slice(1).map(num).filter((value) => value !== null);
      input = prices[0];
      output = prices.length > 1 ? prices[prices.length - 1] : undefined;
    } else {
      name = cleanName(row[0]);
      if (!name || /^(模型|Model)/i.test(name)) continue;
      region = hasRegion ? row[1] ?? '' : '';
      range = row[1 + (hasRegion ? 1 : 0)];
      input = num(row[inputCol]);
      output = num(row[outCol]) ?? (hasSubHeader ? num(row[inputCol + 1]) : null);
      current = { name, region };
    }

    if (!name || (region && !/全球/.test(region))) continue;
    if (input === null || input === undefined || output === null || output === undefined) continue;

    const key = `${name}|${range}|${input}|${output}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (!groups.has(name)) groups.set(name, { name, entries: [] });
    groups.get(name).entries.push({ range, input, output });
  }
}

const models = [];
for (const group of groups.values()) {
  const base = group.entries[0];
  if (!base) continue;
  const tiers = group.entries.slice(1).map((entry) => ({
    condition: `输入 ${entry.range}`,
    input: entry.input,
    output: entry.output,
    unit: 'per_1m_tokens',
  }));

  models.push({
    id: `aliyun-${group.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-')}`,
    vendorId: VENDOR_ID,
    name: group.name,
    modelId: group.name,
    contextLength: base.range ? contextOf(base.range) : null,
    category: /vl|vision|omni/i.test(group.name) ? 'vision' : 'chat',
    input: base.input,
    output: base.output,
    unit: 'per_1m_tokens',
    ...(tiers.length ? { tiers } : {}),
    note: '阿里云百炼官方价，单位为元/百万 Token；仅收录「全球」地域。',
    sourceUrl: SOURCE_URL,
  });
}

if (models.length < 5) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 5 个，未写入 ${TARGET}`);
  process.exit(1);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'aliyun');
writeJsonIfChanged(TARGET, dataset, 'aliyun');

console.log(`[build] 阿里百炼 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models.slice(0, 12)) {
  console.log(`   ${model.name} | ${model.input}/${model.output} | ${model.tiers?.length ?? 0} 档`);
}
