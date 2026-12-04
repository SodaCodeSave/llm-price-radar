import type { DisplayUnit, RefreshInterval, ThemeMode } from '../types';

export const STORAGE_KEYS = {
  settings: 'llmradar.settings.v1',
  dataset: 'llmradar.dataset.v1',
  sync: 'llmradar.sync.v1',
  aa: 'llmradar.aa.v1',
  aaDataset: 'llmradar.aa.dataset.v1',
} as const;

export interface AppSettings {
  theme: ThemeMode;
  displayUnit: DisplayUnit;
  refreshInterval: RefreshInterval;
  autoRefreshOnStart: boolean;
  dataSourceUrl: string;
  vendorFilter: string[];
  apiKeys: Record<string, string>;
  /** Artificial Analysis API Key，用于实时拉取排行榜 */
  aaApiKey: string;
  /** 人民币兑美元汇率，用于跨币种比较 */
  usdCnyRate: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  displayUnit: 'per_1m_tokens',
  refreshInterval: 'off',
  autoRefreshOnStart: false,
  dataSourceUrl: './data/pricing.json',
  vendorFilter: [],
  apiKeys: {},
  aaApiKey: '',
  usdCnyRate: 7.2,
};

export interface SyncState {
  lastSyncedAt: string | null;
  lastResult: 'ok' | 'error' | 'never';
  lastMessage: string;
  datasetGeneratedAt: string | null;
}

export const DEFAULT_SYNC: SyncState = {
  lastSyncedAt: null,
  lastResult: 'never',
  lastMessage: '尚未检查更新',
  datasetGeneratedAt: null,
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
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    apiKeys: { ...(stored.apiKeys ?? {}) },
    aaApiKey: stored.aaApiKey ?? '',
    usdCnyRate: Number(stored.usdCnyRate) > 0 ? Number(stored.usdCnyRate) : DEFAULT_SETTINGS.usdCnyRate,
    vendorFilter: Array.isArray(stored.vendorFilter) ? stored.vendorFilter : [],
  };
}

export function saveSettings(settings: AppSettings): void {
  write(STORAGE_KEYS.settings, settings);
}

export function loadSyncState(): SyncState {
  return { ...DEFAULT_SYNC, ...(read<Partial<SyncState>>(STORAGE_KEYS.sync) ?? {}) };
}

export function saveSyncState(state: SyncState): void {
  write(STORAGE_KEYS.sync, state);
}

export function loadCachedDataset<T>(): { dataset: T; cachedAt: string } | null {
  const stored = read<{ dataset: T; cachedAt: string }>(STORAGE_KEYS.dataset);
  if (!stored || !stored.dataset) return null;
  return stored;
}

export function saveCachedDataset<T>(dataset: T): string {
  const cachedAt = new Date().toISOString();
  write(STORAGE_KEYS.dataset, { dataset, cachedAt });
  return cachedAt;
}

export function clearLocalData(): void {
  remove(STORAGE_KEYS.dataset);
  remove(STORAGE_KEYS.aa);
  remove(STORAGE_KEYS.aaDataset);
  remove(STORAGE_KEYS.sync);
  remove(STORAGE_KEYS.settings);
}

export interface AASyncState {
  lastSyncedAt: string | null;
  lastResult: 'ok' | 'error' | 'never';
  lastMessage: string;
  source: 'snapshot' | 'live';
}

export const DEFAULT_AA_SYNC: AASyncState = {
  lastSyncedAt: null,
  lastResult: 'never',
  lastMessage: '使用内置快照',
  source: 'snapshot',
};

export function loadAASyncState(): AASyncState {
  return { ...DEFAULT_AA_SYNC, ...(read<Partial<AASyncState>>(STORAGE_KEYS.aa) ?? {}) };
}

export function saveAASyncState(state: AASyncState): void {
  write(STORAGE_KEYS.aa, state);
}

export function loadCachedAA<T>(): { dataset: T; cachedAt: string } | null {
  const stored = read<{ dataset: T; cachedAt: string }>(STORAGE_KEYS.aaDataset);
  if (!stored || !stored.dataset) return null;
  return stored;
}

export function saveCachedAA<T>(dataset: T): string {
  const cachedAt = new Date().toISOString();
  write(STORAGE_KEYS.aaDataset, { dataset, cachedAt });
  return cachedAt;
}
