/**
 * 把 pricing.json 拆成两份前端数据：
 * 1. public/data/pricing-core.json：首屏列表与筛选需要的字段（aiMeta 只保留参数规模）
 * 2. details/<vendorId>.json：详情面板才用到的模型画像与备注，打开详情时按平台懒加载
 *
 * 产物均为构建期生成，已在 .gitignore 中忽略，源数据仍以 pricing.json 为准。
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'src/data/pricing.json');
const DETAIL_DIR = path.join(ROOT, 'src/data/details');
const PUBLIC_DATA_DIR = path.join(ROOT, 'public/data');

if (!existsSync(SOURCE)) {
  console.error('[split-data] 找不到 src/data/pricing.json');
  process.exit(1);
}

const dataset = JSON.parse(readFileSync(SOURCE, 'utf8'));
const models = Array.isArray(dataset.models) ? dataset.models : [];

const coreModels = models.map((model) => {
  const { aiMeta, note, ...rest } = model;
  // 卡片、参数筛选与排序只需要参数规模，其余画像留给详情按需加载
  return {
    ...rest,
    aiMeta: aiMeta?.params ? { params: aiMeta.params } : null,
  };
});

const corePayload = JSON.stringify({ ...dataset, models: coreModels });

/* 首屏按静态资源拉取：可重试、可本地缓存、可交给 Service Worker 预热 */
mkdirSync(PUBLIC_DATA_DIR, { recursive: true });
writeFileSync(path.join(PUBLIC_DATA_DIR, 'pricing-core.json'), corePayload);

rmSync(DETAIL_DIR, { recursive: true, force: true });
mkdirSync(DETAIL_DIR, { recursive: true });

const buckets = new Map();
for (const model of models) {
  if (!model.aiMeta && !model.note) continue;
  const bucket = buckets.get(model.vendorId) ?? {};
  bucket[model.id] = { aiMeta: model.aiMeta ?? null, note: model.note ?? '' };
  buckets.set(model.vendorId, bucket);
}

for (const [vendorId, entries] of buckets) {
  writeFileSync(
    path.join(DETAIL_DIR, `${vendorId}.json`),
    JSON.stringify({ generatedAt: dataset.generatedAt ?? null, entries }),
  );
}

const kb = (file) => `${(statSync(file).size / 1024).toFixed(0)}KB`;
console.log(
  `[split-data] 首屏数据 ${kb(path.join(PUBLIC_DATA_DIR, 'pricing-core.json'))} · 详情 ${buckets.size} 个平台 · 源 ${models.length} 条`,
);
