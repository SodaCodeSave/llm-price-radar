import raw from '../data/changes.json';
import type { ChangePeriod, ChangesDataset, PriceChange } from '../types';

const DATASET = raw as unknown as ChangesDataset;

/** 全部调价期次，按日期倒序，最新一期在前 */
export const CHANGE_PERIODS: ChangePeriod[] = [...(DATASET.periods ?? [])].sort((a, b) =>
  a.date < b.date ? 1 : -1,
);

export const HAS_CHANGES = CHANGE_PERIODS.length > 0;

/** 卡片角标只看最近三期的变动，太旧的涨跌不再提示 */
const RECENT_PERIODS = 3;

/** 模型 id → 最近一次显著变动 */
export const LATEST_CHANGES: Map<string, PriceChange> = (() => {
  const index = new Map<string, PriceChange>();
  for (const period of CHANGE_PERIODS.slice(0, RECENT_PERIODS)) {
    for (const item of period.items) {
      const existing = index.get(item.modelId);
      if (!existing || Math.abs(item.pct) > Math.abs(existing.pct)) {
        index.set(item.modelId, item);
      }
    }
  }
  return index;
})();

/** 期间汇总：涨跌条数 */
export function periodSummary(period: ChangePeriod): { up: number; down: number; billing: number } {
  let up = 0;
  let down = 0;
  let billing = 0;
  for (const item of period.items) {
    if (item.kind === 'billing') billing += 1;
    else if (item.pct > 0) up += 1;
    else if (item.pct < 0) down += 1;
  }
  return { up, down, billing };
}

/** 变动幅度格式化，带正负号 */
export function formatPct(pct: number): string {
  const value = Math.abs(pct) >= 10 ? Math.round(pct) : Math.round(pct * 10) / 10;
  return `${value > 0 ? '+' : ''}${value}%`;
}
