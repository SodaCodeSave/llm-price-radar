/** 展示用的对象格式化工具，供各组件共用 */

/** 从链接取主机名，解析失败时原样返回 */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** 金额格式化：自动切换亿 / 万 / 元 */
export function formatMoney(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value >= 1e8) return `¥${(value / 1e8).toFixed(2)} 亿`;
  if (value >= 1e6) return `¥${(value / 1e4).toFixed(0)} 万`;
  if (value >= 1e4) return `¥${(value / 1e4).toFixed(1)} 万`;
  if (value >= 100) return `¥${value.toFixed(0)}`;
  if (value >= 1) return `¥${value.toFixed(2)}`;
  if (value > 0) return `¥${value.toFixed(3)}`;
  return '¥0';
}

/** 比例格式化：0.42 → 42%，非正数返回占位符 */
export function formatRatioPct(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return '—';
  return `${(ratio * 100).toFixed(0)}%`;
}
