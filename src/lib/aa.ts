import snapshot from '../data/aa-leaderboard.json';
import type { AAEntry, AAEntryMatch, AADataset, AAMetric, ModelView } from '../types';

/** 内置快照：随站点发布，运行时不做任何远程请求 */
export const AA_SNAPSHOT = snapshot as unknown as AADataset;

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
  /** 名称 / 短名 / slug 归一化后的完全匹配表 */
  primary: Map<string, AAEntry[]>;
  /** 剥离厂商前缀（Tencent Hy4 → Hy4）后的匹配表，优先级低于 primary */
  secondary: Map<string, AAEntry[]>;
  /** 仅差数字版本号时使用的宽松匹配候选，按前 6 位分桶 */
  loose: Map<string, { key: string; entry: AAEntry }[]>;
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

/** AA 名称里带的厂商前缀，剥离后与本地名对齐 */
function creatorPrefixes(creator: string): string[] {
  const full = normalizeName(creator);
  const first = normalizeName(creator.split(/[\s./-]+/)[0] ?? '');
  return [...new Set([full, first])].filter((prefix) => prefix.length >= 3);
}

function append(map: Map<string, AAEntry[]>, key: string, entry: AAEntry): void {
  const list = map.get(key);
  if (!list) {
    map.set(key, [entry]);
    return;
  }
  if (!list.includes(entry)) list.push(entry);
}

function buildIndex(models: AAEntry[]): AAIndex {
  const primary = new Map<string, AAEntry[]>();
  const secondary = new Map<string, AAEntry[]>();
  const loose = new Map<string, { key: string; entry: AAEntry }[]>();
  for (const entry of models) {
    const prefixes = creatorPrefixes(entry.creator);
    for (const name of [entry.name, entry.shortName, entry.slug ?? '']) {
      if (!name) continue;
      const key = baseKey(name);
      if (key.length < 3) continue;
      append(primary, key, entry);
      for (const prefix of prefixes) {
        if (key.length > prefix.length + 2 && key.startsWith(prefix)) {
          append(secondary, key.slice(prefix.length), entry);
        }
      }
    }
    const key = baseKey(entry.name);
    if (key.length >= 6) {
      const bucket = key.slice(0, 6);
      const list = loose.get(bucket);
      const item = { key, entry };
      if (list) list.push(item);
      else loose.set(bucket, [item]);
    }
  }
  return { primary, secondary, loose };
}

/** 本地条目参与匹配的名称：展示名、模型 ID 尾段与别名 */
function viewKeys(view: ModelView): string[] {
  const keys = new Set<string>();
  for (const name of [view.name, view.displayName, tailOfModelId(view.modelId), ...(view.aliases ?? [])]) {
    if (!name) continue;
    const key = baseKey(name);
    if (key.length >= 3) keys.add(key);
  }
  return [...keys];
}

/** 0 为不匹配；只接受完全一致或仅差数字版本号 */
function scoreKeys(viewKey: string, aaKey: string): number {
  if (viewKey === aaKey) return 100;
  const longer = viewKey.length >= aaKey.length ? viewKey : aaKey;
  const shorter = viewKey.length >= aaKey.length ? aaKey : viewKey;
  // 短名不做宽松匹配，避免 GLM-5 误配 GLM-5.4
  if (shorter.length < 6) return 0;
  if (!longer.startsWith(shorter)) return 0;
  const extra = longer.slice(shorter.length);
  if (!/^[0-9.]+$/.test(extra)) return 0;
  return 70 - Math.min(extra.length, 20);
}

interface ScoredEntry {
  entry: AAEntry;
  score: number;
}

/** 一个本地条目可能命中多个 AA 条目（同一模型的 Max / High / Non-reasoning） */
function scoreView(view: ModelView, index: AAIndex): ScoredEntry[] {
  const keys = viewKeys(view);
  const best = new Map<string, ScoredEntry>();
  const record = (entry: AAEntry, score: number) => {
    const previous = best.get(entry.id);
    if (!previous || score > previous.score) best.set(entry.id, { entry, score });
  };

  for (const key of keys) {
    for (const entry of index.primary.get(key) ?? []) record(entry, 100);
    for (const entry of index.secondary.get(key) ?? []) record(entry, 70);
  }

  for (const key of keys) {
    if (key.length < 6) continue;
    for (const item of index.loose.get(key.slice(0, 6)) ?? []) {
      const score = scoreKeys(key, item.key);
      if (score > 0) record(item.entry, score);
    }
  }
  return [...best.values()];
}

/** 为价格库里的模型挑最可信的一条 AA 记录 */
function findEntry(model: ModelView, index: AAIndex): AAEntry | null {
  const scored = scoreView(model, index);
  if (!scored.length) return null;
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      (b.entry.intelligenceIndex ?? -1) - (a.entry.intelligenceIndex ?? -1),
  );
  return scored[0].entry;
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
  const index = buildIndex(aaModels.filter((entry) => entry.intelligenceIndex !== null));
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

/**
 * 反向匹配：为每个 AA 条目找出对应的本地在售条目。
 * 同一模型的不同档位（Max / High / Non-reasoning）共享同一份价格。
 */
export function buildEntryMatches(
  aaModels: AAEntry[],
  views: ModelView[],
  rate: number,
): Map<string, AAEntryMatch> {
  const index = buildIndex(aaModels);
  const buckets = new Map<string, { entry: AAEntry; model: ModelView; score: number }[]>();

  for (const view of views) {
    for (const { entry, score } of scoreView(view, index)) {
      const list = buckets.get(entry.id);
      const candidate = { entry, model: view, score };
      if (list) list.push(candidate);
      else buckets.set(entry.id, [candidate]);
    }
  }

  const matches = new Map<string, AAEntryMatch>();
  for (const [id, candidates] of buckets) {
    // 先取匹配最可信的，同档内再取综合价最低的平台
    candidates.sort(
      (a, b) => b.score - a.score || (a.model.blendedPerM ?? Infinity) - (b.model.blendedPerM ?? Infinity),
    );
    const chosen = candidates[0];
    const blended = blendedUsd(chosen.entry, rate, {
      inputPerM: chosen.model.inputPerM,
      outputPerM: chosen.model.outputPerM,
    });
    const valueIndex =
      chosen.entry.intelligenceIndex !== null && blended && blended > 0
        ? chosen.entry.intelligenceIndex / blended
        : null;
    matches.set(id, {
      entry: chosen.entry,
      model: chosen.model,
      valueIndex,
      valueRank: null,
      intelligenceRank: null,
    });
  }

  const ranked = [...matches.values()]
    .filter((match) => match.valueIndex !== null)
    .sort((a, b) => (b.valueIndex ?? 0) - (a.valueIndex ?? 0));
  ranked.forEach((match, i) => {
    match.valueRank = i + 1;
  });

  return matches;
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

/** 取条目的 AA 智能指数，无匹配或无评分时返回 null */
export function intelligenceOf(metric: AAMetric | null | undefined): number | null {
  const value = metric?.entry.intelligenceIndex;
  return value === null || value === undefined ? null : value;
}
