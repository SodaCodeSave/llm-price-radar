import { useEffect, useMemo, useState } from 'react';
import builtinDataset from '../data/pricing.json';
import { AA_SNAPSHOT, buildMetrics } from '../lib/aa';
import { buildViews } from '../lib/pricing';
import { loadSettings, saveSettings } from '../lib/storage';
import type { AppSettings } from '../lib/storage';
import type { AADataset, PricingDataset } from '../types';

const DATASET = builtinDataset as unknown as PricingDataset;

/**
 * 公测静态版的状态层。
 * 价格与排行榜数据随构建产物一起发布（由 GitHub Actions 定时抓取），
 * 运行时只读内置 JSON，不发起任何网络请求，也不需要任何密钥。
 */
export function useAppState() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [dataset] = useState<PricingDataset>(DATASET);
  const [aa] = useState<AADataset>(AA_SNAPSHOT);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  /* 时段价按分钟刷新，跨过高峰 / 空闲边界时自动切换展示价 */
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const patchSettings = useMemo(
    () => (patch: Partial<AppSettings>) => setSettings((prev) => ({ ...prev, ...patch })),
    [],
  );

  const views = useMemo(() => buildViews(dataset, now), [dataset, now]);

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
    views,
    vendorStats,
    aa,
    aaMetrics,
  };
}

export type AppState = ReturnType<typeof useAppState>;
