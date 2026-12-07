import { useRef } from 'react';
import { BrandIcon } from './BrandIcon';
import { Icon } from './Icons';
import { LATEST_CHANGES } from '../lib/changes';
import { formatContext, formatPrice, fromPerMillion } from '../lib/pricing';
import { intelligenceOf } from '../lib/aa';
import { CATEGORY_LABEL, compactName, unitShort as unitShortOf } from '../lib/constants';
import { hasAnyScore } from '../lib/capabilities';
import { moeOf, portraitUrl } from '../lib/moe';
import type { AAMetric, CapabilityScores, DisplayUnit, ModelGroup } from '../types';

interface ModelCardProps {
  group: ModelGroup;
  unit: DisplayUnit;
  minInput: number;
  maxInput: number;
  minOutput: number;
  maxOutput: number;
  inCompare: boolean;
  watched: boolean;
  onOpen: (group: ModelGroup) => void;
  onTagClick: (tag: string) => void;
  onToggleCompare: (group: ModelGroup) => void;
  onToggleWatch: (group: ModelGroup) => void;
  metric?: AAMetric;
  capability?: CapabilityScores;
  /** 是否在悬停时透出看板娘立绘 */
  showMoe?: boolean;
}

/**
 * 价格条宽度：按对数刻度映射到 8%–100%。
 * 线性刻度下高价模型会把低价模型压成一条细线，对数刻度能保留「差一个数量级」的信息。
 */
function barWidth(value: number | null, min: number, max: number): number {
  if (!value || value <= 0 || min <= 0 || max <= 0) return 0;
  const lo = Math.log10(min);
  const hi = Math.log10(max);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi - lo < 1e-9) return 60;
  return Math.max(8, Math.min(100, 8 + ((Math.log10(value) - lo) / (hi - lo)) * 92));
}

/** 模型卡片：多平台同款合并后展示最低价 */
export function ModelCard({
  group,
  unit,
  minInput,
  maxInput,
  minOutput,
  maxOutput,
  inCompare,
  watched,
  onOpen,
  onTagClick,
  onToggleCompare,
  onToggleWatch,
  metric,
  capability,
  showMoe = false,
}: ModelCardProps) {
  const model = group.display;
  const inputValue = fromPerMillion(model.inputPerM, unit);
  const outputValue = fromPerMillion(model.outputPerM, unit);
  const unitShort = unitShortOf(unit);
  const isFree = model.free === true;
  const multi = group.vendorCount > 1;
  const inputPct = barWidth(model.inputPerM, minInput, maxInput);
  const outputPct = barWidth(model.outputPerM, minOutput, maxOutput);
  const params = model.aiMeta?.params;
  const sizeLabel = params?.totalB ? `${params.totalB}B` : null;
  const aaScore = intelligenceOf(metric);
  /* 最近一期调价：同款合并后逐条查，取幅度最大的一条做角标 */
  let change = LATEST_CHANGES.get(model.id) ?? null;
  for (const entry of group.entries) {
    const item = LATEST_CHANGES.get(entry.id);
    if (item && (!change || Math.abs(item.pct) > Math.abs(change.pct))) change = item;
  }
  /* 卡片标题已展示模型名，model id 与标题一致时不再重复占一行 */
  const modelId = model.modelId?.trim() ?? '';
  const showModelId =
    modelId !== '' &&
    compactName(modelId) !== compactName(group.label) &&
    compactName(modelId) !== compactName(model.name);

  /* 看板娘：先按模型名匹配，再按平台兜底；设置里关掉时不做任何匹配 */
  const moe = showMoe ? moeOf(`${group.label} ${model.name} ${modelId}`, model.vendor.id) : null;
  const moeImg = useRef<HTMLImageElement | null>(null);

  /* 立绘单张近 1MB，指针进入卡片时才挂 src，避免首屏一千多个请求 */
  const loadMoe = () => {
    const img = moeImg.current;
    if (moe && img && !img.getAttribute('src')) img.src = portraitUrl(moe.slug);
  };

  return (
    <article
      className="mcard"
      style={{ ['--vendor' as string]: model.vendor.color }}
      onPointerEnter={loadMoe}
      onClick={() => onOpen(group)}
    >
      {moe ? (
        <div className="mcard__moe" aria-hidden="true">
          <img ref={moeImg} alt="" decoding="async" />
        </div>
      ) : null}
      <div className="mcard__inner">
        <div className="card__head">
          <div className="card__avatar">
            <BrandIcon
              name={group.label}
              icon={model.iconBrand}
              vendorIcon={model.vendor.icon}
              vendorName={model.vendor.name}
              size={36}
              fallbackColor={model.vendor.color}
              fallbackLabel={model.vendor.shortName}
            />
          </div>
          <div className="card__titles">
            <div className="card__name">
              <span>{group.label}</span>
              {model.free ? <span className="tag tag--free">免费</span> : null}
              {change ? (
                <span
                  className={`tag tag--delta${change.kind === 'billing' ? '' : ` tag--delta-${change.pct > 0 ? 'up' : 'down'}`}`}
                  title={
                    change.kind === 'billing'
                      ? '最近一期从免费转为计费'
                      : `最近一期${change.field}价 ${change.pct > 0 ? '上涨' : '下降'} ${Math.abs(change.pct)}%`
                  }
                >
                  {change.kind === 'billing' ? (
                    '开始计费'
                  ) : (
                    <>
                      {change.pct > 0 ? '↑' : '↓'}
                      {Math.abs(change.pct) >= 10 ? Math.round(Math.abs(change.pct)) : Math.abs(change.pct).toFixed(1)}%
                    </>
                  )}
                </span>
              ) : null}
            </div>
            <div className="card__meta">
              <span className="card__vendor">{multi ? `${model.vendor.name} 最低` : model.originVendor ?? model.vendor.name}</span>
              {model.contextLength ? (
                <>
                  <i className="card__dot" />
                  <span>{formatContext(model.contextLength)} 上下文</span>
                </>
              ) : null}
              {model.category ? (
                <>
                  <i className="card__dot" />
                  <span>{CATEGORY_LABEL[model.category] ?? model.category}</span>
                </>
              ) : null}
            </div>
            {showModelId ? (
              <div className="card__meta">
                <span className="card__modelid">{modelId}</span>
              </div>
            ) : null}
          </div>
          <div className="card__actions">
            <button
              type="button"
              className={`card__cmp card__cmp--icon card__watch${watched ? ' card__watch--on' : ''}`}
              aria-pressed={watched}
              aria-label={`${watched ? '取消关注' : '关注'}：${group.label}`}
              title={watched ? '取消关注' : '关注'}
              onClick={(event) => {
                event.stopPropagation();
                onToggleWatch(group);
              }}
            >
              <Icon name="star" size={14} className="ic--sm" />
            </button>
            <button
              type="button"
              className={`card__cmp card__cmp--icon${inCompare ? ' card__cmp--on' : ''}`}
              aria-pressed={inCompare}
              aria-label={`${inCompare ? '移出对比清单' : '加入对比清单'}：${group.label}`}
              title={inCompare ? '移出对比清单' : '加入对比清单'}
              onClick={(event) => {
                event.stopPropagation();
                onToggleCompare(group);
              }}
            >
              <Icon name={inCompare ? 'check' : 'plus'} size={14} className="ic--sm" />
            </button>
          </div>
        </div>

        <div className="card__prices">
          <div className="price-cell price-cell--in">
            <div className="price-cell__label">
              <Icon name="arrow-down" size={12} className="ic--sm" />
              输入 / Input
            </div>
            <div className={`price-cell__value ${isFree ? 'price-cell__value--free' : ''}`}>
              {isFree ? (
                '免费'
              ) : (
                <>
                  {formatPrice(inputValue)}
                  <small>{unitShort}</small>
                </>
              )}
            </div>
            <div className="price-bar">
              <i style={{ width: `${isFree ? 0 : inputPct}%` }} />
            </div>
          </div>
          <div className="price-cell">
            <div className="price-cell__label">
              <Icon name="arrow-up" size={12} className="ic--sm" />
              输出 / Output
            </div>
            <div className={`price-cell__value ${isFree ? 'price-cell__value--free' : ''}`}>
              {isFree ? (
                '免费'
              ) : outputValue === null ? (
                <span style={{ fontSize: 15, fontWeight: 500, opacity: 0.6 }}>不适用</span>
              ) : (
                <>
                  {formatPrice(outputValue)}
                  <small>{unitShort}</small>
                </>
              )}
            </div>
            <div className="price-bar">
              <i style={{ width: `${isFree ? 0 : outputPct}%` }} />
            </div>
          </div>
        </div>

        {!isFree && (model.blendedPerM !== null || model.cachedPerM !== null) ? (
          <div className="card__extras">
            {model.blendedPerM !== null ? (
              <span className="card__extra" title="按输入 3 : 输出 1 加权折算的综合价">
                综合 <strong>{formatPrice(fromPerMillion(model.blendedPerM, unit))}</strong> {unitShort}
              </span>
            ) : null}
            {model.cachedPerM !== null ? (
              <span className="card__extra" title="缓存命中价">
                缓存 <strong>{formatPrice(fromPerMillion(model.cachedPerM, unit))}</strong> {unitShort}
              </span>
            ) : null}
          </div>
        ) : null}

        {(model.tags?.length ?? 0) > 0 || (model.tiers?.length ?? 0) > 0 || metric || capability || multi || sizeLabel ? (
          <div className="card__tags">
            {sizeLabel ? (
              <span className="tag tag--size" title={`参数规模 ${sizeLabel}${params?.activeB ? `，激活 ${params.activeB}B` : ''}`}>
                {sizeLabel}
                {params?.activeB ? `·${params.activeB}B激活` : ''}
              </span>
            ) : null}
            {multi ? (
              <span className="tag tag--platform" title="同款模型在多个平台在售，卡片显示最低价，点开可看比价">
                <Icon name="cloud" size={11} className="ic--sm" />
                {group.vendorCount} 平台在售 · 最低
              </span>
            ) : null}
            {aaScore !== null ? (
              <span className="tag tag--aa" title="Artificial Analysis 智能指数">
                <Icon name="sparkle" size={11} className="ic--sm" />
                AA {aaScore.toFixed(1)}
                {metric?.valueRank ? ` · 性价比 #${metric.valueRank}` : ''}
              </span>
            ) : null}
            {capability && !hasAnyScore(capability) ? (
              <span className="tag" title="当前收录的评测榜单均未覆盖该模型，不代表能力低">
                暂无评测
              </span>
            ) : null}
            {model.tiers?.length ? (
              <span className="tag tag--warn">
                <Icon name="sort" size={11} className="ic--sm" />
                {model.tiers.length + 1} 档价格
              </span>
            ) : null}
            {model.tags?.slice(0, 3).map((tag) => (
              <button
                key={tag}
                type="button"
                className={`tag ${tag === '免费' ? 'tag--free' : 'tag--accent'}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onTagClick(tag);
                }}
              >
                {tag}
              </button>
            ))}
          </div>
        ) : null}

        <div className="card__foot">
          <span className="status-dot">{model.updatedAt}</span>
          <i className="card__dot" />
          <a
            className="card__source"
            href={model.sourceUrl}
            target="_blank"
            rel="noreferrer noopener"
            onClick={(event) => event.stopPropagation()}
            title={`来源：${model.sourceLabel}`}
          >
            <Icon name="external" size={11} className="ic--sm" />
            {model.sourceLabel}
          </a>
          <span className="spacer" />
          <button
            type="button"
            className="card__open"
            aria-label={`查看 ${group.label} 详情`}
            onClick={(event) => {
              event.stopPropagation();
              onOpen(group);
            }}
          >
            详情
          </button>
          <Icon name="chevron-right" size={14} className="ic--sm" aria-hidden="true" />
        </div>
      </div>
    </article>
  );
}
