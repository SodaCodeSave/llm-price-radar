import { useMemo, useState } from 'react';
import { BrandIcon } from './BrandIcon';
import { Icon } from './Icons';
import { FilterChip, IconButton, OutlinedTextField } from '../ui/controls';
import { AA_DOC_URL, formatUsd, normalizeName } from '../lib/aa';
import { formatPrice } from '../lib/pricing';
import type { AAEntry, AAEntryMatch, AADataset, LeaderboardSort, ModelView } from '../types';

interface LeaderboardPageProps {
  aa: AADataset;
  /** AA 条目 -> 本地在售条目 */
  matches: Map<string, AAEntryMatch>;
  onOpenModel: (model: ModelView) => void;
}

const SORT_LABEL: Record<LeaderboardSort, string> = {
  intelligence: '智能指数',
  value: '性价比',
  price: '输入价格',
  context: '上下文',
};

export function LeaderboardPage({ aa, matches, onOpenModel }: LeaderboardPageProps) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<LeaderboardSort>('intelligence');
  const [matchedOnly, setMatchedOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [reasoningOnly, setReasoningOnly] = useState(false);

  const rows = useMemo(() => {
    const q = normalizeName(query);
    const list = aa.models.filter((entry) => {
      if (entry.intelligenceIndex === null && entry.price1mInput === null) return false;
      if (matchedOnly && !matches.has(entry.id)) return false;
      if (openOnly && !entry.openWeights) return false;
      if (reasoningOnly && !entry.isReasoning) return false;
      if (!q) return true;
      return normalizeName(entry.name).includes(q) || normalizeName(entry.creator).includes(q);
    });
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sort === 'value') return metricValue(b) - metricValue(a);
      if (sort === 'context') return (b.contextWindow ?? -1) - (a.contextWindow ?? -1);
      if (sort === 'price') return (a.price1mInput ?? Infinity) - (b.price1mInput ?? Infinity);
      return (b.intelligenceIndex ?? -1) - (a.intelligenceIndex ?? -1);
    });
    return sorted;

    function metricValue(entry: AAEntry): number {
      return matches.get(entry.id)?.valueIndex ?? 0;
    }
  }, [aa.models, query, sort, matchedOnly, openOnly, reasoningOnly, matches]);

  const maxIntelligence = useMemo(
    () => Math.max(1, ...aa.models.map((entry) => entry.intelligenceIndex ?? 0)),
    [aa.models],
  );

  const scoredCount = aa.models.filter((entry) => entry.intelligenceIndex !== null).length;
  const matchedCount = matches.size;

  return (
    <div>
      <div className="page-head">
        <h2>AA 排行榜</h2>
        <p>
          来自 Artificial Analysis 的第三方评测：智能指数、上下文与标价。性价比 =
          <strong>智能指数 ÷ 综合价</strong>，综合价为输入:输出 = 3:1 加权的每百万 tokens 价格，名次即该比值从高到低。
        </p>
      </div>

      <div className="stats">
        <div className="stat">
          <div className="stat__label">
            <Icon name="pricing" size={12} className="ic--sm" />
            榜上模型
          </div>
          <div className="stat__value">
            {aa.models.length}
            <small>个</small>
          </div>
          <div className="stat__sub">其中 {scoredCount} 个有智能指数</div>
        </div>
        <div className="stat">
          <div className="stat__label">
            <Icon name="grid" size={12} className="ic--sm" />
            已匹配本地价格
          </div>
          <div className="stat__value">
            {matchedCount}
            <small>个</small>
          </div>
          <div className="stat__sub">可点击跳转价格详情</div>
        </div>
        <div className="stat">
          <div className="stat__label">
            <Icon name="cloud" size={12} className="ic--sm" />
            数据来源
          </div>
          <div className="stat__value" style={{ fontSize: 18, lineHeight: '26px' }}>
            内置快照
          </div>
          <div className="stat__sub">
            {new Date(aa.fetchedAt).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })} 更新
          </div>
        </div>
        <div className="stat">
          <div className="stat__label">
            <Icon name="info" size={12} className="ic--sm" />
            同步状态
          </div>
          <div className="stat__value" style={{ fontSize: 14, lineHeight: '24px', fontWeight: 500 }}>
            随站点发布
          </div>
          <div className="stat__sub">快照随站点发布</div>
        </div>
      </div>

      <div className="search-region" style={{ marginTop: 8 }}>
        <OutlinedTextField
          className="search-field"
          value={query}
          placeholder="搜索模型或厂商"
          onInput={(event: Event) => setQuery((event.target as HTMLInputElement).value)}
          aria-label="搜索排行榜"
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

        <div className="filter-row">
          {(Object.keys(SORT_LABEL) as LeaderboardSort[]).map((key) => (
            <FilterChip key={key} label={SORT_LABEL[key]} selected={sort === key} onClick={() => setSort(key)} />
          ))}
          <span className="filter-divider" />
          <FilterChip label="仅在售于本地" selected={matchedOnly} onClick={() => setMatchedOnly((v) => !v)} />
          <FilterChip label="开源权重" selected={openOnly} onClick={() => setOpenOnly((v) => !v)} />
          <FilterChip label="推理模型" selected={reasoningOnly} onClick={() => setReasoningOnly((v) => !v)} />
        </div>
      </div>

      <div className="result-bar">
        <span className="result-bar__count">共 {rows.length} 个模型</span>
        <span className="result-bar__hint">
快照数据 · 价格单位美元 / 百万 tokens
        </span>
        <span className="result-bar__spacer" />
        <a
          className="result-bar__link"
          href={AA_DOC_URL}
          target="_blank"
          rel="noreferrer noopener"
        >
          <Icon name="external" size={14} className="ic--sm" />
          artificialanalysis.ai
        </a>
      </div>

      <div className="lb">
        <div className="lb__head">
          <span>#</span>
          <span>模型</span>
          <span className="lb__num">智能指数</span>
          <span className="lb__num">上下文</span>
          <span className="lb__num">输入 / 输出</span>
          <span className="lb__num">本地价格</span>
        </div>
        {rows.length === 0 ? (
          <div className="empty">
            <div className="empty__art">
              <Icon name="pricing" size={36} />
            </div>
            <h3>没有匹配的模型</h3>
            <p>换个关键词，或关掉部分筛选条件。</p>
          </div>
        ) : (
          rows.map((entry, index) => {
            const local = matches.get(entry.id);
            return (
              <div
                className={`lb__row ${local ? 'lb__row--linked' : ''}`}
                key={entry.id}
                onClick={() => (local ? onOpenModel(local.model) : undefined)}
                role={local ? 'button' : undefined}
                tabIndex={local ? 0 : undefined}
                onKeyDown={(event) => {
                  if (local && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault();
                    onOpenModel(local.model);
                  }
                }}
              >
                <span className="lb__rank">{index + 1}</span>
                <span className="lb__model">
                  <BrandIcon
                    name={entry.name}
                    icon={local?.model.iconBrand}
                    vendorName={entry.creator}
                    vendorIcon={local?.model.vendor.icon}
                    size={22}
                    fallbackColor={local?.model.vendor.color}
                    fallbackLabel={entry.creator}
                  />
                  <span className="lb__model-text">
                    <span className="lb__name">
                      <span className="lb__name-text">{entry.name}</span>
                      {entry.openWeights ? <span className="tag">开源</span> : null}
                      {entry.isReasoning ? <span className="tag">推理</span> : null}
                    </span>
                    <span className="lb__creator">{entry.creator}</span>
                  </span>
                </span>
                <span className="lb__num">
                  <span className="lb__score">
                    {entry.intelligenceIndex === null ? '—' : entry.intelligenceIndex.toFixed(1)}
                  </span>
                  <span className="lb__bar">
                    <i style={{ width: `${((entry.intelligenceIndex ?? 0) / maxIntelligence) * 100}%` }} />
                  </span>
                  {local?.valueRank ? (
                    <span className="lb__rank-badge">
                      性价比 #{local.valueRank}
                      {local.valueIndex ? ` · ${local.valueIndex.toFixed(1)} 分/美元` : ''}
                    </span>
                  ) : null}
                </span>
                <span className="lb__num">
                  {entry.contextWindow ? `${Math.round(entry.contextWindow / 1000)}K` : '—'}
                </span>
                <span className="lb__num">
                  {formatUsd(entry.price1mInput)} / {formatUsd(entry.price1mOutput)}
                </span>
                <span className="lb__num">
                  {local ? (
                    <>
                      <span className="lb__local">
                        {formatPrice(local.model.inputPerM)} / {formatPrice(local.model.outputPerM)}
                      </span>
                      <span className="lb__local-unit">元/M · {local.model.vendor.name}</span>
                    </>
                  ) : (
                    <span className="lb__local-unit">未收录</span>
                  )}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
