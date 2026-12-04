import type {
  DisplayUnit,
  ModelEntry,
  ModelGroup,
  ModelView,
  PriceTier,
  PriceUnit,
  PricingDataset,
  RefreshInterval,
  ThemeMode,
  Vendor,
} from '../types';

/** 单位换算系数（换算到 每百万 tokens） */
const UNIT_TO_PER_M: Record<PriceUnit, number> = {
  per_1m_tokens: 1,
  per_1k_tokens: 1000,
  per_call: 1,
};

/** 把任意单位的价格归一化到「元 / 百万 tokens」 */
export function toPerMillion(price: number | null | undefined, unit: PriceUnit = 'per_1m_tokens'): number | null {
  if (price === null || price === undefined || Number.isNaN(price)) return null;
  return price * UNIT_TO_PER_M[unit];
}

/** 归一化价格换算成目标展示单位 */
export function fromPerMillion(perM: number | null | undefined, unit: DisplayUnit): number | null {
  if (perM === null || perM === undefined) return null;
  return unit === 'per_1k_tokens' ? perM / 1000 : perM;
}

/** 金额格式化：按量级自动保留小数位 */
export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  if (value === 0) return '0';
  if (value >= 100) return value.toFixed(0);
  if (value >= 10) return trimZeros(value.toFixed(2));
  if (value >= 1) return trimZeros(value.toFixed(2));
  if (value >= 0.1) return trimZeros(value.toFixed(3));
  return trimZeros(value.toFixed(4));
}

function trimZeros(input: string): string {
  return input.replace(/\.?0+$/, '');
}

/** 单位短标签 */
export function unitLabel(unit: DisplayUnit | PriceUnit): string {
  if (unit === 'per_1k_tokens') return '元 / 千 tokens';
  if (unit === 'per_call') return '元 / 次调用';
  return '元 / 百万 tokens';
}

/** 上下文长度可读化 */
export function formatContext(tokens: number | null | undefined): string {
  if (!tokens) return '—';
  if (tokens >= 1000000) return `${trimZeros((tokens / 1000000).toFixed(2))}M`;
  if (tokens >= 1000) return `${Math.round(tokens / 1000)}K`;
  return String(tokens);
}

/** 相对时间描述 */
export function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const diff = Date.now() - then;
  if (diff < 0) return '刚刚';
  const day = 86400000;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / 3600000)} 小时前`;
  if (diff < day * 30) return `${Math.floor(diff / day)} 天前`;
  return new Date(then).toLocaleDateString('zh-CN');
}

/** 时间戳格式化 */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 计算加权综合成本，用于「性价比」排序（输入:输出 按 3:1 估算） */
export function blendedCost(inputPerM: number | null, outputPerM: number | null): number | null {
  if (inputPerM === null && outputPerM === null) return null;
  return (inputPerM ?? 0) * 0.75 + (outputPerM ?? 0) * 0.25;
}

/** 校验远端数据集结构，避免脏数据污染界面 */
export function isValidDataset(value: unknown): value is PricingDataset {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<PricingDataset>;
  if (!Array.isArray(data.vendors) || !Array.isArray(data.models)) return false;
  if (data.vendors.length === 0 || data.models.length === 0) return false;
  return data.vendors.every((v) => !!v && typeof v.id === 'string' && typeof v.name === 'string');
}

/** 数据集 -> 含厂商信息的视图模型 */
export function buildViews(dataset: PricingDataset): ModelView[] {
  const vendorMap = new Map<string, Vendor>(dataset.vendors.map((v) => [v.id, v]));
  const views: ModelView[] = [];
  for (const model of dataset.models) {
    const vendor = vendorMap.get(model.vendorId);
    if (!vendor) continue;
    const inputPerM = model.free ? 0 : toPerMillion(model.input, model.unit);
    const outputPerM = model.free ? 0 : toPerMillion(model.output, model.unit);
    const cachedPerM = model.free ? 0 : toPerMillion(model.cachedInput ?? null, model.unit);
    views.push({
      ...model,
      vendor,
      inputPerM,
      outputPerM,
      cachedPerM,
      blendedPerM: blendedCost(inputPerM, outputPerM),
      sourceLabel: sourceLabelOf(model.sourceUrl ?? vendor.pricingUrl),
      sourceUrl: model.sourceUrl ?? vendor.pricingUrl,
    });
  }
  return views;
}

function sourceLabelOf(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return host;
  } catch {
    return '来源';
  }
}

/** 分档价格的单位归一化展示值 */
export function tierPerM(tier: PriceTier, field: 'input' | 'cachedInput' | 'output'): number | null {
  const raw = tier[field];
  if (raw === null || raw === undefined) return null;
  return toPerMillion(raw, tier.unit ?? 'per_1m_tokens');
}

/** 搜索匹配：模型名 / 模型 ID / 别名 / 标签 / 厂商标识 */
export function matchQuery(view: ModelView, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    view.name,
    view.modelId,
    view.vendor.name,
    view.originVendor ?? '',
    ...(view.aliases ?? []),
    ...(view.tags ?? []),
  ]
    .join(' ')
    .toLowerCase();
  return q.split(/\s+/).every((token) => haystack.includes(token));
}

/** 刷新间隔 -> 毫秒 */
export const REFRESH_INTERVAL_MS: Record<RefreshInterval, number> = {
  off: Number.POSITIVE_INFINITY,
  daily: 86400000,
  weekly: 604800000,
  monthly: 2592000000,
};

export const REFRESH_LABEL: Record<RefreshInterval, string> = {
  off: '关闭',
  daily: '每天',
  weekly: '每周',
  monthly: '每月',
};

export const THEME_LABEL: Record<ThemeMode, string> = {
  system: '跟随系统',
  light: '浅色',
  dark: '深色',
};

/** 判断是否到了自动刷新时间 */
export function isRefreshDue(interval: RefreshInterval, lastSyncedAt: string | null, now = Date.now()): boolean {
  if (interval === 'off') return false;
  if (!lastSyncedAt) return true;
  const last = new Date(lastSyncedAt).getTime();
  if (Number.isNaN(last)) return true;
  return now - last >= REFRESH_INTERVAL_MS[interval];
}

/** 复制到剪贴板，兼容非安全上下文 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/** 稳定生成模型详情锚点 id */
export function modelAnchor(id: string): string {
  return `model-${id.replace(/[^a-zA-Z0-9-]/g, '-')}`;
}

/* ============================================================
   同款合并：跨平台价格对比
   ============================================================ */

/** 匹配时忽略的版本 / 营销修饰词 */
const KEY_NOISE = [
  'free',
  'preview',
  'latest',
  'beta',
  'exp',
  'default',
  'fallback',
  'thinking',
  'nonthinking',
  '正式版',
  '稳定版',
  '限时',
  '即将下线',
];

/**
 * 归一化模型名作为同款判定键
 * 去掉括号补充说明、路径前缀、日期快照后缀与修饰词后只保留字母数字，
 * 因此 DeepSeek-V4.1-Flash、deepseek-v4-1-flash、DeepSeek-V4.1-Flash-1017 视为同款，
 * GLM-5.3 与 GLM-5.3-Flash 仍保持区分
 */
export function canonicalKey(view: ModelView): string {
  const candidates = [view.name, view.modelId.split('/').pop() ?? ''];
  for (const candidate of candidates) {
    const key = normalizeKey(candidate);
    if (key) return key;
  }
  return `id:${view.id}`;
}

function normalizeKey(raw: string): string {
  let key = raw.toLowerCase();
  if (!key.trim()) return '';
  key = key.split('/').pop() ?? key;
  key = key.replace(/[（(\[][^）)\]]*[）)\]]/g, '-');
  key = key.replace(/-(?:\d{4}|\d{6}|\d{8})(?=-|$)/g, '-');
  key = key.replace(new RegExp(`(^|-)(${KEY_NOISE.join('|')})(?=-|$)`, 'g'), '-');
  key = key.replace(/[^a-z0-9]/g, '');
  return key.length >= 3 ? key : '';
}

/** 综合价升序，无价格的排最后 */
function priceAsc(a: ModelView, b: ModelView): number {
  const av = a.blendedPerM ?? Number.POSITIVE_INFINITY;
  const bv = b.blendedPerM ?? Number.POSITIVE_INFINITY;
  if (av !== bv) return av - bv;
  return (a.inputPerM ?? Number.POSITIVE_INFINITY) - (b.inputPerM ?? Number.POSITIVE_INFINITY);
}

/** 把同款模型合并成一组，组内最低价条目作为主展示 */
export function groupViews(views: ModelView[]): ModelGroup[] {
  const buckets = new Map<string, ModelView[]>();
  for (const view of views) {
    const key = view.free ? `free:${view.id}` : canonicalKey(view);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(view);
    else buckets.set(key, [view]);
  }

  const groups: ModelGroup[] = [];
  for (const [key, bucket] of buckets) {
    const entries = [...bucket].sort(priceAsc);
    const perVendor: ModelView[] = [];
    for (const entry of entries) {
      if (!perVendor.some((item) => item.vendorId === entry.vendorId)) perVendor.push(entry);
    }
    const blended = entries
      .map((item) => item.blendedPerM)
      .filter((value): value is number => value !== null);
    groups.push({
      key,
      primary: entries[0],
      entries,
      perVendor,
      vendorCount: perVendor.length,
      maxBlended: blended.length ? Math.max(...blended) : null,
    });
  }
  return groups;
}

/** 单条目包成只含一条的分组，便于统一渲染 */
export function singleGroup(view: ModelView): ModelGroup {
  return {
    key: `single:${view.id}`,
    primary: view,
    entries: [view],
    perVendor: [view],
    vendorCount: 1,
    maxBlended: view.blendedPerM,
  };
}

/** 未使用的类型占位导出，保证 ModelEntry 在本模块被引用 */
export type { ModelEntry };
