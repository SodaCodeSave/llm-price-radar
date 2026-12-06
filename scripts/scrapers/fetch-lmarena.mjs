/**
 * 从 LMArena 官方排行榜数据集提取编程、数学与综合竞技分，生成离线快照。
 * 只保留能与本地价格库同款匹配的模型，避免无意义的跨库噪音。
 *
 * 用法：node scripts/scrapers/fetch-lmarena.mjs [--debug-keys]
 * 输出：src/data/lmarena.json
 */
import { existsSync, readFileSync } from 'node:fs';
import { signature, writeJsonIfChanged } from '../lib/idempotent.mjs';

const TARGET = 'src/data/lmarena.json';
const PRICING = 'src/data/pricing.json';
const DATASET = 'lmarena-ai/leaderboard-dataset';
const ENDPOINT = 'https://datasets-server.huggingface.co/filter';
const SOURCE_URL = `https://huggingface.co/datasets/${DATASET}`;
const CATEGORIES = ['overall', 'coding', 'math'];

const args = process.argv.slice(2);
const debugKeys = args.includes('--debug-keys');

/** 与 src/lib/pricing.ts 的 normalizeModelKey 保持同一套归一化规则 */
const KEY_NOISE = [
  'free',
  'preview',
  'latest',
  'beta',
  'exp',
  'default',
  'fallback',
  'thinking',
  'nonthinking',
  'eco',
  'economy',
  '正式版',
  '稳定版',
  '限时',
  '即将下线',
];

function normalizeModelKey(raw) {
  let key = String(raw ?? '').toLowerCase();
  if (!key.trim()) return '';
  key = key.split('/').pop() ?? key;
  key = key.replace(/[（(\[][^）)\]]*[）)\]]/g, '-');
  key = key.replace(/[^a-z0-9]+/g, '-');
  key = key.replace(/(^|-)(\d{4}|\d{6}|\d{8})(?=-|$)/g, '$1');
  key = key.replace(new RegExp(`(^|-)(${KEY_NOISE.join('|')})(?=-|$)`, 'g'), '$1');
  key = key.replace(/[^a-z0-9]/g, '');
  return key.length >= 3 ? key : '';
}

function round(value, digits = 1) {
  return typeof value === 'number' && Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
}

/** 分页拉取单个类别的排行榜行，同时返回该类别在全榜的条目总数 */
async function fetchCategory(category) {
  const rows = [];
  let total = 0;
  for (let offset = 0; offset === 0 || rows.length < total; offset += 100) {
    const params = new URLSearchParams({
      dataset: DATASET,
      config: 'text',
      split: 'latest',
      where: `"category"='${category}'`,
      offset: String(offset),
      length: '100',
    });
    let response;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      response = await fetch(`${ENDPOINT}?${params}`, {
        headers: { 'accept': 'application/json' },
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok || response.status === 404) break;
      await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
    }
    if (!response?.ok) throw new Error(`LMArena ${category} HTTP ${response?.status ?? '未知'}`);
    const payload = await response.json();
    const batch = Array.isArray(payload.rows) ? payload.rows : [];
    total = Math.max(total, Number(payload.num_rows_total ?? 0));
    if (!batch.length) break;
    rows.push(...batch.map((item) => item.row));
    if (batch.length < 100) break;
  }
  return { rows, total };
}

/** 本地价格库的同款键集合 */
function localKeys() {
  const dataset = JSON.parse(readFileSync(PRICING, 'utf8'));
  const keys = new Set();
  for (const model of dataset.models ?? []) {
    for (const name of [model.name, String(model.modelId ?? '').split('/').pop() ?? '']) {
      const key = normalizeModelKey(name);
      if (key) keys.add(key);
    }
  }
  return keys;
}

/** 同款模型不同档位取综合分最高的一档，其余档位只记录档位名 */
function mergeRows(rowsByCategory, keys) {
  const buckets = new Map();
  for (const [category, rows] of Object.entries(rowsByCategory)) {
    for (const row of rows) {
      const key = normalizeModelKey(row.model_name);
      if (!key || !keys.has(key)) continue;
      if (!buckets.has(key)) buckets.set(key, { key, scores: {}, variants: new Set() });
      const bucket = buckets.get(key);
      bucket.variants.add(row.model_name);
      const rating = round(row.rating);
      if (rating === null) continue;
      const previous = bucket.scores[category];
      if (!previous || rating > previous.rating) {
        bucket.scores[category] = {
          rating,
          rank: Number.isFinite(row.rank) ? Math.round(row.rank) : null,
          votes: Number.isFinite(row.vote_count) ? Math.round(row.vote_count) : null,
          name: row.model_name,
          organization: row.organization ?? '',
          publishDate: row.leaderboard_publish_date ?? null,
        };
      }
    }
  }

  const models = [];
  for (const bucket of buckets.values()) {
    const base = bucket.scores.overall ?? bucket.scores.coding ?? bucket.scores.math;
    if (!base) continue;
    models.push({
      key: bucket.key,
      name: base.name,
      organization: base.organization,
      overall: bucket.scores.overall?.rating ?? null,
      coding: bucket.scores.coding?.rating ?? null,
      math: bucket.scores.math?.rating ?? null,
      overallRank: bucket.scores.overall?.rank ?? null,
      codingRank: bucket.scores.coding?.rank ?? null,
      mathRank: bucket.scores.math?.rank ?? null,
      votes: base.votes,
      publishDate: base.publishDate,
      variants: [...bucket.variants].sort(),
    });
  }
  return models.sort(
    (a, b) => (b.overall ?? -1) - (a.overall ?? -1) || a.key.localeCompare(b.key),
  );
}

const rowsByCategory = {};
let totalModels = 0;
for (const category of CATEGORIES) {
  const { rows, total } = await fetchCategory(category);
  rowsByCategory[category] = rows;
  totalModels = Math.max(totalModels, total);
  console.log(`[lmarena] ${category} ${rows.length} 行 / 全榜 ${total}`);
}

if (debugKeys) {
  const first = rowsByCategory.overall[0]?.row ?? {};
  console.log('[lmarena:debug] 字段：', Object.keys(first).sort().join(', '));
  console.log('[lmarena:debug] 首行：', JSON.stringify(first, null, 2));
  process.exit(0);
}

const models = mergeRows(rowsByCategory, localKeys());
const publishDates = models.map((model) => model.publishDate).filter(Boolean).sort();
const previous = existsSync(TARGET) ? JSON.parse(readFileSync(TARGET, 'utf8')) : null;
const snapshot = {
  schemaVersion: 1,
  source: 'LMArena Leaderboard Dataset',
  sourceUrl: SOURCE_URL,
  fetchedAt: new Date().toISOString(),
  publishDate: publishDates.at(-1) ?? null,
  scoreScale: 'arena-rating',
  /** 全榜条目数，用于把 rank 还原成「第 x / 全榜 y」而不是已过滤后的条数 */
  totalModels: totalModels || null,
  models,
};
if (previous && signature(previous) === signature(snapshot)) snapshot.fetchedAt = previous.fetchedAt;
writeJsonIfChanged(TARGET, snapshot, 'lmarena');

for (const category of CATEGORIES.slice(1)) {
  const count = models.filter((model) => model[category] !== null).length;
  console.log(`[lmarena] ${category} 覆盖 ${count} 款本地模型`);
}
console.log(`[lmarena] 评测日期 ${snapshot.publishDate ?? '未知'} -> ${TARGET}`);
