import { useEffect, useMemo, useState } from 'react';
import builtinDataset from '../data/pricing.json';
import { AA_SNAPSHOT, buildMetrics } from '../lib/aa';
import { buildViews, isValidDataset } from '../lib/pricing';
import { loadCachedAA, loadCachedDataset, loadSettings, saveSettings } from '../lib/storage';
import type { AppSettings } from '../lib/storage';
import type { AADataset, PricingDataset } from '../types';

const FALLBACK: PricingDataset = builtinDataset as unknown as PricingDataset;

function initialDataset(): { data: PricingDataset; origin: 'builtin' | 'cache' } {
  const cached = loadCachedDataset<PricingDataset>();
  // 内置数据比缓存新时（例如站点更新了内置数据集）优先用内置，避免旧缓存把新增模型盖掉
  const cacheIsStale =
    !cached ||
    !isValidDataset(cached.dataset) ||
    Date.parse(cached.dataset.generatedAt ?? '') < Date.parse(FALLBACK.generatedAt ?? '');
  if (!cacheIsStale && cached) {
    return { data: cached.dataset, origin: 'cache' };
  }
  return { data: FALLBACK, origin: 'builtin' };
}

/**
 * 公测静态版的状态层。
 * 价格与排行榜数据随构建产物一起发布（由 GitHub Actions 定时抓取），
 * 运行时只读内置 JSON（+ 可选的本地缓存），不发起任何网络请求，也不需要任何密钥。
 */
export function useAppState() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [dataset] = useState<PricingDataset>(() => initialDataset().data);
  const [origin] = useState<'builtin' | 'cache'>(() => initialDataset().origin);
  const [aa] = useState<AADataset>(() => {
    const cached = loadCachedAA<AADataset>();
    return cached && Array.isArray(cached.dataset.models) ? cached.dataset : AA_SNAPSHOT;
  });
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const patchSettings = useMemo(
    () => (patch: Partial<AppSettings>) => setSettings((prev) => ({ ...prev, ...patch })),
    [],
  );

  const views = useMemo(() => buildViews(dataset), [dataset]);

  const aaMetrics = useMemo(
    () => buildMetrics(aa.models, views, settings.usdCnyRate),
    [aa, views, settings.usdCnyRate],
  );

  const vendorStats = useMemo(() => {
    const stats = new Map<string, number>();
    for (const model of dataset.models) {
      stats.set(model.vendorId, (stats.get(model.vendorId) ?? 0) + 1);
    }
    return stats;
  }, [dataset]);

  return {
    settings,
    patchSettings,
    dataset,
    origin,
    views,
    vendorStats,
    aa,
    aaMetrics,
  };
}

export type AppState = ReturnType<typeof useAppState>;
