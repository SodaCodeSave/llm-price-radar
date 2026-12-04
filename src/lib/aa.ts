import snapshot from '../data/aa-leaderboard.json';
import type { AAEntry, AADataset, AAMetric, ModelView } from '../types';

/** 内置快照：无 API Key 时兜底 */
export const AA_SNAPSHOT = snapshot as unknown as AADataset;

/** AA 免费实时接口（Pro 为 /api/v2/language/models） */
export const AA_ENDPOINT = 'https://artificialanalysis.ai/api/v2/language/models/free';

export const AA_DOC_URL = 'https://artificialanalysis.ai/data-api/docs';

/** 名称归一化：去掉括号后缀、标点与版本噪音，便于跨库匹配 */
export function normalizeName(input: string): string {
  return input
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(default|fallback|preview|latest|beta|exp|thinking|non-thinking)\b/g, ' ')
    .replace(/[^a-z0-9]/g, '');
}

/** 从模型 ID 中取最后一段作为兜底名称 */
export function tailOfModelId(modelId: string): string {
  const parts = modelId.split('/');
  return parts[parts.length - 1] ?? modelId;
}

interface AAIndex {
  exact: Map<string, AAEntry>;
  list: { key: string; entry: AAEntry }[];
}

/** 去掉模式后缀（Max / High / Non-reasoning 等），只保留模型本体名 */
function baseKey(input: string): string {
  let key = normalizeName(input);
  let previous = '';
  while (key !== previous) {
    previous = key;
    key = key.replace(/(max|xhigh|high|medium|low|default|fallback|nonreasoning|reasoning)$/, '');
  }
  return key;
}

function buildIndex(models: AAEntry[]): AAIndex {
  const exact = new Map<string, AAEntry>();
  const list: { key: string; entry: AAEntry }[] = [];
  for (const entry of models) {
    if (entry.intelligenceIndex === null) continue;
    for (const name of [entry.name, entry.shortName, entry.slug ?? '']) {
      if (!name) continue;
      const key = baseKey(name);
      if (!key) continue;
      const existing = exact.get(key);
      if (!existing || (entry.intelligenceIndex ?? -1) > (existing.intelligenceIndex ?? -1)) {
        exact.set(key, entry);
      }
    }
    const key = baseKey(entry.name);
    if (key.length >= 4) list.push({ key, entry });
  }
  return { exact, list };
}

/** 为价格库里的模型匹配 AA 条目 */
function findEntry(model: ModelView, index: AAIndex): AAEntry | null {
  const candidates = [model.name, tailOfModelId(model.modelId)];
  const keys = candidates.map(baseKey).filter(Boolean);

  for (const key of keys) {
    const hit = index.exact.get(key);
    if (hit) return hit;
  }

  // 只接受「纯数字版本号」后缀的差异，避免把 GLM-5.3 错配到 GLM-5.3-Flash
  let best: AAEntry | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const key of keys) {
    if (key.length < 6) continue;
    for (const item of index.list) {
      const longer = item.key.length >= key.length ? item.key : key;
      const shorter = item.key.length >= key.length ? key : item.key;
      if (!longer.startsWith(shorter)) continue;
      const extra = longer.slice(shorter.length);
      if (!/^[0-9.\-]*$/.test(extra)) continue;
      const diff = extra.length;
      if (diff < bestDiff) {
        best = item.entry;
        bestDiff = diff;
      }
    }
  }
  return best;
}

/** 综合价（美元 / 百万 tokens），输入:输出按 3:1 */
export function blendedUsd(entry: AAEntry, rate: number, fallback?: { inputPerM: number | null; outputPerM: number | null }): number | null {
  const input = entry.price1mInput ?? (fallback?.inputPerM != null ? fallback.inputPerM / rate : null);
  const output = entry.price1mOutput ?? (fallback?.outputPerM != null ? fallback.outputPerM / rate : null);
  if (input === null && output === null) return null;
  return (input ?? 0) * 0.75 + (output ?? 0) * 0.25;
}

/**
 * 计算每个本地模型对应的 AA 指标与性价比名次。
 * 性价比指数 = 智能指数 ÷ 综合价（美元/百万 tokens），再按该指数排名。
 */
export function buildMetrics(aaModels: AAEntry[], views: ModelView[], rate: number): Map<string, AAMetric> {
  const index = buildIndex(aaModels);
  const matched: { id: string; metric: AAMetric }[] = [];

  for (const view of views) {
    const entry = findEntry(view, index);
    if (!entry) continue;
    const blended = blendedUsd(entry, rate, { inputPerM: view.inputPerM, outputPerM: view.outputPerM });
    const valueIndex =
      entry.intelligenceIndex !== null && blended && blended > 0
        ? entry.intelligenceIndex / blended
        : null;
    matched.push({
      id: view.id,
      metric: { entry, valueIndex, valueRank: null, intelligenceRank: null },
    });
  }

  const ranked = matched
    .filter((item) => item.metric.valueIndex !== null)
    .sort((a, b) => (b.metric.valueIndex ?? 0) - (a.metric.valueIndex ?? 0));
  ranked.forEach((item, i) => {
    item.metric.valueRank = i + 1;
  });

  const byIntelligence = matched
    .filter((item) => item.metric.entry.intelligenceIndex !== null)
    .sort((a, b) => (b.metric.entry.intelligenceIndex ?? 0) - (a.metric.entry.intelligenceIndex ?? 0));
  byIntelligence.forEach((item, i) => {
    item.metric.intelligenceRank = i + 1;
  });

  return new Map(matched.map((item) => [item.id, item.metric]));
}

/** AA 接口返回结构不固定，做宽松归一化 */
function normalizeLive(payload: unknown): AADataset {
  const root = payload as Record<string, unknown> | unknown[] | null;
  const list: unknown[] = Array.isArray(root)
    ? root
    : Array.isArray((root as Record<string, unknown>)?.data)
      ? ((root as Record<string, unknown>).data as unknown[])
      : Array.isArray((root as Record<string, unknown>)?.models)
        ? ((root as Record<string, unknown>).models as unknown[])
        : [];

  const models: AAEntry[] = list.map((raw, i) => {
    const item = raw as Record<string, any>;
    const creator = item.model_creator ?? item.modelCreator ?? {};
    const evaluation = item.evaluations ?? {};
    const pricing = item.pricing ?? {};
    const num = (...values: unknown[]): number | null => {
      for (const value of values) if (typeof value === 'number' && Number.isFinite(value)) return value;
      return null;
    };
    return {
      id: String(item.id ?? item.slug ?? `live-${i}`),
      name: String(item.name ?? item.model_name ?? item.short_name ?? `Model ${i + 1}`),
      shortName: String(item.short_name ?? item.name ?? item.model_name ?? `Model ${i + 1}`),
      creator: String(creator.name ?? item.model_creator_name ?? 'Unknown'),
      slug: item.slug ? String(item.slug) : null,
      intelligenceIndex: num(
        evaluation.artificial_analysis_intelligence_index,
        item.intelligence_index,
        item.intelligenceIndex,
      ),
      contextWindow: num(item.context_window_tokens, item.contextWindowTokens),
      price1mInput: num(pricing.price_1m_input_tokens, item.price_1m_input_tokens, item.price1mInput),
      price1mOutput: num(pricing.price_1m_output_tokens, item.price_1m_output_tokens, item.price1mOutput),
      cacheHitPrice: num(pricing.price_1m_cache_hit_tokens, item.cache_hit_price),
      outputSpeed: num(item.median_output_tokens_per_second, item.output_speed, item.medianOutputTokensPerSecond),
      latencyFirstToken: num(item.median_time_to_first_token_seconds, item.latency_first_token),
      isReasoning: Boolean(item.is_reasoning ?? item.isReasoning),
      openWeights: Boolean(item.is_open_weights ?? item.openWeights),
      parameters: num(item.parameters),
    };
  });

  return {
    schemaVersion: 1,
    source: 'Artificial Analysis 实时接口',
    sourceUrl: AA_DOC_URL,
    fetchedAt: new Date().toISOString(),
    models: models.sort((a, b) => (b.intelligenceIndex ?? -1) - (a.intelligenceIndex ?? -1)),
  };
}

type TauriInternals = { invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown> };

/** 拉取实时排行榜：桌面端走 Rust 命令绕开 CORS，浏览器端直连 */
export async function fetchAALive(apiKey: string): Promise<AADataset> {
  if (!apiKey.trim()) throw new Error('未配置 AA API Key');
  const internals = (window as unknown as { __TAURI_INTERNALS__?: TauriInternals }).__TAURI_INTERNALS__;
  if (internals?.invoke) {
    const payload = await internals.invoke('fetch_aa_leaderboard', { apiKey: apiKey.trim() });
    return normalizeLive(payload);
  }
  const response = await fetch(AA_ENDPOINT, {
    headers: { 'x-api-key': apiKey.trim() },
  });
  if (!response.ok) throw new Error(`AA 接口返回 HTTP ${response.status}`);
  return normalizeLive(await response.json());
}

/** 排行榜条目格式化：美元价格 */
export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  if (value === 0) return '免费';
  if (value >= 100) return `$${value.toFixed(0)}`;
  if (value >= 10) return `$${value.toFixed(1)}`;
  if (value >= 1) return `$${value.toFixed(2)}`;
  return `$${value.toFixed(3)}`;
}
