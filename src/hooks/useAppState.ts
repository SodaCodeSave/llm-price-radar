import { useEffect, useMemo, useState } from 'react';
import { AA_SNAPSHOT, buildMetrics } from '../lib/aa';
import { buildViews } from '../lib/pricing';
import { loadSettings, saveSettings } from '../lib/storage';
import type { AppSettings } from '../lib/storage';
import type { AADataset, PricingDataset } from '../types';

const EMPTY_DATASET: PricingDataset = {
  schemaVersion: 0,
  generatedAt: '',
  currency: 'CNY',
  vendors: [],
  models: [],
};

/**
 * 公测静态版的状态层。
 * 价格与排行榜数据随构建产物一起发布（由 GitHub Actions 定时抓取），
 * 运行时只读内置 JSON，不发起任何网络请求，也不需要任何密钥。
 * 首屏只拉精简后的 pricing-core.json，完整画像在打开详情时按平台懒加载。
 */
export function useAppState() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [dataset, setDataset] = useState<PricingDataset | null>(null);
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

  /* 价格数据体积较大，异步加载让首屏先出骨架，避免主线程解析阻塞首帧 */
  useEffect(() => {
    let alive = true;
    import('../data/pricing-core.json')
      .then((module) => {
        if (alive) setDataset(module.default as unknown as PricingDataset);
      })
      .catch((error) => {
        console.error('[data] 价格数据加载失败', error);
      });
    return () => {
      alive = false;
    };
  }, []);

  const patchSettings = useMemo(
    () => (patch: Partial<AppSettings>) => setSettings((prev) => ({ ...prev, ...patch })),
    [],
  );

  const ready = dataset !== null;
  const current = dataset ?? EMPTY_DATASET;
  const views = useMemo(() => buildViews(current, now), [current, now]);

  const aaMetrics = useMemo(
    () => buildMetrics(aa.models, views, settings.usdCnyRate),
    [aa, views, settings.usdCnyRate],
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
    settings,
    patchSettings,
    dataset: current,
    views,
    vendorStats,
    aa,
    aaMetrics,
  };
}

export type AppState = ReturnType<typeof useAppState>;
