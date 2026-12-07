import { useEffect, useMemo, useRef, useState } from 'react';
import { BrandIcon } from './BrandIcon';
import { FilterSidebar } from './FilterSidebar';
import { Icon } from './Icons';
import { FilterChip, IconButton, OutlinedTextField, TextButton } from '../ui/controls';
import { formatMoney, formatRatioPct } from '../lib/format';
import { formatPrice } from '../lib/pricing';
import { applyFilters, type FilterSelection } from '../lib/filters';
import {
  costRows,
  loadSandboxConfig,
  median,
  mergeCostRows,
  saveSandboxConfig,
  vendorRows,
  type SandboxConfig,
  type Workload,
} from '../lib/sandbox';
import type { ModelView, Vendor } from '../types';

interface CostSandboxPageProps {
  views: ModelView[];
  vendors: Vendor[];
  vendorStats: Map<string, number>;
  families: { main: [string, number][]; other: [string, number][]; otherCount: number };
  familyMap: Map<string, string>;
  staleIds: Set<string>;
  onOpenModel: (model: ModelView) => void;
}

/** 常用业务工况预设 */
const WORKLOAD_PRESETS: { label: string; hint: string; workload: Workload }[] = [
  {
    label: '小工具',
    hint: '1 万次 / 月 · 1.5K 输入 · 400 输出',
    workload: { requests: 10_000, inputTokens: 1_500, outputTokens: 400, cacheHitRate: 0 },
  },
  {
    label: '客服机器人',
    hint: '20 万次 / 月 · 1.2K 输入 · 300 输出',
    workload: { requests: 200_000, inputTokens: 1_200, outputTokens: 300, cacheHitRate: 0 },
  },
  {
    label: '内容生成',
    hint: '5 万次 / 月 · 800 输入 · 2K 输出',
    workload: { requests: 50_000, inputTokens: 800, outputTokens: 2_000, cacheHitRate: 0 },
  },
  {
    label: 'RAG 问答',
    hint: '10 万次 / 月 · 6K 输入 · 600 输出',
    workload: { requests: 100_000, inputTokens: 6_000, outputTokens: 600, cacheHitRate: 0 },
  },
  {
    label: 'Agent 长任务',
    hint: '3 万次 / 月 · 20K 输入 · 1.5K 输出',
    workload: { requests: 30_000, inputTokens: 20_000, outputTokens: 1_500, cacheHitRate: 0 },
  },
];

const CACHE_PRESETS = [0, 30, 60, 85];

/** 首屏渲染条数，避免一次铺开上千行 */
const ROW_LIMIT = 40;

function parseCount(raw: string): number {
  const value = Number(raw.replace(/[^\d.]/g, ''));
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

/** 按自己的调用量把全库模型换算成月账单 */
export function CostSandboxPage({
  views,
  vendors,
  vendorStats,
  families,
  familyMap,
  staleIds,
  onOpenModel,
}: CostSandboxPageProps) {
  const [config, setConfig] = useState<SandboxConfig>(loadSandboxConfig);
  const [draft, setDraft] = useState(() => ({
    requests: String(config.workload.requests),
    inputTokens: String(config.workload.inputTokens),
    outputTokens: String(config.workload.outputTokens),
  }));
  const [limit, setLimit] = useState(ROW_LIMIT);
  const [query, setQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);

  /* 配置变化后写回本地，首次渲染不重复保存读到的旧值 */
  const savedRef = useRef(false);
  useEffect(() => {
    if (!savedRef.current) {
      savedRef.current = true;
      return;
    }
    saveSandboxConfig(config);
  }, [config]);

  function patch(next: Omit<Partial<SandboxConfig>, 'workload'> & { workload?: Partial<Workload> }) {
    setConfig((prev) => ({
      ...prev,
      ...next,
      workload: { ...prev.workload, ...(next.workload ?? {}) },
    }));
    setLimit(ROW_LIMIT);
  }

  function patchWorkload(key: 'requests' | 'inputTokens' | 'outputTokens', raw: string) {
    setDraft((prev) => ({ ...prev, [key]: raw }));
    patch({ workload: { [key]: parseCount(raw) } });
  }

  function applyPreset(workload: Workload) {
    setDraft({
      requests: String(workload.requests),
      inputTokens: String(workload.inputTokens),
      outputTokens: String(workload.outputTokens),
    });
    patch({ workload });
  }

  const filters = useMemo<FilterSelection>(
    () => ({
      category: config.category,
      vendorFilter: config.vendors,
      familyFilter: config.familyFilter,
      priceBands: config.priceBands,
      sizeBands: config.sizeBands,
      tagFilter: config.tagFilter,
      minAa: null,
      hideStale: config.hideStale,
    }),
    [config],
  );

  function patchFilters(next: Partial<FilterSelection>) {
    if (next.category !== undefined) patch({ category: next.category });
    if (next.vendorFilter !== undefined) patch({ vendors: next.vendorFilter });
    if (next.familyFilter !== undefined) patch({ familyFilter: next.familyFilter });
    if (next.priceBands !== undefined) patch({ priceBands: next.priceBands });
    if (next.sizeBands !== undefined) patch({ sizeBands: next.sizeBands });
    if (next.tagFilter !== undefined) patch({ tagFilter: next.tagFilter });
    if (next.hideStale !== undefined) patch({ hideStale: next.hideStale });
  }

  function resetFilters() {
    setQuery('');
    patch({
      category: 'all',
      vendors: [],
      familyFilter: [],
      priceBands: [],
      sizeBands: [],
      tagFilter: [],
    });
  }

  const filtered = useMemo(
    () => applyFilters(views, filters, { familyMap, staleIds, query }),
    [views, filters, familyMap, staleIds, query],
  );

  const rows = useMemo(() => costRows(filtered, config), [filtered, config]);
  const visibleRows = useMemo(() => (config.merge ? mergeCostRows(rows) : rows), [rows, config.merge]);
  const platforms = useMemo(() => vendorRows(rows), [rows]);

  const cheapest = visibleRows[0] ?? null;
  const medianMonthly = median(visibleRows.map((row) => row.monthly));
  const paidRows = visibleRows.filter((row) => row.monthly > 0);
  const maxMonthly = paidRows.length ? paidRows[paidRows.length - 1].monthly : 0;
  const minPaid = paidRows[0]?.monthly ?? 0;
  const cacheStat = useMemo(() => {
    const list = rows.filter((row) => row.hasCachePrice);
    if (!list.length) return null;
    const active = config.workload.cacheHitRate > 0;
    const mid = median(list.map((row) => (active ? row.cacheSavingPct : row.cachePotentialPct)));
    return { count: list.length, pct: mid ?? 0, active };
  }, [rows, config.workload.cacheHitRate]);

  const maxLog = Math.max(1, Math.log10(1 + maxMonthly));

  return (
    <div className="catalog-layout">
      <FilterSidebar
        vendorGroups={{
          official: vendors.filter((vendor) => vendor.badge !== '聚合平台'),
          platform: vendors.filter((vendor) => vendor.badge === '聚合平台'),
        }}
        vendorStats={vendorStats}
        families={families}
        filters={filters}
        staleCount={staleIds.size}
        resultCount={visibleRows.length}
        onChange={patchFilters}
        onReset={resetFilters}
        open={filterOpen}
        onToggle={() => setFilterOpen((prev) => !prev)}
      />

      <div className="catalog-main">
        <div className="page-head">
          <h2>成本沙盘</h2>
          <p>
            填自己的调用量，把筛选后的模型换算成月账单。缓存命中价、峰谷与长度分档全部计入，
            可以看「标准价」与「最优档」两种口径；默认同款模型只保留最便宜的一家平台。
          </p>
        </div>

        <div className="search-region">
          <OutlinedTextField
            className="search-field"
            value={query}
            placeholder="搜索模型、model id、别名、平台或标签"
            onInput={(event: Event) => {
              setQuery((event.target as HTMLInputElement).value);
              setLimit(ROW_LIMIT);
            }}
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

        <div className="sb-form">
          <OutlinedTextField
            className="sb-field"
            label="每月请求数"
            type="number"
            inputMode="numeric"
            min={0}
            value={draft.requests}
            onInput={(event: Event) =>
              patchWorkload('requests', (event.target as HTMLInputElement).value)
            }
            supportingText="次 / 月"
          />
          <OutlinedTextField
            className="sb-field"
            label="平均输入 tokens"
            type="number"
            inputMode="numeric"
            min={0}
            value={draft.inputTokens}
            onInput={(event: Event) =>
              patchWorkload('inputTokens', (event.target as HTMLInputElement).value)
            }
            supportingText="含系统提示与上下文"
          />
          <OutlinedTextField
            className="sb-field"
            label="平均输出 tokens"
            type="number"
            inputMode="numeric"
            min={0}
            value={draft.outputTokens}
            onInput={(event: Event) =>
              patchWorkload('outputTokens', (event.target as HTMLInputElement).value)
            }
            supportingText="按输入价的 3 倍左右估算"
          />
        </div>

        <div className="filter-row sb-presets">
          {WORKLOAD_PRESETS.map((preset) => (
            <FilterChip
              key={preset.label}
              label={preset.label}
              title={preset.hint}
              selected={
                config.workload.requests === preset.workload.requests &&
                config.workload.inputTokens === preset.workload.inputTokens &&
                config.workload.outputTokens === preset.workload.outputTokens
              }
              onClick={() => applyPreset({ ...preset.workload, cacheHitRate: config.workload.cacheHitRate })}
            />
          ))}
        </div>

        <div className="filter-row">
          <span className="sb-label">缓存命中</span>
          {CACHE_PRESETS.map((pct) => (
            <FilterChip
              key={pct}
              label={`${pct}%`}
              selected={Math.round(config.workload.cacheHitRate * 100) === pct}
              onClick={() => patch({ workload: { cacheHitRate: pct / 100 } })}
            />
          ))}
          <span className="filter-divider" />
          <FilterChip
            label="标准价"
            selected={config.tierMode === 'standard'}
            onClick={() => patch({ tierMode: 'standard' })}
          />
          <FilterChip
            label="最优档（闲时 / 分档）"
            selected={config.tierMode === 'best'}
            onClick={() => patch({ tierMode: 'best' })}
          />
          <span className="filter-divider" />
          <FilterChip
            label="同款合并"
            selected={config.merge}
            onClick={() => patch({ merge: !config.merge })}
          />
          <FilterChip
            label="含免费额度"
            selected={config.includeFree}
            onClick={() => patch({ includeFree: !config.includeFree })}
          />
        </div>

        <div className="stats stats--strip">
          <div className="stat">
            <div className="stat__label">可计费模型</div>
            <div className="stat__value">
              {visibleRows.length}
              <small>个</small>
            </div>
            <div className="stat__sub">共 {rows.length} 个平台条目</div>
          </div>
          <div className="stat">
            <div className="stat__label">最低月账单</div>
            <div className="stat__value">{cheapest ? formatMoney(cheapest.monthly) : '—'}</div>
            <div className="stat__sub">{cheapest ? cheapest.view.displayName : '无可用价格'}</div>
          </div>
          <div className="stat">
            <div className="stat__label">中位月账单</div>
            <div className="stat__value">{medianMonthly === null ? '—' : formatMoney(medianMonthly)}</div>
            <div className="stat__sub">同等工况下的一半模型低于此数</div>
          </div>
          <div className="stat">
            <div className="stat__label">价差倍数</div>
            <div className="stat__value">
              {minPaid > 0 && maxMonthly > 0 ? `${Math.round(maxMonthly / minPaid)}×` : '—'}
              <small>最贵 / 最省</small>
            </div>
            <div className="stat__sub">最高 {formatMoney(maxMonthly)}</div>
          </div>
        </div>

        <div className="result-bar">
          <span className="result-bar__count">按 {visibleRows.length} 个条目排序</span>
          <span className="result-bar__hint">
            每月 {config.workload.requests.toLocaleString('zh-CN')} 次 × 输入{' '}
            {config.workload.inputTokens.toLocaleString('zh-CN')} / 输出{' '}
            {config.workload.outputTokens.toLocaleString('zh-CN')} tokens
          </span>
          {config.hideStale && staleIds.size ? (
            <span className="result-bar__hint">已隐藏 {staleIds.size} 个旧版本</span>
          ) : null}
          <span className="result-bar__spacer" />
          <span className="result-bar__hint">
            {cacheStat
              ? cacheStat.active
                ? `缓存价覆盖 ${cacheStat.count} 个条目，当前命中率中位可省 ${formatRatioPct(cacheStat.pct)}`
                : `缓存价覆盖 ${cacheStat.count} 个条目，全命中最多可省 ${formatRatioPct(cacheStat.pct)}`
              : '没有条目提供缓存命中价'}
          </span>
        </div>

        {visibleRows.length === 0 ? (
          <div className="empty">
            <div className="empty__art">
              <Icon name="pricing" size={36} />
            </div>
            <h3>没有可计费的模型</h3>
            <p>放宽左侧筛选，或调高调用量再看看。</p>
            <TextButton onClick={resetFilters}>清空筛选</TextButton>
          </div>
        ) : (
          <div className="sb">
            <div className="sb__head">
              <span>#</span>
              <span>模型</span>
              <span className="sb__num">月账单</span>
              <span className="sb__num">每千次</span>
              <span className="sb__num">缓存可省</span>
              <span className="sb__num">档位可省</span>
              <span className="sb__num">单价 入 / 出</span>
            </div>
            {visibleRows.slice(0, limit).map((row, index) => {
              const width = Math.max(0.04, Math.log10(1 + row.monthly) / maxLog);
              return (
                <div
                  className="sb__row"
                  key={row.view.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenModel(row.view)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onOpenModel(row.view);
                    }
                  }}
                >
                  <span className="sb__rank">{index + 1}</span>
                  <span className="sb__model">
                    <BrandIcon
                      name={row.view.name}
                      icon={row.view.iconBrand}
                      vendorName={row.view.vendor.name}
                      vendorIcon={row.view.vendor.icon}
                      size={22}
                      fallbackColor={row.view.vendor.color}
                      fallbackLabel={row.view.vendor.name}
                    />
                    <span className="sb__model-text">
                      <span className="sb__name">
                        <span className="sb__name-text">{row.view.displayName}</span>
                        {row.free ? <span className="tag">免费</span> : null}
                        {row.hasTierPrice ? <span className="tag">分档</span> : null}
                      </span>
                      <span className="sb__meta">
                        {row.cheapestVendor}
                        {row.vendorCount > 1 ? ` 等 ${row.vendorCount} 家` : ''}
                        {row.view.vendor.badge ? ` · ${row.view.vendor.badge}` : ''}
                      </span>
                    </span>
                  </span>
                  <span className="sb__num sb__cost">
                    <span className="sb__money">{formatMoney(row.monthly)}</span>
                    <span className="sb__bar">
                      <i style={{ width: `${width * 100}%` }} />
                    </span>
                  </span>
                  <span className="sb__num">{formatMoney(row.perKilo)}</span>
                  <span className="sb__num">
                    {row.hasCachePrice && row.cacheSaving > 0 ? (
                      <>
                        <strong className="sb__save">{formatMoney(row.cacheSaving)}</strong>
                        <span className="sb__meta-sub">{formatRatioPct(row.cacheSavingPct)}</span>
                      </>
                    ) : row.cachePotentialPct > 0 ? (
                      <span className="sb__meta-sub">最多省 {formatRatioPct(row.cachePotentialPct)}</span>
                    ) : (
                      <span className="sb__meta-sub">—</span>
                    )}
                  </span>
                  <span className="sb__num">
                    {row.hasTierPrice ? (
                      <span className="sb__meta-sub">省 {formatRatioPct(row.tierSavingPct)}</span>
                    ) : (
                      <span className="sb__meta-sub">—</span>
                    )}
                  </span>
                  <span className="sb__num sb__prices">
                    {formatPrice(row.inputPrice)} / {formatPrice(row.outputPrice)}
                    <span className="sb__meta-sub">元 / 百万 tokens</span>
                  </span>
                </div>
              );
            })}
            {visibleRows.length > limit ? (
              <div className="load-more">
                <button
                  type="button"
                  className="load-more__button"
                  onClick={() => setLimit((prev) => prev + ROW_LIMIT)}
                >
                  加载更多
                </button>
                <span className="load-more__hint">
                  已显示 {limit} / {visibleRows.length} 个
                </span>
              </div>
            ) : null}
          </div>
        )}

        <div className="page-head sb-section">
          <h2>各平台最低价</h2>
          <p>锁定某一家平台时，当前工况下它最便宜的模型与账单。</p>
        </div>

        <div className="sb">
          <div className="sb__head sb__head--vendor">
            <span>平台</span>
            <span>代表模型</span>
            <span className="sb__num">最低月账单</span>
            <span className="sb__num">可计费模型</span>
          </div>
          {platforms.slice(0, 12).map((item) => (
            <div
              className="sb__row sb__row--vendor"
              key={item.vendorId}
              role="button"
              tabIndex={0}
              onClick={() => onOpenModel(item.row.view)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onOpenModel(item.row.view);
                }
              }}
            >
              <span className="sb__vendor">
                <BrandIcon
                  name={item.vendorName}
                  vendorName={item.vendorName}
                  vendorIcon={item.row.view.vendor.icon}
                  size={20}
                  fallbackColor={item.row.view.vendor.color}
                  fallbackLabel={item.vendorName}
                />
                <span className="sb__name-text">{item.vendorName}</span>
              </span>
              <span className="sb__name-text sb__meta">{item.row.view.displayName}</span>
              <span className="sb__num sb__money">{formatMoney(item.row.monthly)}</span>
              <span className="sb__num">{item.modelCount}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
