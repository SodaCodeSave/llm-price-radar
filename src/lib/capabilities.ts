import arenaSnapshot from '../data/lmarena.json';
import { tailOfModelId } from './aa';
import { normalizeModelKey } from './pricing';
import type {
  AAMetric,
  CapabilityScores,
  LMArenaDataset,
  LMArenaEntry,
  ModelView,
  ScoreSource,
} from '../types';

/** 内置 LMArena 快照：随站点发布，运行时不做任何远程请求 */
export const LMARENA_SNAPSHOT = arenaSnapshot as unknown as LMArenaDataset;

/** 能力下限档位，按 AA 智能指数量纲判定 */
export const ABILITY_BANDS: { value: string; label: string }[] = [
  { value: '40', label: '智能 ≥ 40' },
  { value: '50', label: '智能 ≥ 50' },
  { value: '60', label: '智能 ≥ 60' },
  { value: 'scored', label: '仅看有评分' },
];

export const SCORE_SOURCE_LABEL: Record<ScoreSource, string> = {
  aa: 'Artificial Analysis',
  lmarena: 'LMArena',
};

/** 评测分数超过该天数视为可能过期 */
export const SCORE_STALE_DAYS = 90;

export type LMArenaIndex = Map<string, LMArenaEntry>;

/** 按归一化键建立 LMArena 查询表 */
export function buildLMArenaIndex(dataset: LMArenaDataset): LMArenaIndex {
  return new Map(dataset.models.map((entry) => [entry.key, entry]));
}

/** 分数日期是否过期 */
export function isScoreStale(date: string | null, now: Date = new Date()): boolean {
  if (!date) return false;
  const time = new Date(date).getTime();
  if (!Number.isFinite(time)) return false;
  return (now.getTime() - time) / 86_400_000 > SCORE_STALE_DAYS;
}

/** 判定条目是否达到能力下限；空值不按 0 分处理 */
export function meetsAbilityFloor(value: string | null, scores: CapabilityScores): boolean {
  if (!value) return true;
  if (value === 'scored') {
    return scores.intelligence !== null || scores.coding !== null || scores.math !== null;
  }
  const threshold = Number(value);
  return Number.isFinite(threshold) ? (scores.intelligence ?? -1) >= threshold : true;
}

/** 是否至少有一个评测维度有分数 */
export function hasAnyScore(scores: CapabilityScores): boolean {
  return (
    scores.intelligence !== null ||
    scores.coding !== null ||
    scores.math !== null ||
    scores.speed !== null ||
    scores.ttft !== null
  );
}

/** 合并 AA 与 LMArena 分数；不同量纲不混算，只记录每个维度实际采用的来源 */
export function capabilityOf(
  view: ModelView,
  metrics: Map<string, AAMetric> | undefined,
  arena: LMArenaIndex | undefined,
  dates: { aa?: string | null; lmarena?: string | null } = {},
): CapabilityScores {
  const aa = metrics?.get(view.id)?.entry;
  const arenaKey = normalizeModelKey(view.name) || normalizeModelKey(tailOfModelId(view.modelId));
  const lm = arenaKey ? arena?.get(arenaKey) : undefined;

  const sources: CapabilityScores['sources'] = {};
  const used: string[] = [];
  if (aa) {
    sources.intelligence = 'aa';
    used.push(dates.aa ?? '');
    if (aa.codingIndex != null) sources.coding = 'aa';
    if (aa.mathIndex != null) sources.math = 'aa';
    if (aa.outputSpeed != null) sources.speed = 'aa';
    if (aa.latencyFirstToken != null) sources.ttft = 'aa';
  }
  if (lm) {
    if (!sources.coding && lm.coding !== null) {
      sources.coding = 'lmarena';
      used.push(dates.lmarena ?? '');
    }
    if (!sources.math && lm.math !== null) {
      sources.math = 'lmarena';
      used.push(dates.lmarena ?? '');
    }
  }
  // 多来源时取最新的一份，代表评测数据最近一次更新
  const evaluatedAt = used.filter(Boolean).sort().at(-1) ?? null;

  return {
    intelligence: aa?.intelligenceIndex ?? null,
    coding: sources.coding === 'aa' ? (aa?.codingIndex ?? null) : (lm?.coding ?? null),
    math: sources.math === 'aa' ? (aa?.mathIndex ?? null) : (lm?.math ?? null),
    speed: aa?.outputSpeed ?? null,
    ttft: aa?.latencyFirstToken ?? null,
    sources,
    evaluatedAt,
  };
}
