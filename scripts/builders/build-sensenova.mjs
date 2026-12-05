/**
 * 把商汤日日新抓取结果合并进 src/data/pricing.json。
 * 元/千 tokens ×1000 折算成元/百万 tokens；合并计价的模型输入价 = 输出价。
 *
 * 用法：node scripts/builders/build-sensenova.mjs
 */
import { readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.SENSENOVA_TABLES ?? 'scripts/.cache/sensenova-tables.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'sensenova';
const SOURCE_URL = 'https://www.sensecore.cn/help/docs/model-as-a-service/nova/pricing';

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-|-$/g, '');
const num = (text) => {
  const match = String(text ?? '').match(/([0-9]+(?:\.[0-9]+)?)/);
  return match ? Number(match[1]) : null;
};

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));

const models = [];
for (const rows of cache.tables ?? []) {
  const sample = rows[1] ?? [];
  const inputIdx = sample.findIndex((cell) => cell.includes('输入tokens'));
  const outputIdx = sample.findIndex((cell) => cell.includes('输出tokens') && !cell.includes('输入tokens'));
  if (inputIdx < 0) continue;

  for (const row of rows.slice(1)) {
    const rawName = row[0];
    if (!rawName) continue;
    const name = rawName.replace(/模型调用$/, '').trim();
    const merged = /输出tokens/.test(row[inputIdx] ?? '') || outputIdx < 0;
    const input = num(row[inputIdx + 1]);
    const output = merged ? input : num(row[outputIdx + 1]);
    if (input === null || output === null) continue;

    const note = ['官方按元/千 tokens 公示，此处折算为元/百万 tokens。'];
    if (merged) note.push('该模型输入与输出合并计价，取同一单价。');

    models.push({
      id: `sensenova-${slug(name.replace(/^SenseNova-/i, ''))}`,
      vendorId: VENDOR_ID,
      name,
      modelId: name,
      category: /vision|vlm/i.test(name) ? 'vision' : 'chat',
      input: Number((input * 1000).toFixed(4)),
      output: Number((output * 1000).toFixed(4)),
      unit: 'per_1m_tokens',
      note: note.join(' '),
      sourceUrl: SOURCE_URL,
    });
  }
}

if (models.length < 5) {
  console.error(`[build] 仅解析到 ${models.length} 个模型，低于预期 5 个，未写入 ${TARGET}`);
  process.exit(1);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'sensenova');
writeJsonIfChanged(TARGET, dataset, 'sensenova');

console.log(`[build] 商汤日日新 ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
for (const model of models) console.log(`   ${model.name} | ${model.input}/${model.output}`);
