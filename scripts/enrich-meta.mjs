/**
 * 用 DeepSeek 搜索与可配置的 OpenAI 兼容模型补充模型元数据。
 *
 * 用法：node scripts/enrich-meta.mjs [--limit N] [--refresh] [--dry-run] [--only vendorId]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
const searchCfg = {
  ...config.search,
  baseUrl: process.env.DEEPSEEK_SEARCH_BASE_URL ?? config.search.baseUrl,
  apiKey: process.env.DEEPSEEK_API_KEY ?? '',
};
const llmCfg = {
  ...config.llm,
  baseUrl: process.env.LLM_BASE_URL ?? config.llm.baseUrl,
  apiKey: process.env.LLM_API_KEY ?? process.env.DEEPSEEK_API_KEY ?? '',
  model: process.env.LLM_MODEL ?? config.llm.model,
};

const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));
const cache = existsSync(CACHE_PATH)
  ? JSON.parse(readFileSync(CACHE_PATH, 'utf8'))
  : { schemaVersion: 1, generatedAt: null, entries: {} };
if (!cache.entries || typeof cache.entries !== 'object') cache.entries = {};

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
  for (const { key, model } of candidates.slice(0, 8)) {
    console.log(`  ${key} <- ${model.name} (${model.vendorId})`);
    console.log(`    query: ${buildQuery(model)}`);
  }
  process.exit(0);
}

if (!searchCfg.apiKey || !llmCfg.apiKey) {
  applyCache();
  console.log('[skip] 未配置 DEEPSEEK_API_KEY 或 LLM_API_KEY，仅从缓存恢复标签。');
  console.log('       配置后可运行：npm run data:meta -- --limit 5');
  process.exit(0);
}

class HttpError extends Error {
  constructor(status, body) {
    super(`HTTP ${status}: ${String(body).slice(0, 200)}`);
    this.status = status;
  }
}

async function postJson(url, body, headers) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(runtime.timeoutMs),
  });
  if (!response.ok) throw new HttpError(response.status, await response.text());
  return response.json();
}

function isRetryable(error) {
  const status = error?.status;
  return status === 408 || status === 429 || (Number.isInteger(status) && status >= 500);
}

async function withRetry(task) {
  let lastError;
  for (let attempt = 0; attempt <= runtime.retries; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (!isRetryable(error) || attempt === runtime.retries) break;
      await new Promise((resolve) => setTimeout(resolve, runtime.retryDelayMs * (attempt + 1)));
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

async function searchModel(model) {
  const data = await withRetry(() =>
    postJson(
      `${searchCfg.baseUrl}${searchCfg.endpoint}`,
      {
        query: buildQuery(model).slice(0, 128),
        count: searchCfg.count,
        need_content: searchCfg.needContent,
      },
      { Authorization: `Bearer ${searchCfg.apiKey}` },
    ),
  );
  return Array.isArray(data?.results) ? data.results : [];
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
  let data;
  try {
    data = await withRetry(() => postJson(endpoint, body, headers));
  } catch (error) {
    if (!(error instanceof HttpError) || error.status !== 400) throw error;
    delete body.response_format;
    data = await withRetry(() => postJson(endpoint, body, headers));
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
  writeFileSync(TARGET, `${JSON.stringify(dataset, null, 2)}\n`);
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      try {
        results[index] = await worker(items[index]);
      } catch (error) {
        results[index] = { error: String(error?.message ?? error) };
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

console.log(`[meta] 待增强唯一模型 ${candidates.length} 个，模型 ${llmCfg.model} @ ${llmCfg.baseUrl}`);
const results = await runPool(candidates, runtime.concurrency, enrich);
let succeeded = 0;
let failed = 0;
for (const result of results) {
  if (!result) continue;
  if (result.error) {
    failed += 1;
    console.error(`[fail] ${result.error}`);
    continue;
  }
  cache.entries[result.key] = result;
  succeeded += 1;
}

cache.generatedAt = new Date().toISOString();
writeFileSync(CACHE_PATH, `${JSON.stringify(cache, null, 2)}\n`);

applyCache();
console.log(`[meta] 完成：成功 ${succeeded}，失败 ${failed}，缓存共 ${Object.keys(cache.entries).length} 条`);
