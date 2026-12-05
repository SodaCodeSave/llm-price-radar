import type { KeyboardEvent } from 'react';
import { BrandIcon } from './BrandIcon';
import { Icon } from './Icons';
import { ElevatedCard } from '../ui/md';
import { formatContext, formatPrice, fromPerMillion } from '../lib/pricing';
import type { AAMetric, DisplayUnit, ModelGroup } from '../types';

interface ModelCardProps {
  group: ModelGroup;
  unit: DisplayUnit;
  maxInput: number;
  maxOutput: number;
  onOpen: (group: ModelGroup) => void;
  onTagClick: (tag: string) => void;
  metric?: AAMetric;
}

const CATEGORY_LABEL: Record<string, string> = {
  chat: '对话',
  reasoning: '推理',
  code: '代码',
  vision: '视觉',
  multimodal: '多模态',
  embedding: '向量',
};

/** 模型卡片：多平台同款合并后展示最低价 */
export function ModelCard({ group, unit, maxInput, maxOutput, onOpen, onTagClick, metric }: ModelCardProps) {
  const model = group.display;
  const inputValue = fromPerMillion(model.inputPerM, unit);
  const outputValue = fromPerMillion(model.outputPerM, unit);
  const unitShort = unit === 'per_1k_tokens' ? '元/K' : '元/M';
  const isFree = model.free === true;
  const multi = group.vendorCount > 1;
  const inputPct = model.inputPerM && maxInput ? Math.max(4, (model.inputPerM / maxInput) * 100) : 0;
  const outputPct = model.outputPerM && maxOutput ? Math.max(4, (model.outputPerM / maxOutput) * 100) : 0;
  const params = model.aiMeta?.params;
  const sizeLabel = params?.totalB ? `${params.totalB}B` : null;

  return (
    <ElevatedCard
      className="mcard"
      style={{ ['--vendor' as string]: model.vendor.color }}
      onClick={() => onOpen(group)}
      onKeyDown={(event: KeyboardEvent) => {
        // 标签按钮和来源链接的按键会冒泡到这里，不拦会让一次回车同时触发两件事
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(group);
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={`${group.label}，${multi ? `共 ${group.vendorCount} 个平台在售，最低价来自 ${model.vendor.name}，` : `${model.vendor.name}，`}${sizeLabel ? `参数 ${sizeLabel}，` : ''}输入 ${formatPrice(inputValue)} ${unitShort}，输出 ${formatPrice(outputValue)} ${unitShort}`}
    >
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
            <div className="card__meta">
              <span className="card__modelid">{model.modelId}</span>
            </div>
          </div>
          <span className="card__chevron" aria-hidden="true">
            <Icon name="chevron-right" size={20} className="ic--20" />
          </span>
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

        {(model.tags?.length ?? 0) > 0 || (model.tiers?.length ?? 0) > 0 || metric || multi || sizeLabel ? (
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
            {metric && metric.entry.intelligenceIndex !== null ? (
              <span className="tag tag--aa" title="Artificial Analysis 智能指数">
                <Icon name="sparkle" size={11} className="ic--sm" />
                AA {metric.entry.intelligenceIndex.toFixed(1)}
                {metric.valueRank ? ` · 性价比 #${metric.valueRank}` : ''}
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
          <span className="card__more">详情</span>
          <Icon name="chevron-right" size={14} className="ic--sm" />
        </div>
      </div>
    </ElevatedCard>
  );
}
