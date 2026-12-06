/**
 * 从 Artificial Analysis 排行榜页面提取模型评测数据，生成离线快照。
 * 线上实时数据需要 AA API Key，快照用于无 Key 时兜底。
 *
 * 用法：node scripts/scrapers/fetch-aa.mjs [--debug-keys] [--html <path>]
 * 输出：src/data/aa-leaderboard.json
 */
import { existsSync, readFileSync } from 'node:fs';
import { signature, writeJsonIfChanged } from '../lib/idempotent.mjs';

const args = process.argv.slice(2);
const debugKeys = args.includes('--debug-keys');
const htmlArgIndex = args.indexOf('--html');
const htmlPath = htmlArgIndex >= 0 ? args[htmlArgIndex + 1] : null;

/** 输出页面原始字段诊断，不写入数据文件 */
function reportKeys(models) {
  const first = models[0] ?? {};
  console.log('[aa:debug] 首条模型顶层键：', Object.keys(first).sort().join(', '));
  for (const [key, value] of Object.entries(first)) {
    if (value && typeof value === 'object') {
      console.log(`[aa:debug] ${key} 嵌套键：`, Object.keys(value).sort().join(', '));
    }
  }
  const candidates = [
    'codingIndex',
    'mathIndex',
    'outputSpeed',
    'medianOutputTokensPerSecond',
    'timeToFirstToken',
    'timeToFirstAnswerToken',
    'medianTimeToFirstTokenSeconds',
  ];
  console.log('[aa:debug] 候选字段覆盖：');
  for (const key of candidates) {
    const count = models.filter((model) => model[key] !== null && model[key] !== undefined).length;
    console.log(`  ${key}: ${count}/${models.length}`);
  }
  console.log('[aa:debug] 分项分数覆盖：');
  for (const key of BENCHMARK_KEYS) {
    const count = models.filter((model) => model.scores?.[key] != null).length;
    console.log(`  scores.${key}: ${count}/${models.length}`);
  }
  console.log('[aa:debug] 首条原始记录：', JSON.stringify(first, null, 2).slice(0, 4000));
}

const TARGET = 'src/data/aa-leaderboard.json';
const URL = 'https://artificialanalysis.ai/leaderboards/models';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** 把 Next.js flight 数据里的转义字符串片段还原成可解析文本 */
function decodeFlightChunks(html) {
  const chunks = [];
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let match;
  while ((match = re.exec(html))) {
    try {
      chunks.push(JSON.parse(`"${match[1]}"`));
    } catch {
      /* 跳过无法解码的片段 */
    }
  }
  return chunks.join('');
}

/** 从文本中截取一个以 [ 开头的完整数组字面量 */
function extractArray(text, anchor) {
  const at = text.indexOf(anchor);
  if (at < 0) return null;
  let i = text.indexOf('[', at);
  if (i < 0) return null;
  const start = i;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function round(value, digits = 2) {
  return typeof value === 'number' && Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
}

/** AA 页面的分项原始分（0~1），键名沿用页面的 benchmark slug */
const BENCHMARK_KEYS = [
  'terminalbench-hard',
  'gpqa-diamond',
  'tau2-bench',
  'ifbench',
  'humanitys-last-exam',
  'critpt',
  'artificial-analysis-long-context-reasoning',
];

/** 抽取页面上实际存在的分项分数，缺失的键留 null */
function pickBenchmarks(scores) {
  if (!scores || typeof scores !== 'object') return null;
  const picked = {};
  let filled = false;
  for (const key of BENCHMARK_KEYS) {
    const value = round(scores[key], 4);
    picked[key] = value;
    if (value !== null) filled = true;
  }
  return filled ? picked : null;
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
const arrayText = extractArray(flight, 'initialModels":[');
if (!arrayText) throw new Error('未在页面数据中找到 initialModels');

const models = JSON.parse(arrayText);
if (debugKeys) {
  reportKeys(models);
  process.exit(0);
}

const snapshot = {
  schemaVersion: 1,
  source: 'Artificial Analysis 排行榜（页面快照）',
  sourceUrl: URL,
  fetchedAt: new Date().toISOString(),
  scoresUpdatedAt: null,
  models: models
    .filter((m) => m && m.name)
    .map((m) => ({
      id: m.id,
      name: m.name,
      shortName: m.shortName ?? m.name,
      creator: m.modelCreatorName ?? 'Unknown',
      slug: m.release?.slug ?? null,
      intelligenceIndex: round(m.intelligenceIndex, 1),
      codingIndex: round(m.codingIndex, 1),
      mathIndex: round(m.mathIndex, 1),
      contextWindow: m.contextWindowTokens ?? null,
      price1mInput: round(m.price1mInputTokens, 2),
      price1mOutput: round(m.price1mOutputTokens, 2),
      cacheHitPrice: round(m.cacheHitPrice, 3),
      outputSpeed: round(m.outputSpeed ?? m.medianOutputTokensPerSecond, 1),
      latencyFirstToken: round(
        m.timeToFirstToken ?? m.timeToFirstAnswerToken ?? m.medianTimeToFirstTokenSeconds,
        2,
      ),
      isReasoning: Boolean(m.isReasoning),
      openWeights: Boolean(m.isOpenWeights),
      parameters: m.parameters ?? null,
      omniscience: round(m.omniscience, 4),
      benchmarks: pickBenchmarks(m.scores),
    }))
    .sort((a, b) => (b.intelligenceIndex ?? -1) - (a.intelligenceIndex ?? -1)),
};

/** 只取评测相关字段做签名：价格或速度变动不算榜单更新 */
function scoreSignature(dataset) {
  const models = dataset?.models ?? [];
  return JSON.stringify(
    models.map((m) => [m.id, m.intelligenceIndex ?? null, m.benchmarks ?? null, m.omniscience ?? null]),
  );
}

const previous = existsSync(TARGET) ? JSON.parse(readFileSync(TARGET, 'utf8')) : null;
if (previous && signature(previous) === signature(snapshot)) snapshot.fetchedAt = previous.fetchedAt;

// 抓取时间每周都会变，但评测分数可能几个月不动；过期判断要看分数最近一次变化的日期
if (previous) {
  snapshot.scoresUpdatedAt =
    previous.scoresUpdatedAt && scoreSignature(previous) === scoreSignature(snapshot)
      ? previous.scoresUpdatedAt
      : snapshot.fetchedAt;
}

writeJsonIfChanged(TARGET, snapshot, 'aa');

const scored = snapshot.models.filter((m) => m.intelligenceIndex !== null).length;
console.log(`[aa] ${snapshot.models.length} 个模型，其中 ${scored} 个有智能指数 -> src/data/aa-leaderboard.json`);
console.log('[aa] 示例：');
for (const m of snapshot.models.slice(0, 5)) {
  console.log(`   ${m.name} | ${m.creator} | 智能指数 ${m.intelligenceIndex ?? '—'} | $${m.price1mInput ?? '—'} / $${m.price1mOutput ?? '—'}`);
}
