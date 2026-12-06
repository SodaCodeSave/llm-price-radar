/**
 * 从 Artificial Analysis 的 Coding Agents 榜单页提取 Coding Agent Index。
 * AA 已停止发布模型级 Coding Index，编程能力现在按「模型 × harness」评分，
 * 这里落盘原始行，模型级聚合交给客户端用本地价格库匹配。
 *
 * 用法：node scripts/scrapers/fetch-aa-agents.mjs [--html <path>] [--debug-keys]
 * 输出：src/data/aa-coding-agents.json
 */
import { existsSync, readFileSync } from 'node:fs';
import { decodeFlightChunks, extractJsonBlock } from '../lib/next-flight.mjs';
import { signature, writeJsonIfChanged } from '../lib/idempotent.mjs';

const args = process.argv.slice(2);
const debugKeys = args.includes('--debug-keys');
const htmlArgIndex = args.indexOf('--html');
const htmlPath = htmlArgIndex >= 0 ? args[htmlArgIndex + 1] : null;

const TARGET = 'src/data/aa-coding-agents.json';
const URL = 'https://artificialanalysis.ai/agents/coding-agents';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** 页面把榜单拆在两个数组里：高亮的 8 条与其余全部行；锚点从数组括号开始 */
const ANCHORS = ['"rows":[', '"benchmarkRows":['];

function round(value, digits = 2) {
  return typeof value === 'number' && Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
}

/** 三个分项各占 1/3 权重，取各自的平均得分 */
function pickComponents(evals) {
  if (!Array.isArray(evals)) return null;
  const out = {};
  for (const item of evals) {
    const key = item?.datasetIndexName;
    if (!key) continue;
    out[key] = {
      label: item.evaluationDatasetSlug ?? key,
      weight: round(item.weight, 4),
      reward: round(item.mean?.reward, 4),
    };
  }
  return Object.keys(out).length ? out : null;
}

let html;
if (htmlPath) {
  html = readFileSync(htmlPath, 'utf8');
} else {
  const response = await fetch(URL, { headers: { 'user-agent': UA, 'accept-language': 'en' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  html = await response.text();
}

const flight = decodeFlightChunks(html);
const merged = new Map();
for (const anchor of ANCHORS) {
  const block = extractJsonBlock(flight, anchor);
  if (!block) continue;
  const rows = JSON.parse(block);
  if (!Array.isArray(rows)) continue;
  for (const row of rows) {
    if (!row?.id || merged.has(row.id)) continue;
    merged.set(row.id, row);
  }
}

if (!merged.size) throw new Error('未在页面数据里找到 Coding Agent 榜单行');

if (debugKeys) {
  const first = merged.values().next().value;
  console.log('[aa-agents:debug] 行数', merged.size);
  console.log('[aa-agents:debug] 字段：', Object.keys(first).sort().join(', '));
  console.log('[aa-agents:debug] mean：', Object.keys(first.mean ?? {}).sort().join(', '));
  process.exit(0);
}

/** 路由型 agent（多模型组合）的 model 字段为空，从展示名里取后半段兜底 */
function modelNameOf(row) {
  if (row.model?.name) return row.model.name;
  const label = row.displayLabel ?? '';
  const at = label.indexOf(' - ');
  return at > 0 ? label.slice(at + 3) : null;
}

const rows = [...merged.values()]
  .map((row) => ({
    id: row.id,
    agent: row.agentSlug ?? null,
    agentName: row.agentName ?? null,
    provider: row.provider ?? null,
    model: modelNameOf(row),
    label: row.displayLabel ?? null,
    /** 多模型组合的路由 agent，分数不代表单一模型 */
    isRouter: Boolean(row.isRouter),
    /** Coding Agent Index 原始值 0~1，展示时乘 100 */
    index: round(row.indexScore, 4),
    costPerTask: round(row.mean?.costUsd, 3),
    agentSeconds: round(row.mean?.agentWallTimeSec, 0),
    tokensPerTask: round(row.mean?.totalTokens, 0),
    cacheHitRate: round(row.mean?.cacheHitRate, 3),
    safetyRefusalRate: round(row.safety?.rate, 4),
    components: pickComponents(row.evals),
  }))
  .filter((row) => row.index !== null && row.model && row.label)
  .sort((a, b) => (b.index ?? -1) - (a.index ?? -1));

const snapshot = {
  schemaVersion: 1,
  source: 'Artificial Analysis Coding Agent Index',
  sourceUrl: URL,
  fetchedAt: new Date().toISOString(),
  /** 分项版本以首行记录的为准，全部行共享同一套评测 */
  components: sortedComponents(rows[0]?.components),
  rows,
};

/** 仅保留分项标签与权重，版本号在抓取时可能为空 */
function sortedComponents(components) {
  if (!components) return null;
  return Object.entries(components)
    .map(([key, value]) => ({ key, label: value.label, weight: value.weight }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

const previous = existsSync(TARGET) ? JSON.parse(readFileSync(TARGET, 'utf8')) : null;
if (previous && signature(previous) === signature(snapshot)) snapshot.fetchedAt = previous.fetchedAt;
writeJsonIfChanged(TARGET, snapshot, 'aa-agents');

console.log(`[aa-agents] ${rows.length} 条 harness × 模型组合 -> ${TARGET}`);
console.log('[aa-agents] 前 5：');
for (const row of rows.slice(0, 5)) {
  console.log(
    `   ${row.label} | 指数 ${(row.index * 100).toFixed(1)} | $${row.costPerTask ?? '—'}/任务`,
  );
}
