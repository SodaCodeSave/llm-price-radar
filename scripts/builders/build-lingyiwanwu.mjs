/**
 * 把零一万物抓取结果合并进 src/data/pricing.json。
 * 官方只公示「价格/1M token」一个数，输入输出合并计费，因此输入价与输出价相同。
 *
 * 用法：node scripts/builders/build-lingyiwanwu.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.YI_ROWS ?? 'scripts/.cache/yi-rows.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'lingyiwanwu';
const SOURCE_URL = 'https://platform.lingyiwanwu.com/docs';

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function contextOf(text) {
  const match = String(text ?? '').match(/([0-9]+(?:\.[0-9]+)?)\s*([kKmM])/);
  if (!match) return null;
  return Math.round(Number(match[1]) * (/m/i.test(match[2]) ? 1_000_000 : 1000));
}

function priceOf(text) {
  const raw = String(text ?? '');
  if (/免费|free/i.test(raw)) return { value: 0, free: true };
  const match = raw.match(/[¥￥$]?\s*([0-9]+(?:\.[0-9]+)?)/);
  return match ? { value: Number(match[1]), free: false } : null;
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));

const models = [];
for (const row of cache.rows ?? []) {
  const [name, context, feature, scene, priceText] = row;
  if (!name || !/^yi-|^yi$/i.test(name)) continue;
  const price = priceOf(priceText);
  if (!price) continue;

  const note = ['官方按「价格/1M token」合并计价，输入与输出取同一单价。'];
  if (feature) note.push(feature);
  if (scene) note.push(scene);

  models.push({
    id: `yi-${slug(name)}`,
    vendorId: VENDOR_ID,
    name,
    modelId: name,
    contextLength: contextOf(context),
    category: /vision/i.test(name) ? 'vision' : 'chat',
    input: price.value,
    output: price.value,
    unit: 'per_1m_tokens',
    ...(price.free ? { free: true } : {}),
    tags: /智能路由/.test(feature ?? '') ? ['智能路由'] : undefined,
    note: note.join(' '),
    sourceUrl: SOURCE_URL,
  });
}

if (models.length < 2) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 2 个，未写入 ${TARGET}`);
  process.exit(1);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'lingyiwanwu');
writeJsonIfChanged(TARGET, dataset, 'lingyiwanwu');

console.log(`[build] 零一万物 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models) console.log(`   ${model.name} | ${model.contextLength ?? '—'} | ${model.input}`);
