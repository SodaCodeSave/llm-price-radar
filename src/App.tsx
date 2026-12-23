import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FilterSidebar } from './components/FilterSidebar';
import { hasBrandGlyph } from './components/BrandAvatars';
import { CompareTray } from './components/CompareTray';
import { Icon, type IconName } from './components/Icons';
import { ModelCard } from './components/ModelCard';
import { ModelIconGrid } from './components/ModelIconGrid';
import { ModelSheet } from './components/ModelSheet';
import { ModelTable } from './components/ModelTable';
import { Watchlist } from './components/Watchlist';
import { useAppState } from './hooks/useAppState';
import { useHashSync } from './hooks/useHashSync';
import { clearLocalData, loadWatch, saveWatch } from './lib/storage';
import { isWatched, toggleWatch, watchKeyOf } from './lib/watch';
import { canonicalKey, copyText, formatDateTime, formatPrice, groupViews, singleGroup } from './lib/pricing';
import { activeFilterCount, applyFilters, type FilterSelection } from './lib/filters';
import { staleModelIds } from './lib/version';
import { HAS_CHANGES } from './lib/changes';
import { unitShort } from './lib/constants';
import { MAX_COMPARE } from './lib/constants';
import { familyStatsOf } from './lib/family';
import { PAGE_META, RAIL_PAGES, TAB_PAGES, type Page } from './lib/pages';
import { SORT_OPTIONS, readRoute, shareUrlOf, type RouteState } from './lib/route';
import { compareModels } from './lib/sort';
import { FilledButton, IconButton, NavigationBar, NavigationTab, OutlinedTextField, TextButton } from './ui/controls';
import type { ModelCategory, ModelGroup, ModelView, SortKey } from './types';

/* 非首屏页面按需加载，避免首包带上排行榜与套餐页代码 */
const LeaderboardPage = lazy(() =>
  import('./components/LeaderboardPage').then((module) => ({ default: module.LeaderboardPage })),
);
const PlansPage = lazy(() =>
  import('./components/PlansPage').then((module) => ({ default: module.PlansPage })),
);
const SettingsPage = lazy(() =>
  import('./components/SettingsPage').then((module) => ({ default: module.SettingsPage })),
);
const ChangesPage = lazy(() =>
  import('./components/ChangesPage').then((module) => ({ default: module.ChangesPage })),
);
const CostSandboxPage = lazy(() =>
  import('./components/CostSandboxPage').then((module) => ({ default: module.CostSandboxPage })),
);
const ApiDocsPage = lazy(() =>
  import('./components/ApiDocsPage').then((module) => ({ default: module.ApiDocsPage })),
);

const PAGE_FALLBACK = (
  <div className="page-head">
    <p>加载中…</p>
  </div>
);

/** 列表首屏渲染条数，滚动到末尾再按批追加，避免一次性创建上千个节点 */
const PAGE_SIZE = 48;

/** 展示方式切换按钮 */
const VIEW_MODES: { value: 'card' | 'table' | 'icon'; title: string; icon: IconName }[] = [
  { value: 'card', title: '卡片视图', icon: 'grid' },
  { value: 'table', title: '表格视图', icon: 'table' },
  { value: 'icon', title: '图标视图', icon: 'apps' },
];

const INITIAL_ROUTE = readRoute(window.location.hash);

export default function App() {
  const state = useAppState();
  const {
    ready,
    loading,
    loadError,
    fromCache,
    reload,
    settings,
    patchSettings,
    dataset,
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
  } = state;

  const [page, setPage] = useState<Page>(INITIAL_ROUTE.page);
  const [query, setQuery] = useState(INITIAL_ROUTE.query);
  const [vendorFilter, setVendorFilter] = useState<string[]>(
    INITIAL_ROUTE.hasQuery ? INITIAL_ROUTE.vendorFilter : settings.vendorFilter,
  );
  const [category, setCategory] = useState<ModelCategory | 'all'>(INITIAL_ROUTE.category);
  const [familyFilter, setFamilyFilter] = useState<string[]>(INITIAL_ROUTE.familyFilter);
  const [priceBands, setPriceBands] = useState<string[]>(INITIAL_ROUTE.priceBands);
  const [sizeBands, setSizeBands] = useState<string[]>(INITIAL_ROUTE.sizeBands);
  const [tagFilter, setTagFilter] = useState<string[]>(INITIAL_ROUTE.tagFilter);
  const [minAa, setMinAa] = useState<string | null>(INITIAL_ROUTE.minAa);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sort, setSort] = useState<SortKey>(INITIAL_ROUTE.sort);
  const [mergeSame, setMergeSame] = useState(INITIAL_ROUTE.mergeSame);
  const [hideStale, setHideStale] = useState(INITIAL_ROUTE.hideStale);
  const [compareIds, setCompareIds] = useState<string[]>(
    INITIAL_ROUTE.compare.length ? INITIAL_ROUTE.compare : settings.compareIds,
  );
  const [compareOpen, setCompareOpen] = useState(INITIAL_ROUTE.openCompare);
  const [watch, setWatch] = useState<string[]>(loadWatch);
  const [watchOnly, setWatchOnly] = useState(INITIAL_ROUTE.watchOnly);
  const [catalogView, setCatalogView] = useState<'card' | 'table' | 'icon'>(settings.catalogView);
  const [renderLimit, setRenderLimit] = useState(PAGE_SIZE);
  const [activeGroup, setActiveGroup] = useState<ModelGroup | null>(null);
  const [routeModel, setRouteModel] = useState<string | null>(INITIAL_ROUTE.model);
  const [scrolled, setScrolled] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [snack, setSnack] = useState<{ id: number; message: string } | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const toast = useCallback((message: string) => {
    setSnack({ id: Date.now(), message });
  }, []);

  /* 从地址栏还原筛选状态 */
  const applyRoute = useCallback((route: RouteState) => {
    setQuery(route.query);
    setVendorFilter(route.vendorFilter);
    setCategory(route.category);
    setFamilyFilter(route.familyFilter);
    setPriceBands(route.priceBands);
    setSizeBands(route.sizeBands);
    setTagFilter(route.tagFilter);
    setMinAa(route.minAa);
    setSort(route.sort);
    setMergeSame(route.mergeSame);
    setHideStale(route.hideStale);
    /* 分享链接里带了对比清单时才覆盖，避免普通链接清空本地清单 */
    if (route.compare.length) setCompareIds(route.compare);
    setCompareOpen(route.openCompare);
    setWatchOnly(route.watchOnly);
  }, []);

  /* 地址栏变化：同步页面与深链模型，回到价格页时还原筛选 */
  const handleNavigate = useCallback(
    (route: RouteState) => {
      setPage(route.page);
      setRouteModel(route.model);
      // 只在回到价格页时还原筛选，离开时保留用户当前的筛选状态
      if (route.page === 'pricing') applyRoute(route);
      // 地址里没有 model 参数时收起详情，支持浏览器后退关闭
      if (route.page !== 'pricing' || !route.model) setActiveGroup(null);
    },
    [applyRoute],
  );

  /* 当前状态写回地址栏所需的全部可分享字段 */
  const hashRoute = useMemo<Omit<RouteState, 'hasQuery'>>(
    () => ({
      page,
      query,
      vendorFilter,
      category,
      familyFilter,
      priceBands,
      sizeBands,
      tagFilter,
      minAa,
      sort,
      hideStale,
      mergeSame,
      model: activeGroup?.key ?? routeModel,
      compare: compareIds,
      openCompare: compareOpen,
      watchOnly,
    }),
    [
      page,
      query,
      vendorFilter,
      category,
      familyFilter,
      priceBands,
      sizeBands,
      tagFilter,
      minAa,
      sort,
      hideStale,
      mergeSame,
      activeGroup?.key,
      routeModel,
      compareIds,
      compareOpen,
      watchOnly,
    ],
  );

  useHashSync(hashRoute, handleNavigate);

  /* 主题应用到根节点 */
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      if (settings.theme === 'system') {
        const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        root.dataset.theme = dark ? 'dark' : 'light';
      } else {
        root.dataset.theme = settings.theme;
      }
    };
    apply();
    if (settings.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme]);

  /* 隐藏海外平台时清掉已保存的相关厂商筛选，避免结果为空 */
  useEffect(() => {
    if (!settings.hideOverseas || !overseasVendors.length) return;
    const hiddenIds = new Set(overseasVendors.map((vendor) => vendor.id));
    const next = vendorFilter.filter((id) => !hiddenIds.has(id));
    if (next.length === vendorFilter.length) return;
    setVendorFilter(next);
    patchSettings({ vendorFilter: next });
  }, [settings.hideOverseas, overseasVendors, vendorFilter, patchSettings]);

  /* 展示方式与对比清单写回本地偏好 */
  useEffect(() => {
    patchSettings({ catalogView });
  }, [catalogView, patchSettings]);

  useEffect(() => {
    patchSettings({ compareIds });
  }, [compareIds, patchSettings]);

  /* 关注清单独立存储，清空设置时一并移除 */
  useEffect(() => {
    saveWatch(watch);
  }, [watch]);

  /* 顶栏分隔阴影与回到顶部按钮 */
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 4);
      setShowTop(window.scrollY > 900);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  /* snackbar 自动消失 */
  useEffect(() => {
    if (!snack) return;
    const timer = window.setTimeout(() => setSnack(null), 3200);
    return () => window.clearTimeout(timer);
  }, [snack]);

  /* 快捷键 / 聚焦搜索 */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
      if (typing) return;
      if (event.key === '/') {
        event.preventDefault();
        setPage('pricing');
        window.setTimeout(() => searchRef.current?.focus(), 30);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const officialVendors = useMemo(() => dataset.vendors.filter((vendor) => vendor.badge !== '聚合平台'), [dataset.vendors]);
  const platformVendors = useMemo(() => dataset.vendors.filter((vendor) => vendor.badge === '聚合平台'), [dataset.vendors]);

  const { familyStats, familyMap } = useMemo(() => familyStatsOf(views), [views]);

  const families = useMemo(() => {
    const main: [string, number][] = [];
    const other: [string, number][] = [];
    for (const item of familyStats) {
      if (item[0] === '未标注' || item[1] <= 3 || !hasBrandGlyph(item[0])) other.push(item);
      else main.push(item);
    }
    return { main, other, otherCount: other.reduce((sum, [, count]) => sum + count, 0) };
  }, [familyStats]);

  const staleIds = useMemo(() => staleModelIds(views), [views]);

  const filters = useMemo<FilterSelection>(
    () => ({ category, vendorFilter, familyFilter, priceBands, sizeBands, tagFilter, minAa, hideStale }),
    [category, vendorFilter, familyFilter, priceBands, sizeBands, tagFilter, minAa, hideStale],
  );

  const patchFilters = useCallback(
    (patch: Partial<FilterSelection>) => {
      if (patch.category !== undefined) setCategory(patch.category);
      if (patch.vendorFilter !== undefined) {
        setVendorFilter(patch.vendorFilter);
        patchSettings({ vendorFilter: patch.vendorFilter });
      }
      if (patch.familyFilter !== undefined) setFamilyFilter(patch.familyFilter);
      if (patch.priceBands !== undefined) setPriceBands(patch.priceBands);
      if (patch.sizeBands !== undefined) setSizeBands(patch.sizeBands);
      if (patch.tagFilter !== undefined) setTagFilter(patch.tagFilter);
      if (patch.minAa !== undefined) setMinAa(patch.minAa);
      if (patch.hideStale !== undefined) setHideStale(patch.hideStale);
    },
    [patchSettings],
  );

  /* 价格条按对数刻度绘制，需要全库最大值与正数最小值才能铺满区间 */
  const priceScale = useMemo(() => {
    let maxInput = 1;
    let maxOutput = 1;
    let minInput = Infinity;
    let minOutput = Infinity;
    for (const view of views) {
      const input = view.inputPerM;
      const output = view.outputPerM;
      if (input !== null) {
        if (input > maxInput) maxInput = input;
        if (input > 0 && input < minInput) minInput = input;
      }
      if (output !== null) {
        if (output > maxOutput) maxOutput = output;
        if (output > 0 && output < minOutput) minOutput = output;
      }
    }
    return {
      maxInput,
      maxOutput,
      minInput: minInput === Infinity ? 0 : minInput,
      minOutput: minOutput === Infinity ? 0 : minOutput,
    };
  }, [views]);

  const filtered = useMemo(() => {
    const list = applyFilters(views, filters, {
      familyMap,
      staleIds,
      query,
      metrics: aaMetrics,
      capabilities,
      arena: lmarenaIndex,
      abilityDates,
    });
    const scoped = watchOnly ? list.filter((view) => watch.includes(watchKeyOf(view))) : list;
    return [...scoped].sort((a, b) => compareModels(a, b, sort, aaMetrics));
  }, [views, filters, familyMap, staleIds, query, sort, aaMetrics, capabilities, lmarenaIndex, abilityDates, watchOnly, watch]);

  /* 未指定厂商时按同款合并，组内展示最低价 */
  const merged = mergeSame && vendorFilter.length === 0;

  const groups = useMemo(() => {
    if (!merged) return filtered.map(singleGroup);
    return groupViews(filtered).sort((a, b) => compareModels(a.primary, b.primary, sort, aaMetrics));
  }, [filtered, merged, sort, aaMetrics]);

  const allGroups = useMemo(
    () => (mergeSame ? groupViews(views) : views.map(singleGroup)),
    [views, mergeSame],
  );

  const watchedGroups = useMemo(() => {
    const seen = new Set<string>();
    return allGroups.filter((group) => {
      if (!isWatched(watch, group)) return false;
      const key = watchKeyOf(group.primary);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [allGroups, watch]);

  const handleToggleWatch = useCallback((group: ModelGroup) => {
    setWatch((prev) => toggleWatch(prev, group));
  }, []);

  const localByKey = useMemo(() => {
    const map = new Map<string, ModelView>();
    for (const view of views) {
      const key = canonicalKey(view);
      const previous = map.get(key);
      if (!previous || (view.blendedPerM ?? Infinity) < (previous.blendedPerM ?? Infinity)) {
        map.set(key, view);
      }
    }
    return map;
  }, [views]);

  /* 筛选、排序或展示方式变化后回到首批结果 */
  useEffect(() => {
    setRenderLimit(PAGE_SIZE);
  }, [query, vendorFilter, category, familyFilter, priceBands, sizeBands, tagFilter, minAa, sort, hideStale, mergeSame, catalogView, watchOnly]);

  const visibleGroups = useMemo(() => groups.slice(0, renderLimit), [groups, renderLimit]);
  const hasMore = groups.length > visibleGroups.length;

  /* 滚动到列表底部附近时自动追加下一批，按钮作为无 IO 环境的兜底 */
  useEffect(() => {
    if (!hasMore) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRenderLimit((prev) => prev + PAGE_SIZE);
        }
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, visibleGroups.length]);

  /* 深链/分享链接里的 model → 打开对应详情 */
  useEffect(() => {
    if (!ready || !routeModel) return;
    const target = allGroups.find((group) => group.key === routeModel);
    if (target) {
      setActiveGroup(target);
      setRouteModel(null);
      return;
    }
    /* 合并模式切换后 key 会变，回退到按模型 id 反查；兼容旧链接的 single:/free: 前缀 */
    const id = routeModel.replace(/^(?:single|free):/, '');
    const view = views.find((item) => item.id === id);
    if (!view) {
      /* 链接里的模型已下线或拼写错误，静默去掉参数 */
      setRouteModel(null);
      return;
    }
    const sameKey = views.filter((item) => canonicalKey(item) === canonicalKey(view));
    setActiveGroup(mergeSame ? groupViews(sameKey)[0] : singleGroup(view));
    setRouteModel(null);
  }, [ready, routeModel, allGroups, views, mergeSame]);

  /* 对比清单按当前筛选收敛，并按同款合并避免重复 */
  const compareGroups = useMemo(() => {
    if (!compareIds.length) return [];
    const selected = filtered.filter((view) => compareIds.includes(view.id));
    return groupViews(selected);
  }, [filtered, compareIds]);

  const toggleCompare = useCallback(
    (group: ModelGroup) => {
      const id = group.primary.id;
      setCompareIds((prev) => {
        if (prev.includes(id)) return prev.filter((item) => item !== id);
        if (prev.length >= MAX_COMPARE) {
          toast(`最多同时对比 ${MAX_COMPARE} 款模型`);
          return prev;
        }
        return [...prev, id];
      });
    },
    [toast],
  );

  /* 卡片顶部的价格概览：最低输入 / 最低输出 */
  const highlights = useMemo(() => {
    let cheapest: ModelView | null = null;
    let minOutput = Infinity;
    for (const view of views) {
      if (view.free) continue;
      if (view.inputPerM !== null) {
        if (!cheapest || view.inputPerM < (cheapest.inputPerM ?? 0)) cheapest = view;
      }
      if (view.outputPerM !== null && view.outputPerM < minOutput) minOutput = view.outputPerM;
    }
    return { cheapest, minOutput: minOutput === Infinity ? null : minOutput };
  }, [views]);

  const handleCopy = async (text: string, label: string) => {
    const ok = await copyText(text);
    toast(ok ? `${label} 已复制` : '复制失败，请手动选择');
  };

  /* 分享当前模型详情：保留筛选条件与对比清单，复制完整地址 */
  const handleShare = () => {
    void handleCopy(shareUrlOf({ ...hashRoute, model: activeGroup?.key ?? null, openCompare: false }), '详情链接');
  };

  /** 分享对比清单：链接直接展开对比面板 */
  const handleCompareShare = () => {
    void handleCopy(shareUrlOf({ ...hashRoute, model: null, openCompare: true }), '对比链接');
  };

  const handleTagClick = (tag: string) => {
    if (tag === '免费') {
      setQuery('');
      setPriceBands(['free']);
      return;
    }
    setQuery(tag);
  };

  const resetFilters = useCallback(() => {
    setQuery('');
    setVendorFilter([]);
    setCategory('all');
    setFamilyFilter([]);
    setPriceBands([]);
    setSizeBands([]);
    setTagFilter([]);
    setMinAa(null);
    setHideStale(false);
    setWatchOnly(false);
    patchSettings({ vendorFilter: [] });
  }, [patchSettings]);

  /* 打开某个模型所在的分组：同款多平台时合并展示，否则单条成组 */
  const openModel = useCallback(
    (model: ModelView) => {
      const sameKey = views.filter((item) => canonicalKey(item) === canonicalKey(model));
      setActiveGroup(sameKey.length > 1 ? groupViews(sameKey)[0] : singleGroup(model));
    },
    [views],
  );

  const hasFilter = activeFilterCount(filters) > 0 || query.trim() !== '' || watchOnly;
  const unit = settings.displayUnit;

  /* 价格数据未就绪时先出骨架，避免首屏空白；加载失败则给出可重试的说明页 */
  if (!ready) {
    if (!loading) {
      return (
        <div className="app">
          <div className="load-error">
            <div className="load-error__art">
              <Icon name="alert" size={30} />
            </div>
            <h1>价格数据没有加载出来</h1>
            <p className="load-error__reason">{loadError ?? '未知错误'}</p>
            <p className="load-error__hint">
              页面读取的是随站点发布的内置数据文件，通常是网络中断、代理拦截或浏览器缓存损坏导致的。
              如果之前成功打开过，会自动退回本地缓存。
            </p>
            <div className="load-error__actions">
              <FilledButton onClick={reload}>重新加载</FilledButton>
              <TextButton onClick={() => window.location.reload()}>刷新页面</TextButton>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="app" aria-busy="true">
        <div className="main">
          <header className="topbar topbar--raised">
            <div className="topbar__title">
              <h1>国内大模型价格速查</h1>
              <span>正在加载价格数据…</span>
            </div>
          </header>
          <div className="content">
            <div className="catalog-layout">
              <aside className="filter-sidebar" aria-hidden="true">
                <div className="skeleton skeleton--rail" />
              </aside>
              <div className="catalog-main">
                <div className="skeleton skeleton--search" />
                <div className="grid" aria-hidden="true">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <div className="skeleton" key={index} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <nav className="rail" aria-label="主导航">
        <div className="rail__logo">
          <Icon name="pricing" size={24} />
        </div>
        {RAIL_PAGES.map((id) => (
          <button
            key={id}
            type="button"
            className="rail__item"
            aria-current={page === id ? 'page' : undefined}
            onClick={() => setPage(id)}
          >
            <span className="rail__pill">
              <Icon name={PAGE_META[id].icon} size={22} />
            </span>
            {PAGE_META[id].railLabel}
          </button>
        ))}
        <span className="rail__spacer" />
      </nav>

      <div className="main">
        <header className={`topbar${scrolled ? ' topbar--raised' : ''}`}>
          <div className="topbar__title">
            <h1>{PAGE_META[page].title}</h1>
            <span>
              价格数据更新于 {formatDateTime(dataset.generatedAt).slice(0, 10)} · 每周自动抓取
            </span>
          </div>
          <div className="topbar__actions">
            {page === 'pricing' && import.meta.env.PROD ? (
              <a className="topbar__directory" href="./models/">模型目录</a>
            ) : null}
            <IconButton
              aria-label="设置"
              onClick={() => setPage(page === 'settings' ? 'pricing' : 'settings')}
              selected={page === 'settings'}
            >
              <Icon name="settings" size={20} className="ic--20" />
            </IconButton>
          </div>
        </header>

        {fromCache ? (
          <div className="notice notice--warn" role="status">
            <Icon name="alert" size={16} className="ic--sm" />
            <span>当前显示的是本地缓存的价格，可能落后于线上版本。</span>
            <TextButton onClick={reload}>重新获取</TextButton>
          </div>
        ) : null}

        <div className="content">
          {page === 'leaderboard' ? (
            <Suspense fallback={PAGE_FALLBACK}>
              <LeaderboardPage
                aa={aa}
                lmarena={lmarena}
                matches={aaEntryMatches}
                localByKey={localByKey}
                onOpenModel={openModel}
              />
            </Suspense>
          ) : page === 'sandbox' ? (
            <Suspense fallback={PAGE_FALLBACK}>
              <CostSandboxPage
                views={views}
                vendors={dataset.vendors}
                vendorStats={vendorStats}
                families={families}
                familyMap={familyMap}
                staleIds={staleIds}
                onOpenModel={openModel}
              />
            </Suspense>
          ) : page === 'changes' && HAS_CHANGES ? (
            <Suspense fallback={PAGE_FALLBACK}>
              <ChangesPage
                onOpenModel={(name) => {
                  setQuery(name);
                  setPage('pricing');
                  window.scrollTo({ top: 0 });
                }}
              />
            </Suspense>
          ) : page === 'plans' ? (
            <Suspense fallback={PAGE_FALLBACK}>
              <PlansPage
                usdCnyRate={settings.usdCnyRate}
                showCny={settings.plansShowCny}
                onToggleShowCny={(value) => patchSettings({ plansShowCny: value })}
                showNotes={settings.plansShowNotes}
                onToggleShowNotes={(value) => patchSettings({ plansShowNotes: value })}
                showReviews={settings.plansShowReviews}
                onToggleShowReviews={(value) => patchSettings({ plansShowReviews: value })}
              />
            </Suspense>
          ) : page === 'settings' ? (
            <Suspense fallback={PAGE_FALLBACK}>
              <SettingsPage
                settings={settings}
                modelCount={dataset.models.length}
                vendorCount={dataset.vendors.length}
                datasetGeneratedAt={dataset.generatedAt}
                overseasVendorNames={overseasVendors.map((vendor) => vendor.name)}
                aaModelCount={aa.models.length}
                aaFetchedAt={aa.fetchedAt}
                onPatch={patchSettings}
                onClear={() => {
                  clearLocalData();
                  window.location.reload();
                }}
                onToast={toast}
              />
            </Suspense>
          ) : page === 'api' ? (
            <Suspense fallback={PAGE_FALLBACK}>
              <ApiDocsPage />
            </Suspense>
          ) : (
            <>
              <div className="catalog-layout">
                <FilterSidebar
                  vendorGroups={{ official: officialVendors, platform: platformVendors }}
                  vendorStats={vendorStats}
                  families={families}
                  filters={filters}
                  staleCount={staleIds.size}
                  resultCount={groups.length}
                  onChange={patchFilters}
                  onReset={resetFilters}
                  open={filterOpen}
                  onToggle={() => setFilterOpen((prev) => !prev)}
                  showAbility
                  mergeSame={mergeSame}
                  onToggleMerge={() => setMergeSame((prev) => !prev)}
                  watchCount={watchedGroups.length}
                  watchOnly={watchOnly}
                  onToggleWatchOnly={() => setWatchOnly((prev) => !prev)}
                />

                <div className="catalog-main">
                  <Watchlist
                    groups={watchedGroups}
                    unit={unit}
                    watchOnly={watchOnly}
                    onOpen={setActiveGroup}
                    onToggleWatch={handleToggleWatch}
                    onToggleWatchOnly={() => setWatchOnly((prev) => !prev)}
                  />

                  <div className="search-region">
                    <OutlinedTextField
                      ref={searchRef}
                      className="search-field"
                      value={query}
                      placeholder="请输入模型名称、model id 或标签"
                      onInput={(event: Event) => setQuery((event.target as HTMLInputElement).value)}
                      aria-label="搜索模型"
                    >
                      <span slot="leading-icon" className="search-icon">
                        <Icon name="search" size={20} className="ic--20" />
                      </span>
                      {query ? (
                        <IconButton slot="trailing-icon" aria-label="清空搜索" onClick={() => setQuery('')}>
                          <Icon name="close" size={18} className="ic--18" />
                        </IconButton>
                      ) : null}
                    </OutlinedTextField>
                  </div>

                  <div className="stats stats--strip">
                    <div className="stat">
                      <div className="stat__label">
                        <Icon name="grid" size={12} className="ic--sm" />
                        收录模型
                      </div>
                      <div className="stat__value">
                        {allGroups.length}
                        <small>款</small>
                      </div>
                      <div className="stat__sub">共 {views.length} 个在售条目</div>
                    </div>
                    <div className="stat">
                      <div className="stat__label">
                        <Icon name="cloud" size={12} className="ic--sm" />
                        接入平台
                      </div>
                      <div className="stat__value">
                        {dataset.vendors.length}
                        <small>家</small>
                      </div>
                      <div className="stat__sub">官方与聚合平台</div>
                    </div>
                    <div className="stat">
                      <div className="stat__label">
                        <Icon name="arrow-down" size={12} className="ic--sm" />
                        最低输入价
                      </div>
                      <div className="stat__value">
                        {highlights.cheapest ? formatPrice(highlights.cheapest.inputPerM) : '—'}
                        <small>{unitShort(unit)}</small>
                      </div>
                      <div className="stat__sub">{highlights.cheapest ? highlights.cheapest.name : '暂无付费模型'}</div>
                    </div>
                    <div className="stat">
                      <div className="stat__label">
                        <Icon name="arrow-up" size={12} className="ic--sm" />
                        最低输出价
                      </div>
                      <div className="stat__value">
                        {highlights.minOutput === null ? '—' : formatPrice(highlights.minOutput)}
                        <small>{unitShort(unit)}</small>
                      </div>
                      <div className="stat__sub">全平台最低输出单价</div>
                    </div>
                  </div>

                  <div className="result-bar result-bar--slim">
                    <span className="result-bar__count">
                      共 {groups.length} 款
                      {merged && groups.length !== filtered.length ? (
                        <span className="result-bar__sub">（{filtered.length} 个在售条目）</span>
                      ) : null}
                    </span>
                    {hasFilter ? (
                      <TextButton onClick={resetFilters}>重置筛选</TextButton>
                    ) : (
                      <span className="result-bar__hint">按官方定价页人工核对，点击卡片看分档与来源</span>
                    )}
                    <span className="result-bar__spacer" />
                    <div className="view-toggle" role="group" aria-label="展示方式">
                      {VIEW_MODES.map((mode) => (
                        <button
                          key={mode.value}
                          type="button"
                          className={catalogView === mode.value ? 'is-on' : undefined}
                          aria-pressed={catalogView === mode.value}
                          title={mode.title}
                          onClick={() => setCatalogView(mode.value)}
                        >
                          <Icon name={mode.icon} size={16} className="ic--sm" />
                        </button>
                      ))}
                    </div>
                    <div className="sort-control">
                      <Icon name="sort" size={16} className="ic--sm" />
                      <select
                        value={sort}
                        onChange={(event) => setSort(event.target.value as SortKey)}
                        aria-label="排序方式"
                      >
                        {SORT_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <Icon name="chevron-down" size={16} className="ic--sm" />
                    </div>
                  </div>

                  {filtered.length === 0 ? (
                    <div className="empty">
                      <div className="empty__art">
                        <Icon name="search" size={36} />
                      </div>
                      <h3>没有匹配的模型</h3>
                      <p>换个关键词，或清空厂商 / 类型筛选再看看。</p>
                      <TextButton onClick={resetFilters}>清空全部筛选</TextButton>
                    </div>
                  ) : catalogView === 'table' ? (
                    <ModelTable
                      groups={visibleGroups}
                      unit={unit}
                      metrics={aaMetrics}
                      capabilities={capabilities}
                      compareIds={compareIds}
                      sort={sort}
                      onSort={setSort}
                      onOpen={setActiveGroup}
                      onToggleCompare={toggleCompare}
                    />
                  ) : catalogView === 'icon' ? (
                    <ModelIconGrid groups={visibleGroups} unit={unit} onOpen={setActiveGroup} />
                  ) : (
                    <div className="grid">
                      {visibleGroups.map((group) => (
                        <ModelCard
                          key={group.key}
                          group={group}
                          unit={unit}
                          minInput={priceScale.minInput}
                          maxInput={priceScale.maxInput}
                          minOutput={priceScale.minOutput}
                          maxOutput={priceScale.maxOutput}
                          inCompare={compareIds.includes(group.primary.id)}
                          watched={isWatched(watch, group)}
                          onOpen={setActiveGroup}
                          onTagClick={handleTagClick}
                          onToggleCompare={toggleCompare}
                          onToggleWatch={handleToggleWatch}
                          metric={aaMetrics.get(group.primary.id)}
                          capability={capabilities.get(group.primary.id)}
                          showMoe={settings.moeCards}
                        />
                      ))}
                    </div>
                  )}

                  {hasMore ? (
                    <div className="load-more" ref={loadMoreRef}>
                      <button
                        type="button"
                        className="load-more__button"
                        onClick={() => setRenderLimit((prev) => prev + PAGE_SIZE)}
                      >
                        加载更多
                      </button>
                      <span className="load-more__hint">
                        已显示 {visibleGroups.length} / {groups.length} 款
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mnav">
        <NavigationBar
          activeIndex={TAB_PAGES.indexOf(page)}
          onNavigationBarActivated={(event: Event) => {
            const index = (event as CustomEvent<{ activeIndex: number }>).detail.activeIndex;
            setPage(TAB_PAGES[index] ?? 'pricing');
          }}
        >
          {TAB_PAGES.map((id) => (
            <NavigationTab key={id} label={PAGE_META[id].tabLabel}>
              <Icon slot="inactive-icon" name={PAGE_META[id].icon} size={22} />
              <Icon slot="active-icon" name={PAGE_META[id].icon} size={22} />
            </NavigationTab>
          ))}
        </NavigationBar>
      </div>

      <CompareTray
        groups={compareGroups}
        unit={unit}
        metrics={aaMetrics}
        open={compareOpen}
        onOpen={() => setCompareOpen(true)}
        onClose={() => setCompareOpen(false)}
        onRemove={(id) => setCompareIds((prev) => prev.filter((item) => item !== id))}
        onClear={() => setCompareIds([])}
        onShare={handleCompareShare}
      />

      {showTop ? (
        <button
          type="button"
          className="to-top"
          aria-label="回到顶部"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <Icon name="arrow-up-circle" size={22} className="ic--20" />
        </button>
      ) : null}

      <ModelSheet
        group={activeGroup}
        unit={unit}
        onClose={() => setActiveGroup(null)}
        onCopy={handleCopy}
        onShare={handleShare}
        watched={activeGroup ? isWatched(watch, activeGroup) : false}
        onToggleWatch={handleToggleWatch}
      />

      {snack ? (
        <div className="snackbar" role="status" key={snack.id}>
          <span className="snackbar__text">{snack.message}</span>
          <TextButton onClick={() => setSnack(null)}>关闭</TextButton>
        </div>
      ) : null}
    </div>
  );
}
