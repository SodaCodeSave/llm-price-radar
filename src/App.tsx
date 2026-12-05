import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MdOutlinedTextField } from '@material/web/textfield/outlined-text-field.js';
import { BrandIcon } from './components/BrandIcon';
import { Icon } from './components/Icons';
import { ModelCard } from './components/ModelCard';
import { ModelSheet } from './components/ModelSheet';
import { LeaderboardPage } from './components/LeaderboardPage';
import { PlansPage } from './components/PlansPage';
import { SettingsPage } from './components/SettingsPage';
import { useAppState } from './hooks/useAppState';
import { clearLocalData } from './lib/storage';
import { createWheelWirer } from './lib/scroll';
import { canonicalKey, copyText, formatDateTime, formatPrice, groupViews, matchQuery, singleGroup } from './lib/pricing';
import { FilterChip, IconButton, NavigationBar, NavigationTab, OutlinedTextField, TextButton } from './ui/md';
import type { AAMetric, ModelCategory, ModelGroup, ModelView, SortKey } from './types';

type Page = 'pricing' | 'leaderboard' | 'plans' | 'settings';

const CATEGORIES: { value: ModelCategory | 'all'; label: string }[] = [
  { value: 'all', label: '全部类型' },
  { value: 'chat', label: '对话' },
  { value: 'reasoning', label: '推理' },
  { value: 'multimodal', label: '多模态' },
  { value: 'code', label: '代码' },
  { value: 'vision', label: '视觉' },
];

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'value', label: '性价比排名（AA）' },
  { value: 'blended', label: '按价格估算' },
  { value: 'input', label: '输入价从低到高' },
  { value: 'output', label: '输出价从低到高' },
  { value: 'context', label: '上下文从大到小' },
  { value: 'updated', label: '最近更新优先' },
];

/** 模型比较器，供条目排序与分组排序共用 */
function compareModels(a: ModelView, b: ModelView, sort: SortKey, metrics: Map<string, AAMetric>): number {
  switch (sort) {
    case 'input':
      return (a.inputPerM ?? 0) - (b.inputPerM ?? 0);
    case 'output':
      return (a.outputPerM ?? 0) - (b.outputPerM ?? 0);
    case 'context':
      return (b.contextLength ?? 0) - (a.contextLength ?? 0);
    case 'updated':
      return b.updatedAt.localeCompare(a.updatedAt);
    case 'value': {
      const av = metrics.get(a.id)?.valueIndex ?? -1;
      const bv = metrics.get(b.id)?.valueIndex ?? -1;
      if (bv !== av) return bv - av;
      return (a.blendedPerM ?? 0) - (b.blendedPerM ?? 0);
    }
    default:
      return (a.blendedPerM ?? 0) - (b.blendedPerM ?? 0);
  }
}

export default function App() {
  const state = useAppState();
  const { settings, patchSettings, origin, dataset, views, vendorStats, aa, aaMetrics } = state;

  const pageFromHash = (hash: string): Page =>
    hash === '#/settings'
      ? 'settings'
      : hash === '#/leaderboard'
        ? 'leaderboard'
        : hash === '#/plans'
          ? 'plans'
          : 'pricing';
  const [page, setPage] = useState<Page>(() => pageFromHash(window.location.hash));
  const [query, setQuery] = useState('');
  const [vendorFilter, setVendorFilter] = useState<string[]>(settings.vendorFilter);
  const [category, setCategory] = useState<ModelCategory | 'all'>('all');
  const [freeOnly, setFreeOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>('value');
  const [mergeSame, setMergeSame] = useState(true);
  const [activeGroup, setActiveGroup] = useState<ModelGroup | null>(null);
  const [snack, setSnack] = useState<{ id: number; message: string } | null>(null);
  const searchRef = useRef<MdOutlinedTextField | null>(null);
  const wirer = useRef(createWheelWirer());
  const wireWheel = wirer.current;

  const toast = useCallback((message: string) => {
    setSnack({ id: Date.now(), message });
  }, []);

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

  /* 路由 hash 同步 */
  useEffect(() => {
    window.location.hash = page === 'pricing' ? '#/pricing' : `#/${page}`;
  }, [page]);

  useEffect(() => {
    const onHash = () => setPage(pageFromHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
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
        window.setTimeout(() => searchRef.current?.querySelector('input')?.focus(), 30);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleVendor = (id: string) => {
    setVendorFilter((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      patchSettings({ vendorFilter: next });
      return next;
    });
  };

  const maxInput = useMemo(
    () => Math.max(1, ...views.map((item) => item.inputPerM ?? 0)),
    [views],
  );
  const maxOutput = useMemo(
    () => Math.max(1, ...views.map((item) => item.outputPerM ?? 0)),
    [views],
  );

  const filtered = useMemo(() => {
    const list = views.filter((view) => {
      if (vendorFilter.length && !vendorFilter.includes(view.vendorId)) return false;
      if (category !== 'all' && view.category !== category) return false;
      if (freeOnly && !view.free) return false;
      return matchQuery(view, query);
    });
    return [...list].sort((a, b) => compareModels(a, b, sort, aaMetrics));
  }, [views, vendorFilter, category, freeOnly, query, sort, aaMetrics]);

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

  const cheapest = useMemo(() => {
    const paid = views.filter((item) => !item.free && item.inputPerM !== null);
    if (!paid.length) return null;
    return paid.reduce((min, item) => ((item.inputPerM ?? 0) < (min.inputPerM ?? 0) ? item : min), paid[0]);
  }, [views]);

  const minOutput = useMemo(() => {
    const paid = views.filter((item) => !item.free && item.outputPerM !== null);
    if (!paid.length) return null;
    return Math.min(...paid.map((item) => item.outputPerM ?? Number.POSITIVE_INFINITY));
  }, [views]);

  const handleCopy = async (text: string, label: string) => {
    const ok = await copyText(text);
    toast(ok ? `${label} 已复制` : '复制失败，请手动选择');
  };

  const handleTagClick = (tag: string) => {
    setQuery(tag === '免费' ? '' : tag);
    if (tag === '免费') setFreeOnly(true);
  };

  const hasFilter = vendorFilter.length > 0 || category !== 'all' || freeOnly || query.trim() !== '';

  return (
    <div className="app">
      <nav className="rail" aria-label="主导航">
        <div className="rail__logo">
          <Icon name="pricing" size={24} />
        </div>
        <button
          type="button"
          className="rail__item"
          aria-current={page === 'pricing' ? 'page' : undefined}
          onClick={() => setPage('pricing')}
        >
          <span className="rail__pill">
            <Icon name="grid" size={22} />
          </span>
          价格速查
        </button>
        <button
          type="button"
          className="rail__item"
          aria-current={page === 'leaderboard' ? 'page' : undefined}
          onClick={() => setPage('leaderboard')}
        >
          <span className="rail__pill">
            <Icon name="pricing" size={22} />
          </span>
          排行榜
        </button>
        <button
          type="button"
          className="rail__item"
          aria-current={page === 'plans' ? 'page' : undefined}
          onClick={() => setPage('plans')}
        >
          <span className="rail__pill">
            <Icon name="tag" size={22} />
          </span>
          套餐价格
        </button>
        <button
          type="button"
          className="rail__item"
          aria-current={page === 'settings' ? 'page' : undefined}
          onClick={() => setPage('settings')}
        >
          <span className="rail__pill">
            <Icon name="settings" size={22} />
          </span>
          设置
        </button>
        <span className="rail__spacer" />
      </nav>

      <div className="main">
        <header className="topbar">
          <div className="topbar__title">
            <h1>
              {page === 'settings'
                ? '设置'
                : page === 'leaderboard'
                  ? 'AA 排行榜'
                  : page === 'plans'
                    ? '订阅套餐价格对比'
                    : '国内大模型价格速查'}
            </h1>
            <span>
              {dataset.models.length} 个模型 · {dataset.vendors.length} 家厂商 · 数据 {formatDateTime(dataset.generatedAt).slice(0, 10)}
            </span>
          </div>
          <div className="topbar__actions">
            <IconButton
              aria-label="设置"
              onClick={() => setPage(page === 'settings' ? 'pricing' : 'settings')}
              selected={page === 'settings'}
            >
              <Icon name="settings" size={20} className="ic--20" />
            </IconButton>
          </div>
        </header>

        <div className="content">
          {page === 'leaderboard' ? (
            <LeaderboardPage
              aa={aa}
              aaMetrics={aaMetrics}
              views={views}
              onOpenModel={(model) => {
                const sameKey = views.filter((item) => canonicalKey(item) === canonicalKey(model));
                setActiveGroup(sameKey.length > 1 ? groupViews(sameKey)[0] : singleGroup(model));
              }}
            />
          ) : page === 'plans' ? (
            <PlansPage />
          ) : page === 'settings' ? (
            <SettingsPage
              settings={settings}
              origin={origin}
              modelCount={dataset.models.length}
              vendorCount={dataset.vendors.length}
              datasetGeneratedAt={dataset.generatedAt}
              aaModelCount={aa.models.length}
              aaFetchedAt={aa.fetchedAt}
              onPatch={patchSettings}
              onClear={() => {
                clearLocalData();
                window.location.reload();
              }}
              onToast={toast}
            />
          ) : (
            <>
              <div className="search-region">
                <OutlinedTextField
                  ref={searchRef}
                  className="search-field"
                  value={query}
                  placeholder="搜索模型名、model id、厂商或标签"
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

                <div className="filter-row" aria-label="厂商筛选" ref={wireWheel}>
                  <FilterChip
                    label={`全部 ${views.length}`}
                    selected={vendorFilter.length === 0}
                    onClick={() => {
                      setVendorFilter([]);
                      patchSettings({ vendorFilter: [] });
                    }}
                  />
                  {dataset.vendors.map((vendor) => (
                    <FilterChip
                      key={vendor.id}
                      label={`${vendor.name.split(' ')[0]} ${vendorStats.get(vendor.id) ?? 0}`}
                      selected={vendorFilter.includes(vendor.id)}
                      onClick={() => toggleVendor(vendor.id)}
                    >
                      <span slot="icon" className="chip-brand">
                        <BrandIcon
                          icon={vendor.icon}
                          vendorIcon={vendor.icon}
                          vendorName={vendor.name}
                          name={vendor.name}
                          size={18}
                          fallbackColor={vendor.color}
                          fallbackLabel={vendor.shortName}
                        />
                      </span>
                    </FilterChip>
                  ))}
                </div>

                <div className="filter-row" aria-label="类型筛选" ref={wireWheel}>
                  {CATEGORIES.map((item) => (
                    <FilterChip
                      key={item.value}
                      label={item.label}
                      selected={category === item.value}
                      onClick={() => setCategory(item.value)}
                    />
                  ))}
                  <span className="filter-divider" />
                  <FilterChip label="仅看免费" selected={freeOnly} onClick={() => setFreeOnly((prev) => !prev)} />
                  {vendorFilter.length === 0 ? (
                    <>
                      <span className="filter-divider" />
                      <FilterChip
                        label="同款合并"
                        selected={mergeSame}
                        onClick={() => setMergeSame((prev) => !prev)}
                      />
                    </>
                  ) : null}
                </div>
              </div>

              <div className="stats">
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
                    {cheapest ? formatPrice(cheapest.inputPerM) : '—'}
                    <small>{settings.displayUnit === 'per_1k_tokens' ? '元/K' : '元/M'}</small>
                  </div>
                  <div className="stat__sub">{cheapest ? cheapest.name : '暂无付费模型'}</div>
                </div>
                <div className="stat">
                  <div className="stat__label">
                    <Icon name="arrow-up" size={12} className="ic--sm" />
                    最低输出价
                  </div>
                  <div className="stat__value">
                    {minOutput === null ? '—' : formatPrice(minOutput)}
                    <small>{settings.displayUnit === 'per_1k_tokens' ? '元/K' : '元/M'}</small>
                  </div>
                  <div className="stat__sub">全平台最低输出单价</div>
                </div>
              </div>

              <div className="result-bar">
                <span className="result-bar__count">
                  共 {groups.length} 款{merged && groups.length !== filtered.length ? `（${filtered.length} 个在售条目）` : ''}
                </span>
                {hasFilter ? (
                  <TextButton
                    onClick={() => {
                      setQuery('');
                      setVendorFilter([]);
                      setCategory('all');
                      setFreeOnly(false);
                      patchSettings({ vendorFilter: [] });
                    }}
                  >
                    重置筛选
                  </TextButton>
                ) : (
                  <span className="result-bar__hint">按官方定价页人工核对，点击卡片看分档与来源</span>
                )}
                <span className="result-bar__spacer" />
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
                  <TextButton
                    onClick={() => {
                      setQuery('');
                      setVendorFilter([]);
                      setCategory('all');
                      setFreeOnly(false);
                      patchSettings({ vendorFilter: [] });
                    }}
                  >
                    清空全部筛选
                  </TextButton>
                </div>
              ) : (
                <div className="grid">
                  {groups.map((group) => (
                    <ModelCard
                      key={group.key}
                      group={group}
                      unit={settings.displayUnit}
                      maxInput={maxInput}
                      maxOutput={maxOutput}
                      onOpen={setActiveGroup}
                      onTagClick={handleTagClick}
                      metric={aaMetrics.get(group.primary.id)}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <div className="mnav">
        <NavigationBar
          activeIndex={page === 'pricing' ? 0 : page === 'leaderboard' ? 1 : page === 'plans' ? 2 : 3}
          onNavigationBarActivated={(event: Event) => {
            const index = (event as CustomEvent<{ activeIndex: number }>).detail.activeIndex;
            setPage(index === 0 ? 'pricing' : index === 1 ? 'leaderboard' : index === 2 ? 'plans' : 'settings');
          }}
        >
          <NavigationTab label="价格">
            <Icon slot="inactive-icon" name="grid" size={22} />
            <Icon slot="active-icon" name="grid" size={22} />
          </NavigationTab>
          <NavigationTab label="排行榜">
            <Icon slot="inactive-icon" name="pricing" size={22} />
            <Icon slot="active-icon" name="pricing" size={22} />
          </NavigationTab>
          <NavigationTab label="套餐">
            <Icon slot="inactive-icon" name="tag" size={22} />
            <Icon slot="active-icon" name="tag" size={22} />
          </NavigationTab>
          <NavigationTab label="设置">
            <Icon slot="inactive-icon" name="settings" size={22} />
            <Icon slot="active-icon" name="settings" size={22} />
          </NavigationTab>
        </NavigationBar>
      </div>

      <ModelSheet
        group={activeGroup}
        unit={settings.displayUnit}
        onClose={() => setActiveGroup(null)}
        onCopy={handleCopy}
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
