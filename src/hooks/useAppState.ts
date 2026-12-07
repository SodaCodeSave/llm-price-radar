import { useCallback, useEffect, useMemo, useState } from 'react';
import { AA_SNAPSHOT, buildEntryMatches, buildMetrics } from '../lib/aa';
import { buildLMArenaIndex, capabilityOf, LMARENA_SNAPSHOT } from '../lib/capabilities';
import { buildViews } from '../lib/pricing';
import { STORAGE_KEYS, loadSettings, saveSettings } from '../lib/storage';
import type { AppSettings } from '../lib/storage';
import type { CapabilityScores, PricingDataset } from '../types';

const EMPTY_DATASET: PricingDataset = {
  schemaVersion: 0,
  generatedAt: '',
  currency: 'CNY',
  vendors: [],
  models: [],
};

/** 首屏价格数据按静态资源拉取，路径跟随站点部署目录 */
const DATA_URL = new URL('data/pricing-core.json', document.baseURI).toString();

function isValidDataset(value: unknown): value is PricingDataset {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as PricingDataset;
  return Array.isArray(candidate.models) && candidate.models.length > 0 && Array.isArray(candidate.vendors);
}

/** 读取上次成功加载的数据副本，供网络失败时兜底 */
function readCachedDataset(): PricingDataset | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.dataset);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidDataset(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedDataset(dataset: PricingDataset): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.dataset, JSON.stringify(dataset));
  } catch {
    /* 配额不足或隐私模式下静默跳过，不影响主流程 */
  }
}

async function fetchDataset(signal: AbortSignal): Promise<PricingDataset> {
  const response = await fetch(DATA_URL, { signal, cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload: unknown = await response.json();
  if (!isValidDataset(payload)) throw new Error('数据格式异常');
  return payload;
}

function describeError(error: unknown): string {
  if (error instanceof TypeError) return '网络连接失败，无法读取价格数据';
  if (error instanceof Error) return error.message;
  return '未知错误';
}

/**
 * 公测静态版的状态层。
 * 价格与排行榜数据随构建产物一起发布（由 GitHub Actions 定时抓取），
 * 运行时只读站点内置 JSON，不发起第三方请求，也不需要任何密钥。
 * 首屏只拉精简后的 pricing-core.json，完整画像在打开详情时按平台懒加载。
 */
export function useAppState() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [dataset, setDataset] = useState<PricingDataset | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [attempt, setAttempt] = useState(0);

  /* 两份评测快照随构建发布，运行期不会变化，直接使用模块常量 */
  const aa = AA_SNAPSHOT;
  const lmarena = LMARENA_SNAPSHOT;

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  /* 没有时段价的模型不随时间变化，避免每分钟重建整份视图 */
  const hasTimePricing = useMemo(
    () => (dataset?.models ?? []).some((model) => (model.tiers?.length ?? 0) > 0),
    [dataset],
  );

  /* 时段价按分钟刷新，跨过高峰 / 空闲边界时自动切换展示价 */
  useEffect(() => {
    if (!hasTimePricing) return;
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, [hasTimePricing]);

  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    setLoading(true);
    setLoadError(null);

    fetchDataset(controller.signal)
      .then((payload) => {
        if (!alive) return;
        setDataset(payload);
        setFromCache(false);
        writeCachedDataset(payload);
      })
      .catch((error: unknown) => {
        if (!alive || controller.signal.aborted) return;
        const fallback = readCachedDataset();
        if (fallback) {
          setDataset(fallback);
          setFromCache(true);
          return;
        }
        setLoadError(describeError(error));
        console.error('[data] 价格数据加载失败', error);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
      controller.abort();
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setAttempt((prev) => prev + 1);
  }, []);

  const patchSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const ready = dataset !== null;
  const rawDataset = dataset ?? EMPTY_DATASET;
  const overseasVendors = useMemo(
    () => rawDataset.vendors.filter((vendor) => vendor.region === 'overseas'),
    [rawDataset],
  );
  const overseasVendorIds = useMemo(
    () => new Set(overseasVendors.map((vendor) => vendor.id)),
    [overseasVendors],
  );
  const current = useMemo(() => {
    if (!settings.hideOverseas || !overseasVendorIds.size) return rawDataset;
    return {
      ...rawDataset,
      vendors: rawDataset.vendors.filter((vendor) => !overseasVendorIds.has(vendor.id)),
      models: rawDataset.models.filter((model) => !overseasVendorIds.has(model.vendorId)),
    };
  }, [rawDataset, settings.hideOverseas, overseasVendorIds]);
  const views = useMemo(() => buildViews(current, now), [current, now]);

  const aaMetrics = useMemo(
    () => buildMetrics(aa.models, views, settings.usdCnyRate),
    [aa, views, settings.usdCnyRate],
  );

  const aaEntryMatches = useMemo(
    () => buildEntryMatches(aa.models, views, settings.usdCnyRate),
    [aa, views, settings.usdCnyRate],
  );

  const lmarenaIndex = useMemo(() => buildLMArenaIndex(lmarena), [lmarena]);
  const abilityDates = useMemo(
    () => ({ aa: aa.scoresUpdatedAt ?? aa.fetchedAt, lmarena: lmarena.publishDate }),
    [aa.scoresUpdatedAt, aa.fetchedAt, lmarena.publishDate],
  );
  const capabilities = useMemo(
    () =>
      new Map<string, CapabilityScores>(
        views.map((view) => [
          view.id,
          capabilityOf(view, aaMetrics, lmarenaIndex, abilityDates),
        ]),
      ),
    [views, aaMetrics, lmarenaIndex, abilityDates],
  );

  const vendorStats = useMemo(() => {
    const stats = new Map<string, number>();
    for (const model of current.models) {
      stats.set(model.vendorId, (stats.get(model.vendorId) ?? 0) + 1);
    }
    return stats;
  }, [current]);

  return {
    ready,
    loading,
    loadError,
    fromCache,
    reload,
    settings,
    patchSettings,
    dataset: current,
    overseasVendors,
    views,
    vendorStats,
    aa,
    aaMetrics,
    aaEntryMatches,
    lmarena,
    lmarenaIndex,
    abilityDates,
    capabilities,
  };
}
