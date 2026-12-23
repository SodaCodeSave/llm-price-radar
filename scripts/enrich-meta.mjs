/**
 * 用 Tavily / DuckDuckGo 搜索与可配置的 OpenAI 兼容模型补充模型元数据。
 *
 * 用法：node scripts/enrich-meta.mjs [--limit N] [--budget-ms N] [--refresh] [--dry-run] [--only vendorId]
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { signature, writeJsonIfChanged } from './lib/idempotent.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = process.env.PRICING_TARGET ?? path.join(ROOT, 'src/data/pricing.json');
const CACHE_PATH = process.env.AI_META_CACHE ?? path.join(ROOT, 'src/data/model-meta.json');
const CONFIG_PATH = process.env.AI_META_CONFIG ?? path.join(ROOT, 'scripts/ai-meta.config.json');

const argv = process.argv.slice(2);
const has = (name) => argv.includes(`--${name}`);
const arg = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};

const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
const taxonomy = config.taxonomy;
const runtime = config.runtime;
const search = config.search ?? {};
const searchCfg = {
  provider: String(process.env.SEARCH_PROVIDER ?? search.provider ?? 'auto').toLowerCase(),
  order: Array.isArray(search.order) ? search.order : ['tavily', 'duckduckgo'],
  count: Number(process.env.SEARCH_COUNT ?? search.count) || 6,
  query: search.query,
  tavily: {
    ...search.tavily,
    baseUrl: process.env.TAVILY_BASE_URL ?? search.tavily?.baseUrl ?? 'https://api.tavily.com',
    apiKey: process.env.TAVILY_API_KEY ?? '',
  },
  duckduckgo: {
    ...search.duckduckgo,
    baseUrl: process.env.DUCKDUCKGO_BASE_URL ?? search.duckduckgo?.baseUrl ?? 'https://html.duckduckgo.com',
    endpoints: Array.isArray(search.duckduckgo?.endpoints) ? search.duckduckgo.endpoints : ['/html/', '/lite/'],
  },
  deepseek: {
    ...search.deepseek,
    baseUrl: process.env.DEEPSEEK_SEARCH_BASE_URL ?? search.deepseek?.baseUrl ?? '',
    apiKey: process.env.DEEPSEEK_API_KEY ?? '',
  },
};
const llmCfg = {
  ...config.llm,
  baseUrl: process.env.LLM_BASE_URL ?? config.llm.baseUrl ?? '',
  apiKey: process.env.LLM_API_KEY ?? '',
  model: process.env.LLM_MODEL ?? config.llm.model ?? '',
};

/** 各家搜索源的就绪判断：DuckDuckGo 免密钥，其余需要对应 API Key */
const SEARCH_PROVIDERS = {
  tavily: { key: () => searchCfg.tavily.apiKey },
  duckduckgo: { key: () => 'anonymous' },
  deepseek: { key: () => searchCfg.deepseek.apiKey },
};

function providerChain() {
  const order = searchCfg.provider === 'auto' ? searchCfg.order : [searchCfg.provider];
  const chain = [];
  for (const name of order.map((item) => String(item).toLowerCase())) {
    if (!SEARCH_PROVIDERS[name] || chain.includes(name)) continue;
    if (!SEARCH_PROVIDERS[name].key()) continue;
    chain.push(name);
  }
  return chain;
}

const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const cache = existsSync(CACHE_PATH)
  ? JSON.parse(readFileSync(CACHE_PATH, 'utf8'))
  : { schemaVersion: 1, generatedAt: null, entries: {} };
if (!cache.entries || typeof cache.entries !== 'object') cache.entries = {};
const entriesBefore = signature(cache.entries);

const STOP_WORDS = /(原厂直供|第三方供给|正式版|预览版|官方|专享|定制)/g;

function modelKey(name) {
  const base = String(name ?? '')
    .replace(/^(jd|th)\//i, '')
    .replace(STOP_WORDS, '')
    .toLowerCase();
  return base.replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-').replace(/^-+|-+$/g, '');
}

function buildQuery(model) {
  return searchCfg.query
    .replace('{name}', String(model.name ?? ''))
    .replace('{origin}', String(model.originVendor ?? ''));
}

const seen = new Set();
const only = arg('only', '');
let candidates = [];
for (const model of dataset.models) {
  if (only && model.vendorId !== only) continue;
  const key = modelKey(model.name);
  if (seen.has(key)) continue;
  seen.add(key);
  if (!has('refresh') && cache.entries[key]) continue;
  candidates.push({ key, model });
}
const limit = Number(arg('limit', '0')) || 0;
if (limit) candidates = candidates.slice(0, limit);

if (has('dry-run')) {
  console.log(`[dry-run] 唯一模型 ${seen.size} 个，待增强 ${candidates.length} 个`);
  console.log(`[dry-run] 搜索源 ${providerChain().join(' → ') || '(无可用搜索源)'}`);
  for (const { key, model } of candidates.slice(0, 8)) {
    console.log(`  ${key} <- ${model.name} (${model.vendorId})`);
    console.log(`    query: ${buildQuery(model)}`);
  }
  process.exit(0);
}

const searchChain = providerChain();
const missing = [
  ...(searchChain.length ? [] : ['搜索源（TAVILY_API_KEY 或 DuckDuckGo，也可改用 SEARCH_PROVIDER=deepseek 配 DEEPSEEK_API_KEY）']),
  ...(llmCfg.apiKey ? [] : ['LLM_API_KEY']),
  ...(llmCfg.baseUrl ? [] : ['LLM_BASE_URL']),
  ...(llmCfg.model ? [] : ['LLM_MODEL']),
];
if (missing.length) {
  applyCache();
  console.log(`[skip] 缺少 ${missing.join('、')}，仅从缓存恢复标签。`);
  console.log('       配置后可运行：npm run data:meta -- --limit 5');
  process.exit(0);
}

// Shared stop state: a failing provider must not exhaust the entire price update.
// Protect standalone and bulk runs too; pass --budget-ms 0 for an explicit unlimited run.
const budgetMs = Number(arg('budget-ms', '300000'));
if (!Number.isSafeInteger(budgetMs) || budgetMs < 0 || budgetMs > 2_147_483_647) {
  throw new Error('--budget-ms 必须是有效的非负毫秒数');
}
const stopController = new AbortController();
let stopReason = '';
function stop(reason) {
  if (stopController.signal.aborted) return;
  stopReason = reason;
  console.warn(`[meta] 提前停止：${reason}；保留已成功的模型画像`);
  stopController.abort();
}
const budgetTimer = budgetMs > 0 ? setTimeout(() => stop('达到时间预算'), budgetMs) : null;
budgetTimer?.unref();
function requestSignal() {
  return AbortSignal.any([stopController.signal, AbortSignal.timeout(runtime.timeoutMs)]);
}

class HttpError extends Error {
  constructor(status, body) {
    super(`HTTP ${status}`);
    this.status = status;
    // Provider response bodies can contain configuration details; do not log them.
    try {
      const code = JSON.parse(body)?.error?.code;
      if (typeof code === 'string' && /^[a-z0-9_-]{1,64}$/i.test(code)) this.code = code;
    } catch {}
  }
}

async function postJson(url, body, headers) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: requestSignal(),
  });
  if (!response.ok) throw new HttpError(response.status, await response.text());
  return response.json();
}

function fatalLlmError(error) {
  return error instanceof HttpError && (
    [401, 402, 403, 404, 432].includes(error.status) ||
    ['model_not_found', 'invalid_api_key', 'insufficient_quota', 'account_deactivated'].includes(error.code)
  );
}

function isRetryable(error) {
  const status = error?.status;
  return status === 408 || status === 429 || (Number.isInteger(status) && status >= 500);
}

async function withRetry(task) {
  let lastError;
  for (let attempt = 0; attempt <= runtime.retries; attempt += 1) {
    stopController.signal.throwIfAborted();
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (stopController.signal.aborted || !isRetryable(error) || attempt === runtime.retries) break;
      await delay(runtime.retryDelayMs * (attempt + 1), undefined, { signal: stopController.signal });
    }
  }
  throw lastError;
}

function systemPrompt(tx) {
  return [
    '你是模型元数据标注器。只依据提供的搜索结果回答，不得推测或编造。',
    '输出单个 JSON 对象，不要代码块，不要解释文字。',
    '',
    '字段规则：',
    '- params.totalB / params.activeB：参数规模，单位十亿（B）。MoE 模型分别填总参数与激活参数。官方未公开时可用社区来源，但 confidence 必须为 low；查不到填 null。',
    '- reasoning.supported：是否支持深度思考或推理模式，布尔值；不确定填 null。',
    '- strengths.values：擅长领域；capabilities.values：能力；tier.value：产品定位。三者只能从下方枚举选。',
    '- 每个对象字段都要给 confidence（high/medium/low）与 sources（只能是搜索结果中出现过的 URL 数组，最多 3 条）。无来源时 sources 为空数组。',
    '- summary：一句话定位，不超过 40 字。',
    '',
    `tier: ${tx.tiers.join(', ')}`,
    `strengths: ${tx.strengths.join(', ')}`,
    `capabilities: ${tx.capabilities.join(', ')}`,
    '',
    'JSON 结构：',
    '{"params":{"totalB":null,"activeB":null,"confidence":"low","sources":[]},"reasoning":{"supported":null,"confidence":"low","sources":[]},"strengths":{"values":[],"confidence":"low","sources":[]},"capabilities":{"values":[],"confidence":"low","sources":[]},"tier":{"value":null,"confidence":"low","sources":[]},"summary":""}',
  ].join('\n');
}

function userPrompt(model, evidence) {
  return [
    `模型名：${model.name}`,
    `原厂：${model.originVendor ?? '未知'}`,
    `平台：${model.vendorId}`,
    `已知上下文长度：${model.contextLength ?? '未知'}`,
    `已知分类：${model.category ?? '未知'}`,
    '',
    '搜索结果：',
    evidence,
  ].join('\n');
}

function parseJsonObject(text) {
  let value = String(text ?? '').trim();
  const fenced = value.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) value = fenced[1].trim();
  const start = value.indexOf('{');
  const end = value.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('响应中没有 JSON 对象');
  return JSON.parse(value.slice(start, end + 1));
}

/* ---------- 搜索源：Tavily / DuckDuckGo / DeepSeek ---------- */

const DDG_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeEntities(text) {
  return String(text ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, code) => {
      if (code[0] === '#') {
        const point =
          code[1].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);
        return Number.isFinite(point) ? String.fromCodePoint(point) : match;
      }
      return ENTITIES[code.toLowerCase()] ?? match;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeDuckDuckGoUrl(href) {
  const raw = String(href ?? '');
  const redirect = raw.match(/[?&]uddg=([^&]+)/);
  if (redirect) {
    try {
      return decodeURIComponent(redirect[1]);
    } catch {
      return '';
    }
  }
  if (raw.startsWith('//')) return `https:${raw}`;
  return raw;
}

/** 兼容 html / lite 两套页面：结果链接与摘要的 class 名不同 */
function parseDuckDuckGo(html) {
  const hits = [];
  const anchors = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let match;
  while (hits.length < searchCfg.count && (match = anchors.exec(String(html)))) {
    const attrs = match[1];
    if (!/class=["'][^"']*(?:result__a|result-link)[^"']*["']/i.test(attrs)) continue;
    const url = decodeDuckDuckGoUrl(attrs.match(/href=["']([^"']*)["']/i)?.[1]);
    if (!/^https?:\/\//i.test(url) || /^https?:\/\/([a-z0-9-]+\.)*duckduckgo\.com\//i.test(url)) continue;
    const tail = String(html).slice(match.index + match[0].length, match.index + match[0].length + 2000);
    const snippet = tail.match(
      /class=["'][^"']*(?:result__snippet|result-snippet)[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|td)>/i,
    )?.[1];
    hits.push({ title: decodeEntities(match[2]), url, summary: decodeEntities(snippet ?? '') });
  }
  return hits;
}

async function searchTavily(query) {
  const cfg = searchCfg.tavily;
  const data = await withRetry(() =>
    postJson(
      `${cfg.baseUrl.replace(/\/$/, '')}${cfg.endpoint}`,
      {
        query,
        max_results: searchCfg.count,
        search_depth: cfg.searchDepth ?? 'basic',
        include_answer: Boolean(cfg.includeAnswer),
        include_raw_content: false,
      },
      { Authorization: `Bearer ${cfg.apiKey}` },
    ),
  );
  const results = Array.isArray(data?.results) ? data.results : [];
  return results.map((hit) => ({
    title: hit.title,
    url: hit.url,
    summary: hit.content ?? hit.snippet ?? '',
    authority: Number.isFinite(Number(hit.score)) ? `tavily ${Number(hit.score).toFixed(2)}` : undefined,
  }));
}

async function fetchDuckDuckGo(endpoint, query) {
  const cfg = searchCfg.duckduckgo;
  const form = new URLSearchParams({ q: query });
  if (cfg.region) form.set('kl', cfg.region);
  if (cfg.safeSearch) {
    form.set('kp', cfg.safeSearch === 'strict' ? '1' : cfg.safeSearch === 'off' ? '-1' : '-2');
  }
  const response = await fetch(`${cfg.baseUrl.replace(/\/$/, '')}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': DDG_USER_AGENT,
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    },
    body: form.toString(),
    signal: requestSignal(),
  });
  if (!response.ok) throw new HttpError(response.status, await response.text());
  return response.text();
}

async function searchDuckDuckGo(query) {
  let lastError;
  for (const endpoint of searchCfg.duckduckgo.endpoints) {
    try {
      const hits = parseDuckDuckGo(await withRetry(() => fetchDuckDuckGo(endpoint, query)));
      if (hits.length) return hits;
      lastError = new Error(`${endpoint} 无结果`);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error('无结果');
}

async function searchDeepSeek(query) {
  const cfg = searchCfg.deepseek;
  const data = await withRetry(() =>
    postJson(
      `${cfg.baseUrl.replace(/\/$/, '')}${cfg.endpoint}`,
      { query, count: searchCfg.count, need_content: Boolean(cfg.needContent) },
      { Authorization: `Bearer ${cfg.apiKey}` },
    ),
  );
  const results = Array.isArray(data?.results) ? data.results : [];
  return results.map((hit) => ({
    title: hit.title,
    url: hit.url,
    summary: hit.summary ?? hit.snippet ?? '',
    authority: hit.authority,
  }));
}

const SEARCHERS = { tavily: searchTavily, duckduckgo: searchDuckDuckGo, deepseek: searchDeepSeek };
const providerUsage = new Map();

function dedupeHits(hits) {
  const unique = new Map();
  for (const hit of hits) {
    const url = String(hit?.url ?? '').trim();
    if (!/^https?:\/\//i.test(url) || unique.has(url)) continue;
    unique.set(url, { ...hit, url });
  }
  return [...unique.values()].slice(0, searchCfg.count);
}

/** 按配置顺序逐个尝试搜索源，前面失败自动回退到下一个 */
async function searchModel(model) {
  const query = buildQuery(model).slice(0, 128);
  const failures = [];
  for (const name of providerChain()) {
    try {
      const hits = dedupeHits(await SEARCHERS[name](query));
      if (!hits.length) {
        failures.push(`${name} 无结果`);
        continue;
      }
      providerUsage.set(name, (providerUsage.get(name) ?? 0) + 1);
      return hits;
    } catch (error) {
      failures.push(`${name} ${String(error?.message ?? error)}`);
    }
  }
  throw new Error(`搜索失败：${failures.join('；') || '没有可用搜索源'}`);
}

async function extractMeta(model, evidence) {
  const body = {
    model: llmCfg.model,
    temperature: llmCfg.temperature,
    max_tokens: llmCfg.maxTokens,
    messages: [
      { role: 'system', content: systemPrompt(taxonomy) },
      { role: 'user', content: userPrompt(model, evidence) },
    ],
    response_format: { type: 'json_object' },
  };
  const headers = { Authorization: `Bearer ${llmCfg.apiKey}` };
  const endpoint = `${llmCfg.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const call = () => withRetry(async () => {
    try {
      return await postJson(endpoint, body, headers);
    } catch (error) {
      if (fatalLlmError(error)) stop(`模型服务不可用 (HTTP ${error.status}${error.code === 'model_not_found' ? ', model_not_found' : ''})`);
      throw error;
    }
  });
  let data;
  try {
    data = await call();
  } catch (error) {
    if (!(error instanceof HttpError) || error.status !== 400) throw error;
    delete body.response_format;
    data = await call();
  }
  return parseJsonObject(data?.choices?.[0]?.message?.content);
}

const numOrNull = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Number(number) : null;
};
const confidenceOf = (value) => (['high', 'medium', 'low'].includes(value) ? value : 'low');
const sourcesOf = (value, valid) =>
  Array.isArray(value)
    ? [...new Set(value.filter((url) => typeof url === 'string' && valid.has(url)))].slice(0, 3)
    : [];
const enumOf = (value, allowed) =>
  [...new Set((Array.isArray(value) ? value : []).filter((item) => typeof item === 'string' && allowed.includes(item)))];

function objectField(raw, valid, pick) {
  if (!raw || typeof raw !== 'object') return null;
  return { ...pick(raw), confidence: confidenceOf(raw.confidence), sources: sourcesOf(raw.sources, valid) };
}

function validateMeta(raw, valid) {
  let params = objectField(raw?.params, valid, (item) => ({
    totalB: numOrNull(item.totalB),
    activeB: numOrNull(item.activeB),
  }));
  if (params && params.totalB === null && params.activeB === null) params = null;

  let reasoning = objectField(raw?.reasoning, valid, (item) => ({
    supported: typeof item.supported === 'boolean' ? item.supported : null,
  }));
  if (reasoning && reasoning.supported === null) reasoning = null;

  let strengths = objectField(raw?.strengths, valid, (item) => ({ values: enumOf(item.values, taxonomy.strengths) }));
  if (strengths && !strengths.values.length) strengths = null;

  let capabilities = objectField(raw?.capabilities, valid, (item) => ({
    values: enumOf(item.values, taxonomy.capabilities),
  }));
  if (capabilities && !capabilities.values.length) capabilities = null;

  const tierValue = taxonomy.tiers.includes(raw?.tier?.value) ? raw.tier.value : null;
  const tier = tierValue
    ? {
        value: tierValue,
        confidence: confidenceOf(raw.tier.confidence),
        sources: sourcesOf(raw.tier.sources, valid),
      }
    : null;

  const summary = typeof raw?.summary === 'string' ? raw.summary.trim().slice(0, 80) : '';
  return { params, reasoning, strengths, capabilities, tier, summary };
}

function deriveTags(meta, contextLength) {
  const labels = taxonomy.tagLabels;
  const tags = [];
  const add = (key) => {
    if (labels[key]) tags.push(labels[key]);
  };
  if (meta.tier?.value) add(meta.tier.value);
  (meta.strengths?.values ?? []).forEach(add);
  (meta.capabilities?.values ?? []).forEach(add);
  if ((meta.capabilities?.values ?? []).includes('reasoning') || meta.reasoning?.supported === true) {
    tags.push('深度思考');
  }
  if (Number(contextLength) >= taxonomy.longContextThreshold) tags.push('长上下文');
  return [...new Set(tags)];
}

function isManaged(tag) {
  return Object.values(taxonomy.tagLabels).includes(tag) || taxonomy.legacyTags.includes(tag);
}

function mergeTags(oldTags, derived) {
  const kept = (Array.isArray(oldTags) ? oldTags : []).filter((tag) => !isManaged(tag));
  return [...new Set([...kept, ...derived])];
}

function applyCache() {
  for (const model of dataset.models) {
    const entry = cache.entries[modelKey(model.name)];
    if (!entry?.aiMeta) continue;
    model.aiMeta = entry.aiMeta;
    model.tags = mergeTags(model.tags, deriveTags(entry.aiMeta, model.contextLength));
  }
  writeJsonIfChanged(TARGET, dataset, 'meta');
}

const PROGRESS_TTY = Boolean(process.stdout.isTTY);
let progressWidth = 0;
let progressBucket = -1;

function displayWidth(text) {
  const wide = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60]/u;
  return [...String(text)].reduce((sum, char) => sum + (wide.test(char) ? 2 : 1), 0);
}

function clearProgress() {
  if (!PROGRESS_TTY || !progressWidth) return;
  process.stdout.write(`\r${' '.repeat(progressWidth)}\r`);
  progressWidth = 0;
}

function formatDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}m${String(seconds).padStart(2, '0')}s`;
}

function renderProgress(completed, succeeded, failed, startedAt) {
  const total = candidates.length;
  if (!total) return;
  const columns = Number(process.stdout.columns) || 80;
  const width = Math.max(10, Math.min(28, columns - 58));
  const ratio = completed / total;
  const filled = Math.round(width * ratio);
  const bar = `${'█'.repeat(filled)}${'░'.repeat(width - filled)}`;
  const text = `[meta] [${bar}] ${completed}/${total} (${(ratio * 100).toFixed(1).padStart(5)}%) 成功 ${succeeded} 失败 ${failed} ${formatDuration(Date.now() - startedAt)}`;

  if (!PROGRESS_TTY) {
    const bucket = Math.floor(ratio * 10);
    if (completed === 0 || completed === total || bucket !== progressBucket) {
      console.log(text);
      progressBucket = bucket;
    }
    return;
  }

  clearProgress();
  process.stdout.write(text);
  progressWidth = displayWidth(text);
}

function renderTaskLine({ index, item, result, error, elapsedMs }) {
  clearProgress();
  const name = item.model.name ?? item.key;
  const vendor = item.model.vendorId ?? '-';
  const failed = Boolean(result?.error) || error !== null;
  const prefix = `[${failed ? 'fail' : 'ok  '} ${index + 1}/${candidates.length}]`;
  const detail = failed
    ? String(result?.error ?? error ?? '未知错误')
    : [result.aiMeta?.summary, result.tags?.length ? `标签：${result.tags.join('、')}` : '']
        .filter(Boolean)
        .join(' | ');
  console.log(`${prefix} ${name} (${vendor}) ${formatDuration(elapsedMs)}${detail ? ` | ${detail}` : ''}`);
}

async function runPool(items, concurrency, worker, onDone) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length && !stopController.signal.aborted) {
      const index = cursor;
      cursor += 1;
      const startedAt = Date.now();
      try {
        const result = await worker(items[index], index);
        results[index] = result;
        onDone?.({ index, item: items[index], result, error: null, elapsedMs: Date.now() - startedAt });
      } catch (error) {
        const message = String(error?.message ?? error);
        results[index] = { error: message };
        onDone?.({ index, item: items[index], result: null, error: message, elapsedMs: Date.now() - startedAt });
      }
    }
  });
  await Promise.all(runners);
  return results;
}

async function enrich({ key, model }) {
  const hits = await searchModel(model);
  if (!hits.length) throw new Error('搜索无结果');
  const validUrls = new Set(hits.map((hit) => hit.url).filter((url) => typeof url === 'string' && url));
  const evidence = hits
    .map((hit, index) =>
      [
        `${index + 1}. ${hit.title ?? ''}`,
        `URL: ${hit.url ?? ''}`,
        `权威度: ${hit.authority ?? '未知'}`,
        `摘要: ${hit.summary || hit.snippet || ''}`,
      ].join('\n'),
    )
    .join('\n\n');
  const aiMeta = validateMeta(await extractMeta(model, evidence), validUrls);
  return {
    key,
    name: model.name,
    originVendor: model.originVendor ?? null,
    aiMeta,
    tags: deriveTags(aiMeta, model.contextLength),
    sources: [...validUrls].slice(0, 5),
    searchedAt: new Date().toISOString(),
    model: llmCfg.model,
  };
}

console.log(
  `[meta] 待增强唯一模型 ${candidates.length} 个，模型 ${llmCfg.model} @ ${llmCfg.baseUrl}，搜索源 ${searchChain.join(' → ')}`,
);
let completed = 0;
let succeeded = 0;
let failed = 0;
let consecutiveFailures = 0;
const startedAt = Date.now();
renderProgress(0, 0, 0, startedAt);

const results = await runPool(candidates, runtime.concurrency, enrich, (task) => {
  completed += 1;
  if (task.result?.error !== undefined || task.error !== null) {
    failed += 1;
    consecutiveFailures += 1;
    if (consecutiveFailures >= 6) stop('连续 6 个模型增强失败');
  } else {
    succeeded += 1;
    consecutiveFailures = 0;
  }
  renderTaskLine(task);
  renderProgress(completed, succeeded, failed, startedAt);
});

clearTimeout(budgetTimer);
for (const result of results) {
  if (!result || result.error) continue;
  cache.entries[result.key] = result;
}

clearProgress();
if (signature(cache.entries) !== entriesBefore) cache.generatedAt = new Date().toISOString();
writeJsonIfChanged(CACHE_PATH, cache, 'meta');

applyCache();
const usage = [...providerUsage.entries()].map(([name, count]) => `${name} ${count}`).join('，');
console.log(
  `[meta] 完成：成功 ${succeeded}，失败 ${failed}，缓存共 ${Object.keys(cache.entries).length} 条，耗时 ${formatDuration(Date.now() - startedAt)}${usage ? `，搜索源 ${usage}` : ''}${stopReason ? `，剩余 ${candidates.length - completed} 项留待下次` : ''}`,
);
