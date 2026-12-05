/**
 * 把阶跃星辰抓取结果合并进 src/data/pricing.json。
 *
 * 用法：node scripts/builders/build-stepfun.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.STEPFUN_TABLES ?? 'scripts/.cache/stepfun-tables.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'stepfun';
const SOURCE_URL = 'https://platform.stepfun.com/docs/zh/guides/pricing/details.md';

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-|-$/g, '');

const num = (text) => {
  const match = String(text ?? '').match(/([0-9]+(?:\.[0-9]+)?)/);
  return match ? Number(match[1]) : null;
};

/** step-3.7-flash -> Step-3.7-Flash；stepaudio-3-tts -> StepAudio-3-Tts */
function prettyName(modelId) {
  return modelId
    .split('-')
    .map((part, index) => {
      if (/^stepaudio$/i.test(part)) return 'StepAudio';
      if (/^step$/i.test(part)) return 'Step';
      if (index === 0) return part.charAt(0).toUpperCase() + part.slice(1);
      if (/^[0-9]/.test(part)) return part;
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join('-');
}

if (!existsSync(CACHE)) {
  console.warn('[build] 没有新的抓取结果，跳过本次写入，沿用现有数据');
  process.exit(0);
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));

const models = [];
const seen = new Set();
for (const table of cache.tables ?? []) {
  const header = table.rows[0] ?? [];
  const col = (name) => header.findIndex((cell) => cell.includes(name));
  const idCol = col('Model ID');
  const missCol = col('缓存未命中');
  const hitCol = col('缓存命中');
  const outCol = col('输出价格');
  if (idCol < 0 || missCol < 0 || outCol < 0) continue;

  const audioTable = /语音/.test(table.section);
  for (const row of table.rows.slice(1)) {
    const modelId = row[idCol];
    const input = num(row[missCol]);
    const output = num(row[outCol]);
    if (!modelId || input === null || output === null || seen.has(modelId)) continue;
    seen.add(modelId);

    models.push({
      id: `stepfun-${slug(modelId)}`,
      vendorId: VENDOR_ID,
      name: prettyName(modelId),
      modelId,
      category: audioTable ? 'multimodal' : /vision/i.test(modelId) ? 'vision' : 'chat',
      input,
      cachedInput: num(row[hitCol]),
      output,
      unit: 'per_1m_tokens',
      note: '阶跃星辰官方定价，单位为元/百万 tokens。',
      sourceUrl: SOURCE_URL,
    });
  }
}

if (models.length < 4) {
  console.warn(`::warning title=阶跃星辰抓取异常::仅解析到 ${models.length} 个模型，低于预期 4 个，本次跳过，沿用旧数据`);
  process.exit(0);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'stepfun');
writeJsonIfChanged(TARGET, dataset, 'stepfun');

console.log(`[build] 阶跃星辰 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models) console.log(`   ${model.name} | ${model.input}/${model.cachedInput ?? '—'}/${model.output}`);
