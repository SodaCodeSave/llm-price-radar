import type { ModelCategory, ModelView } from '../types';
import { canonicalKey, toPerMillion } from './pricing';

/** 每月调用量与平均 token 规模 */
export interface Workload {
  /** 每月请求次数 */
  requests: number;
  /** 每次请求平均输入 tokens */
  inputTokens: number;
  /** 每次请求平均输出 tokens */
  outputTokens: number;
  /** 输入侧缓存命中率，0 – 1 */
  cacheHitRate: number;
}

/** 计价口径：标准刊例价，或含闲时与长度分档的最低档 */
export type TierMode = 'standard' | 'best';

/** 沙盘的筛选与计价配置 */
export interface SandboxConfig {
  workload: Workload;
  tierMode: TierMode;
  /** 类型筛选，all 表示不限制 */
  category: ModelCategory | 'all';
  /** 平台筛选，空数组表示不限制 */
  vendors: string[];
  /** 厂家系列筛选 */
  familyFilter: string[];
  /** 输入单价档位 */
  priceBands: string[];
  /** 参数规模档位 */
  sizeBands: string[];
  /** 标签与特性分组 */
  tagFilter: string[];
  /** 隐藏低于最新两个版本的旧模型 */
  hideStale: boolean;
  /** 同款模型跨平台只保留最低价 */
  merge: boolean;
  /** 是否把免额度条目一并计入（默认不计，避免 0 元霸榜） */
  includeFree: boolean;
}

/** 单个条目在给定工况下的账单结果 */
export interface CostRow {
  view: ModelView;
  /** 月账单（元） */
  monthly: number;
  /** 每千次请求的成本（元） */
  perKilo: number;
  /** 缓存命中带来的月节省（元） */
  cacheSaving: number;
  /** 缓存节省占未命中时账单的比例，0 – 1 */
  cacheSavingPct: number;
  /** 命中率 100% 时的节省上限比例，用于提示缓存潜力 */
  cachePotentialPct: number;
  /** 走最低分档相对标准价的节省比例，0 – 1 */
  tierSavingPct: number;
  /** 数据里是否提供了缓存命中价 */
  hasCachePrice: boolean;
  /** 是否存在比标准价更便宜的分档 */
  hasTierPrice: boolean;
  inputPrice: number;
  cachedPrice: number;
  outputPrice: number;
  free: boolean;
  /** 同款合并后覆盖的平台数，未合并时为 1 */
  vendorCount: number;
  /** 同款合并后最低价所属平台名 */
  cheapestVendor: string;
}

/** 平台维度的最低账单 */
export interface VendorRow {
  vendorId: string;
  vendorName: string;
  row: CostRow;
  /** 该平台参与计算的条目数 */
  modelCount: number;
}

const PER_MILLION = 1_000_000;

const SANDBOX_KEY = 'llmradar.sandbox.v1';

export const DEFAULT_CONFIG: SandboxConfig = {
  workload: { requests: 100_000, inputTokens: 2_000, outputTokens: 500, cacheHitRate: 0 },
  tierMode: 'standard',
  category: 'all',
  vendors: [],
  familyFilter: [],
  priceBands: [],
  sizeBands: [],
  tagFilter: [],
  hideStale: true,
  merge: true,
  includeFree: false,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 把单价换算成「元 / 百万 tokens」，无效值返回 null */
function priceOf(value: number | null | undefined, unit: ModelView['unit']): number | null {
  if (value === null || value === undefined) return null;
  return toPerMillion(value, unit ?? 'per_1m_tokens');
}

/** 一个月账单：输入按缓存命中率拆成命中与未命中两部分 */
function billOf(input: number, cached: number, output: number, workload: Workload): number {
  const inputTokens = workload.requests * workload.inputTokens;
  const cacheTokens = inputTokens * clamp(workload.cacheHitRate, 0, 1);
  const freshTokens = inputTokens - cacheTokens;
  const outputTokens = workload.requests * workload.outputTokens;
  return (freshTokens * input + cacheTokens * cached + outputTokens * output) / PER_MILLION;
}

/** 计算单个条目在当前工况下的账单 */
function rowOf(view: ModelView, workload: Workload, tierMode: TierMode): CostRow | null {
  const baseInput = view.free ? 0 : priceOf(view.input, view.unit);
  const baseOutput = view.free ? 0 : priceOf(view.output, view.unit);
  if (baseOutput === null) return null;
  const baseCached = view.free ? 0 : priceOf(view.cachedInput ?? null, view.unit);
  const input = baseInput ?? 0;
  const cached = baseCached ?? input;

  const standard = billOf(input, cached, baseOutput, workload);
  const noCache = billOf(input, input, baseOutput, workload);
  const fullCache = billOf(input, cached, baseOutput, { ...workload, cacheHitRate: 1 });

  /* 分档价取各档单独计费后最低的一种，缺字段的档位沿用标准价 */
  let best = standard;
  for (const tier of view.tiers ?? []) {
    const tierInput = priceOf(tier.input ?? null, tier.unit) ?? input;
    const tierOutput = priceOf(tier.output ?? null, tier.unit) ?? baseOutput;
    const tierCached = priceOf(tier.cachedInput ?? null, tier.unit) ?? tierInput;
    const cost = billOf(tierInput, tierCached, tierOutput, workload);
    if (cost < best) best = cost;
  }

  const monthly = tierMode === 'best' ? best : standard;
  const cacheSaving = monthly >= noCache ? 0 : noCache - monthly;
  const perKilo = workload.requests > 0 ? monthly / (workload.requests / 1000) : 0;

  return {
    view,
    monthly,
    perKilo,
    cacheSaving,
    cacheSavingPct: noCache > 0 ? cacheSaving / noCache : 0,
    cachePotentialPct: noCache > 0 ? Math.max(0, (noCache - fullCache) / noCache) : 0,
    tierSavingPct: standard > 0 ? Math.max(0, (standard - best) / standard) : 0,
    hasCachePrice: baseCached !== null && baseCached < input,
    hasTierPrice: best < standard - 1e-9,
    inputPrice: input,
    cachedPrice: cached,
    outputPrice: baseOutput,
    free: Boolean(view.free) || (input === 0 && baseOutput === 0),
    vendorCount: 1,
    cheapestVendor: view.vendor.name,
  };
}

/** 全库换算成月账单，按金额升序返回；向量模型与免额度条目按配置排除 */
export function costRows(views: ModelView[], config: SandboxConfig): CostRow[] {
  const rows: CostRow[] = [];
  for (const view of views) {
    /* 向量模型的输入价按 embedding 计费，与生成式工况不可比 */
    if (view.category === 'embedding') continue;
    if (config.category !== 'all' && view.category !== config.category) continue;
    const row = rowOf(view, config.workload, config.tierMode);
    if (!row) continue;
    if (!config.includeFree && row.free) continue;
    rows.push(row);
  }
  return rows.sort((a, b) => {
    if (a.free !== b.free) return a.free ? 1 : -1;
    return a.monthly - b.monthly;
  });
}

/** 同款模型跨平台只保留最低账单的一条，平台数与最低价来源一并带出 */
export function mergeCostRows(rows: CostRow[]): CostRow[] {
  const buckets = new Map<string, { row: CostRow; vendors: Set<string> }>();
  for (const row of rows) {
    const key = canonicalKey(row.view);
    const bucket = buckets.get(key);
    if (!bucket) {
      buckets.set(key, { row, vendors: new Set([row.view.vendorId]) });
      continue;
    }
    bucket.vendors.add(row.view.vendorId);
    if (row.monthly < bucket.row.monthly) bucket.row = row;
  }
  const merged: CostRow[] = [];
  for (const { row, vendors } of buckets.values()) {
    merged.push({
      ...row,
      vendorCount: vendors.size,
      cheapestVendor: row.view.vendor.name,
    });
  }
  return merged.sort((a, b) => {
    if (a.free !== b.free) return a.free ? 1 : -1;
    return a.monthly - b.monthly;
  });
}

/** 每个平台的最低账单，按金额升序 */
export function vendorRows(rows: CostRow[]): VendorRow[] {
  const buckets = new Map<string, VendorRow>();
  for (const row of rows) {
    const current = buckets.get(row.view.vendorId);
    if (!current) {
      buckets.set(row.view.vendorId, {
        vendorId: row.view.vendorId,
        vendorName: row.view.vendor.name,
        row,
        modelCount: 1,
      });
      continue;
    }
    current.modelCount += 1;
    if (row.monthly < current.row.monthly) current.row = row;
  }
  return [...buckets.values()].sort((a, b) => a.row.monthly - b.row.monthly);
}

/** 中位数，空集返回 null */
export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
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

/** 百分比格式化 */
export function formatPct(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return '—';
  return `${(ratio * 100).toFixed(0)}%`;
}

/** 计费口径里可选的模型类型 */
const CATEGORY_VALUES: ModelCategory[] = ['chat', 'reasoning', 'code', 'vision', 'multimodal', 'embedding'];

/** 只保留字符串数组字段 */
function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/** 读取上次的沙盘配置，非法字段回落到默认值 */
export function loadSandboxConfig(): SandboxConfig {
  try {
    const raw = window.localStorage.getItem(SANDBOX_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SandboxConfig>;
    const workload = parsed.workload ?? DEFAULT_CONFIG.workload;
    const positive = (value: unknown, fallback: number) =>
      Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : fallback;
    return {
      workload: {
        requests: positive(workload.requests, DEFAULT_CONFIG.workload.requests),
        inputTokens: positive(workload.inputTokens, DEFAULT_CONFIG.workload.inputTokens),
        outputTokens: positive(workload.outputTokens, DEFAULT_CONFIG.workload.outputTokens),
        cacheHitRate: clamp(positive(workload.cacheHitRate, 0), 0, 1),
      },
      tierMode: parsed.tierMode === 'best' ? 'best' : 'standard',
      category: CATEGORY_VALUES.includes(parsed.category as ModelCategory) ? (parsed.category as ModelCategory) : 'all',
      vendors: stringList(parsed.vendors),
      familyFilter: stringList(parsed.familyFilter),
      priceBands: stringList(parsed.priceBands),
      sizeBands: stringList(parsed.sizeBands),
      tagFilter: stringList(parsed.tagFilter),
      hideStale: parsed.hideStale !== false,
      merge: parsed.merge !== false,
      includeFree: parsed.includeFree === true,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

/** 保存沙盘配置，存储不可用时静默跳过 */
export function saveSandboxConfig(config: SandboxConfig): void {
  try {
    window.localStorage.setItem(SANDBOX_KEY, JSON.stringify(config));
  } catch {
    /* 隐私模式下忽略 */
  }
}
