import type { DisplayUnit, ThemeMode } from '../types';
import { MAX_COMPARE } from './constants';

export const STORAGE_KEYS = {
  settings: 'llmradar.settings.v1',
  /** 以下为旧版本遗留键，只在「清空本地数据」时一并删除 */
  dataset: 'llmradar.dataset.v1',
  sync: 'llmradar.sync.v1',
  aa: 'llmradar.aa.v1',
  aaDataset: 'llmradar.aa.dataset.v1',
  watch: 'llmradar.watch.v1',
} as const;

/** 关注清单最多 50 款，存同款归一化键，切换合并模式不会丢 */
export const MAX_WATCH = 50;

export function loadWatch(): string[] {
  const stored = read<string[]>(STORAGE_KEYS.watch);
  if (!Array.isArray(stored)) return [];
  return [...new Set(stored.filter((key) => typeof key === 'string'))].slice(0, MAX_WATCH);
}

export function saveWatch(keys: string[]): void {
  write(STORAGE_KEYS.watch, [...new Set(keys)].slice(0, MAX_WATCH));
}

export interface AppSettings {
  theme: ThemeMode;
  displayUnit: DisplayUnit;
  vendorFilter: string[];
  /** 美元兑人民币汇率，用于跨币种比较与套餐换算 */
  usdCnyRate: number;
  /** 套餐页是否把美元档折算成人民币展示 */
  plansShowCny: boolean;
  /** 套餐页是否展示备注与信息来源 */
  plansShowNotes: boolean;
  /** 套餐页是否展示评价与信息来源 */
  plansShowReviews: boolean;
  /** 是否隐藏数据里标记为海外的平台 */
  hideOverseas: boolean;
  /** 价格页展示形态：卡片、表格或纯图标 */
  catalogView: 'card' | 'table' | 'icon';
  /** 对比清单中的模型 id */
  compareIds: string[];
  /** 卡片悬停时是否透出 AI 娘看板娘 */
  moeCards: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  displayUnit: 'per_1m_tokens',
  vendorFilter: [],
  usdCnyRate: 7.2,
  plansShowCny: false,
  plansShowNotes: true,
  plansShowReviews: true,
  hideOverseas: true,
  catalogView: 'card',
  compareIds: [],
  moeCards: false,
};

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 存储不可用时静默降级为内存态 */
  }
}

function remove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function loadSettings(): AppSettings {
  const stored = read<Partial<AppSettings>>(STORAGE_KEYS.settings);
  if (!stored) return { ...DEFAULT_SETTINGS };
  // 显式挑字段：旧版本写入的 apiKeys / aaApiKey / dataSourceUrl 等不再带进来
  return {
    theme: stored.theme ?? DEFAULT_SETTINGS.theme,
    displayUnit: stored.displayUnit ?? DEFAULT_SETTINGS.displayUnit,
    vendorFilter: Array.isArray(stored.vendorFilter) ? stored.vendorFilter : [],
    usdCnyRate: Number(stored.usdCnyRate) > 0 ? Number(stored.usdCnyRate) : DEFAULT_SETTINGS.usdCnyRate,
    plansShowCny: typeof stored.plansShowCny === 'boolean' ? stored.plansShowCny : DEFAULT_SETTINGS.plansShowCny,
    plansShowNotes: typeof stored.plansShowNotes === 'boolean' ? stored.plansShowNotes : DEFAULT_SETTINGS.plansShowNotes,
    plansShowReviews: typeof stored.plansShowReviews === 'boolean' ? stored.plansShowReviews : DEFAULT_SETTINGS.plansShowReviews,
    hideOverseas: typeof stored.hideOverseas === 'boolean' ? stored.hideOverseas : DEFAULT_SETTINGS.hideOverseas,
    catalogView:
      stored.catalogView === 'table' || stored.catalogView === 'icon' ? stored.catalogView : 'card',
    moeCards: typeof stored.moeCards === 'boolean' ? stored.moeCards : DEFAULT_SETTINGS.moeCards,
    compareIds: Array.isArray(stored.compareIds)
      ? stored.compareIds.filter((id): id is string => typeof id === 'string').slice(0, MAX_COMPARE)
      : [],
  };
}

export function saveSettings(settings: AppSettings): void {
  write(STORAGE_KEYS.settings, settings);
}

export function clearLocalData(): void {
  remove(STORAGE_KEYS.dataset);
  remove(STORAGE_KEYS.aa);
  remove(STORAGE_KEYS.aaDataset);
  remove(STORAGE_KEYS.sync);
  remove(STORAGE_KEYS.watch);
  remove(STORAGE_KEYS.settings);
}
