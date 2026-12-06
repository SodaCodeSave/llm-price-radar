import raw from '../data/history.json';
import { canonicalKey } from './pricing';
import type { DisplayUnit, ModelGroup, ModelView, PriceHistoryDataset, PriceHistoryPoint } from '../types';

const DATA = raw as unknown as PriceHistoryDataset;

export const HISTORY_UPDATED_AT = DATA.updatedAt;

export type HistoryMetric = 'blended' | 'in' | 'out';

/** 与 scripts/lib/history.mjs 的 seriesKey 同规则 */
export function historyKeyOf(view: ModelView): string {
  const canonical = canonicalKey(view).replace(/^id:/, 'id-').replace(/[^a-z0-9-]/g, '-');
  return `${view.vendorId}:${canonical}`;
}

/** 单平台单条目的历史序列 */
export function seriesOf(view: ModelView): PriceHistoryPoint[] {
  return DATA.series[historyKeyOf(view)] ?? [];
}

/** 综合价按输入 3 : 输出 1 加权，与列表排序口径一致 */
function blendedOf(point: PriceHistoryPoint): number | null {
  if (point.in === null && point.out === null) return null;
  return (point.in ?? 0) * 0.75 + (point.out ?? 0) * 0.25;
}

export function valueOf(point: PriceHistoryPoint, metric: HistoryMetric): number | null {
  if (point.removed) return null;
  if (metric === 'in') return point.in;
  if (metric === 'out') return point.out;
  return blendedOf(point);
}

/** 同款跨平台最低：每个日期取所有平台已知点里最低的综合价 */
export function lowestSeriesOf(group: ModelGroup): PriceHistoryPoint[] {
  const lists = group.entries
    .map((entry) => DATA.series[historyKeyOf(entry)] ?? [])
    .filter((list) => list.length > 0);
  if (!lists.length) return [];
  const dates = [...new Set(lists.flat().map((point) => point.d))].sort();
  return dates.map((date) => {
    const candidates = lists
      .map((list) => [...list].reverse().find((point) => point.d <= date && !point.removed))
      .filter((point): point is PriceHistoryPoint => Boolean(point));
    if (!candidates.length) return { d: date, in: null, out: null, cached: null, unit: 'per_1m_tokens', free: false, tiers: '', removed: true };
    const best = candidates.reduce((current, point) =>
      (blendedOf(point) ?? Number.POSITIVE_INFINITY) < (blendedOf(current) ?? Number.POSITIVE_INFINITY)
        ? point
        : current,
    );
    return { ...best, d: date };
  });
}

export interface HistorySummary {
  first: number | null;
  last: number | null;
  lowest: number | null;
  changePct: number | null;
  isLowest: boolean;
}

export function summarize(points: PriceHistoryPoint[], metric: HistoryMetric): HistorySummary {
  const values = points.map((point) => valueOf(point, metric)).filter((value): value is number => value !== null);
  if (!values.length) return { first: null, last: null, lowest: null, changePct: null, isLowest: false };
  const first = values[0];
  const last = values[values.length - 1];
  const lowest = Math.min(...values);
  return {
    first,
    last,
    lowest,
    changePct: first > 0 ? ((last - first) / first) * 100 : null,
    isLowest: last <= lowest + 1e-9,
  };
}

/** 按设置单位显示历史价格 */
export function formatHistoryValue(value: number | null, unit: DisplayUnit): string {
  if (value === null) return '—';
  const shown = unit === 'per_1k_tokens' ? value / 1000 : value;
  if (shown >= 100) return shown.toFixed(0);
  if (shown >= 1) return shown.toFixed(2);
  if (shown >= 0.01) return shown.toFixed(3);
  return shown.toFixed(4);
}
