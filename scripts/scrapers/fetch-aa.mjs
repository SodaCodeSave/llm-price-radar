/**
 * 从 Artificial Analysis 排行榜页面提取模型评测数据，生成离线快照。
 * 线上实时数据需要 AA API Key，快照用于无 Key 时兜底。
 *
 * 用法：node scripts/scrapers/fetch-aa.mjs
 * 输出：src/data/aa-leaderboard.json
 */
import { existsSync, readFileSync } from 'node:fs';
import { signature, writeJsonIfChanged } from '../lib/idempotent.mjs';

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

const response = await fetch(URL, { headers: { 'user-agent': UA, 'accept-language': 'en' } });
if (!response.ok) throw new Error(`HTTP ${response.status}`);
const html = await response.text();

const flight = decodeFlightChunks(html);
const arrayText = extractArray(flight, 'initialModels":[');
if (!arrayText) throw new Error('未在页面数据中找到 initialModels');

const models = JSON.parse(arrayText);
const snapshot = {
  schemaVersion: 1,
  source: 'Artificial Analysis 排行榜（页面快照）',
  sourceUrl: URL,
  fetchedAt: new Date().toISOString(),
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
      outputSpeed: round(m.medianOutputTokensPerSecond, 1),
      latencyFirstToken: round(m.medianTimeToFirstTokenSeconds, 2),
      isReasoning: Boolean(m.isReasoning),
      openWeights: Boolean(m.isOpenWeights),
      parameters: m.parameters ?? null,
    }))
    .sort((a, b) => (b.intelligenceIndex ?? -1) - (a.intelligenceIndex ?? -1)),
};

const previous = existsSync(TARGET) ? JSON.parse(readFileSync(TARGET, 'utf8')) : null;
if (previous && signature(previous) === signature(snapshot)) snapshot.fetchedAt = previous.fetchedAt;
writeJsonIfChanged(TARGET, snapshot, 'aa');

const scored = snapshot.models.filter((m) => m.intelligenceIndex !== null).length;
console.log(`[aa] ${snapshot.models.length} 个模型，其中 ${scored} 个有智能指数 -> src/data/aa-leaderboard.json`);
console.log('[aa] 示例：');
for (const m of snapshot.models.slice(0, 5)) {
  console.log(`   ${m.name} | ${m.creator} | 智能指数 ${m.intelligenceIndex ?? '—'} | $${m.price1mInput ?? '—'} / $${m.price1mOutput ?? '—'}`);
}
