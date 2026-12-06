import { Fragment, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { BrandIcon } from './BrandIcon';
import { CostEstimator } from './CostEstimator';
import { Icon } from './Icons';
import { FilledButton, IconButton, TonalButton } from '../ui/controls';
import { useModelDetail } from '../lib/details';
import {
  formatContext,
  formatDateTime,
  formatPrice,
  fromPerMillion,
  hasTimeTier,
  isLowestBlended,
  isOfficialSupplier,
  isTimeTier,
  tierPerM,
  toPerMillion,
  unitLabel,
} from '../lib/pricing';
import type { AiMeta, DisplayUnit, MetaConfidence, ModelGroup } from '../types';

/** 走势图与接入片段按需加载，首屏不背这部分体积 */
const PriceHistory = lazy(() =>
  import('./PriceHistory').then((module) => ({ default: module.PriceHistory })),
);
const IntegrationCard = lazy(() =>
  import('./IntegrationCard').then((module) => ({ default: module.IntegrationCard })),
);

interface ModelSheetProps {
  group: ModelGroup | null;
  unit: DisplayUnit;
  onClose: () => void;
  onCopy: (text: string, label: string) => void;
  onShare: () => void;
  watched: boolean;
  onToggleWatch: (group: ModelGroup) => void;
}

const CATEGORY_LABEL: Record<string, string> = {
  chat: '通用对话',
  reasoning: '深度推理',
  code: '代码生成',
  vision: '视觉理解',
  multimodal: '多模态',
};

const CONFIDENCE_LABEL: Record<string, string> = {
  high: '官方确认',
  medium: '多来源',
  low: '社区信息',
};

const META_LABEL: Record<string, string> = {
  flagship: '旗舰',
  previous_flagship: '上一代旗舰',
  light: '轻量',
  value: '高性价比',
  preview: '预览版',
  general: '通用',
  code: '编程',
  math: '数学',
  chinese: '中文',
  translation: '翻译',
  agent: '智能体',
  roleplay: '角色扮演',
  vision: '视觉理解',
  science: '科学计算',
  reasoning: '深度思考',
  multimodal: '多模态',
  ocr: 'OCR',
  tool_call: '工具调用',
  prefix_cache: '前缀缓存',
  long_context: '长上下文',
  moe: 'MoE',
};

function collectSources(meta: AiMeta): string[] {
  const fields = [meta.params, meta.reasoning, meta.strengths, meta.capabilities, meta.tier].filter(
    Boolean,
  ) as MetaConfidence[];
  return [...new Set(fields.flatMap((field) => field.sources))].slice(0, 5);
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** 模型详情面板：移动端底部抽屉，桌面端居中面板 */
export function ModelSheet({ group, unit, onClose, onCopy, onShare, watched, onToggleWatch }: ModelSheetProps) {
  const lastRef = useRef<ModelGroup | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [visible, setVisible] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);

  if (group) lastRef.current = group;
  const shown = group ?? lastRef.current;
  /* 画像与备注按平台懒加载，首屏不背这部分数据 */
  const detail = useModelDetail(shown?.display ?? null);

  /* 切换模型时收起时段明细 */
  useEffect(() => {
    setExpandedEntryId(null);
  }, [shown?.key]);

  useEffect(() => {
    if (group) {
      setMounted(true);
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    }
    setVisible(false);
    const timer = window.setTimeout(() => setMounted(false), 320);
    return () => window.clearTimeout(timer);
  }, [group]);

  useEffect(() => {
    if (!group) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusables = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => element.offsetParent !== null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const list = focusables();
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panelRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    document.documentElement.classList.add('scroll-lock');
    const timer = window.setTimeout(() => panelRef.current?.focus(), 120);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('scroll-lock');
      window.clearTimeout(timer);
      previous?.focus?.();
    };
  }, [group]);

  if (!mounted || !shown) return null;

  const model = shown.display;
  const meta = detail?.aiMeta ?? model.aiMeta;
  const note = detail?.note ?? model.note;
  const official = isOfficialSupplier(model);
  const unitShort = unit === 'per_1k_tokens' ? '元/K' : '元/M';
  const timePriced = hasTimeTier(model);
  const standardInput = model.free ? 0 : toPerMillion(model.input, model.unit);
  const standardOutput = model.free ? 0 : toPerMillion(model.output, model.unit);
  const rows = [
    ...(model.tiers?.length
      ? [
          {
            condition: '标准价',
            input: standardInput,
            output: standardOutput,
            active: timePriced && model.activeTier === null,
          },
        ]
      : []),
    ...(model.tiers ?? []).map((tier) => ({
      condition: tier.condition,
      input: tierPerM(tier, 'input'),
      output: tierPerM(tier, 'output'),
      active: tier === model.activeTier,
    })),
  ];

  const compareEntries = shown.compareEntries;
  const multi = shown.perVendor.length > 1;
  const comparable = compareEntries.length > 1;
  const price = (value: number | null) => (value === null ? '—' : formatPrice(fromPerMillion(value, unit)));
  /* 免费条目在比价表里直接标「免费」，避免价格列出现 0 */
  const entryPrice = (entry: { free?: boolean }, value: number | null) => (entry.free ? '免费' : price(value));
  const saveRatio =
    comparable && model.blendedPerM && shown.maxBlended
      ? Math.round((1 - model.blendedPerM / shown.maxBlended) * 100)
      : 0;

  return (
    <>
      <div className={`scrim ${visible ? 'scrim--in' : ''}`} onClick={onClose} role="presentation" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`sheet ${visible ? 'sheet--in' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
      >
        <div className="sheet__handle" />
        <div className="sheet__head">
          <BrandIcon
            name={shown.label}
            icon={model.iconBrand}
            vendorIcon={model.vendor.icon}
            vendorName={model.vendor.name}
            size={48}
            fallbackColor={model.vendor.color}
            fallbackLabel={model.vendor.shortName}
          />
          <div className="sheet__title">
            <h2 id="sheet-title">{shown.label}</h2>
            <div className="sheet__sub">
              <span>{model.vendor.name}</span>
              {official ? <span className="tag tag--official">官方</span> : null}
              {model.vendor.badge ? <span className="tag">{model.vendor.badge}</span> : null}
              {model.free ? <span className="tag tag--free">免费</span> : null}
              {multi ? <span className="tag tag--platform">{shown.vendorCount} 平台在售</span> : null}
              {model.tiers?.length ? <span className="tag tag--warn">{model.tiers.length + 1} 档价格</span> : null}
            </div>
          </div>
          <IconButton
            aria-label={watched ? '取消关注' : '关注'}
            selected={watched}
            onClick={() => onToggleWatch(shown)}
          >
            <Icon name="star" size={20} className="ic--20" />
          </IconButton>
          <IconButton aria-label="关闭详情" onClick={onClose}>
            <Icon name="close" size={20} className="ic--20" />
          </IconButton>
        </div>

        <div className="sheet__body">
          <div className="sheet__flow">
            <div className="sheet__col sheet__col--price">
              <div className="card__prices">
                <div className="price-cell price-cell--in" style={{ ['--vendor' as string]: model.vendor.color }}>
                  <div className="price-cell__label">输入 / Input</div>
                  <div className="price-cell__value">
                    {model.free ? (
                      '免费'
                    ) : (
                      <>
                        {formatPrice(fromPerMillion(model.inputPerM, unit))}
                        <small>{unitShort}</small>
                      </>
                    )}
                  </div>
                </div>
                <div className="price-cell">
                  <div className="price-cell__label">输出 / Output</div>
                  <div className="price-cell__value">
                    {model.free ? (
                      '免费'
                    ) : (
                      <>
                        {formatPrice(fromPerMillion(model.outputPerM, unit))}
                        <small>{unitShort}</small>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="sheet__unit">
                <Icon name="info" size={13} className="ic--sm" />
                <span>计量单位：{unitLabel(unit)}</span>
                {model.cachedPerM ? (
                  <>
                    <i className="card__dot" />
                    <span>
                      缓存命中 {formatPrice(fromPerMillion(model.cachedPerM, unit))} {unitShort}
                    </span>
                  </>
                ) : null}
              </div>

              {model.activeTier ? (
                <div className="sheet__unit sheet__unit--period">
                  <Icon name="info" size={13} className="ic--sm" />
                  <span>当前处于{model.activeTier.condition}，以上价格按该时段单价显示</span>
                </div>
              ) : null}

              {comparable ? (
                <>
                  <div className="section-label">
                    <Icon name="cloud" size={16} className="ic--sm" />
                    跨平台比价
                    {saveRatio > 0 ? <span className="section-note">这里最低，比最贵平台省 {saveRatio}%</span> : null}
                  </div>
                  <table className="detail-table compare-table">
                    <thead>
                      <tr>
                        <th>平台</th>
                        <th>输入</th>
                        <th>输出</th>
                        <th>综合价</th>
                      </tr>
                    </thead>
                    <tbody>
                      {compareEntries.map((entry) => {
                        const lowest = isLowestBlended(entry, compareEntries);
                        const expandable = hasTimeTier(entry);
                        const expanded = expandable && expandedEntryId === entry.id;
                        return (
                          <Fragment key={entry.id}>
                            <tr
                              className={[
                                lowest ? 'is-lowest' : '',
                                expandable ? 'is-clickable' : '',
                                expanded ? 'is-expanded' : '',
                              ]
                                .filter(Boolean)
                                .join(' ') || undefined}
                              tabIndex={expandable ? 0 : undefined}
                              aria-expanded={expandable ? expanded : undefined}
                              title={expandable ? '点击查看峰谷时段与单价' : undefined}
                              onClick={expandable ? () => setExpandedEntryId(expanded ? null : entry.id) : undefined}
                              onKeyDown={
                                expandable
                                  ? (event) => {
                                      if (event.target !== event.currentTarget) return;
                                      if (event.key !== 'Enter' && event.key !== ' ') return;
                                      event.preventDefault();
                                      setExpandedEntryId(expanded ? null : entry.id);
                                    }
                                  : undefined
                              }
                            >
                              <td>
                                <span className="compare-platform">
                                  <a
                                    className="compare-vendor-link"
                                    href={entry.vendor.homepage}
                                    target="_blank"
                                    rel="noreferrer noopener"
                                    title={`打开 ${entry.vendor.name} 官网`}
                                    onClick={(event) => event.stopPropagation()}
                                  >
                                    <BrandIcon
                                      name={entry.vendor.name}
                                      icon={entry.vendor.icon}
                                      size={16}
                                      fallbackColor={entry.vendor.color}
                                      fallbackLabel={entry.vendor.shortName}
                                    />
                                    {entry.vendor.name}
                                    <Icon name="external" size={11} className="ic--sm compare-vendor-link__icon" />
                                  </a>
                                  {isOfficialSupplier(entry) ? (
                                    <span className="compare-tag compare-tag--official">官方</span>
                                  ) : null}
                                  {entry.free ? <span className="compare-tag compare-tag--free">免费</span> : null}
                                  {entry.variants.map((variant) => (
                                    <span key={variant} className="compare-tag compare-tag--variant">
                                      {variant}
                                    </span>
                                  ))}
                                  {expandable ? <span className="compare-tag compare-tag--period">峰谷计价</span> : null}
                                  {lowest ? <span className="compare-tag">最低</span> : null}
                                  {expandable ? (
                                    <Icon
                                      name="chevron-down"
                                      size={12}
                                      className={`ic--sm compare-caret ${expanded ? 'compare-caret--open' : ''}`}
                                    />
                                  ) : null}
                                </span>
                              </td>
                              <td>{entryPrice(entry, entry.inputPerM)}</td>
                              <td>{entryPrice(entry, entry.outputPerM)}</td>
                              <td>{entryPrice(entry, entry.blendedPerM)}</td>
                            </tr>
                            {expanded ? (
                              <tr className="period-row">
                                <td colSpan={4}>
                                  <div className="period-detail">
                                    <div className="period-detail__head">
                                      <span>{entry.vendor.name} · 峰谷计价</span>
                                      <span className="period-detail__note">按请求完成时间所在时段计费</span>
                                    </div>
                                    <table className="detail-table">
                                      <thead>
                                        <tr>
                                          <th>时段</th>
                                          <th>输入</th>
                                          <th>输出</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        <tr className={entry.activeTier ? undefined : 'is-current'}>
                                          <td>
                                            标准价
                                            {entry.activeTier ? null : (
                                              <span className="compare-tag compare-tag--current">当前</span>
                                            )}
                                          </td>
                                          <td>{price(toPerMillion(entry.input, entry.unit))}</td>
                                          <td>{price(toPerMillion(entry.output, entry.unit))}</td>
                                        </tr>
                                        {(entry.tiers ?? []).filter(isTimeTier).map((tier) => (
                                          <tr
                                            key={tier.condition}
                                            className={tier === entry.activeTier ? 'is-current' : undefined}
                                          >
                                            <td>
                                              {tier.condition}
                                              {tier === entry.activeTier ? (
                                                <span className="compare-tag compare-tag--current">当前</span>
                                              ) : null}
                                            </td>
                                            <td>{price(tierPerM(tier, 'input'))}</td>
                                            <td>{price(tierPerM(tier, 'output'))}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </td>
                              </tr>
                            ) : null}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="sheet__unit">
                    综合价按输入:输出 = 3:1 加权；同一平台有多个规格时只列最便宜的一条，明细见下表。
                  </div>
                </>
              ) : null}

              {rows.length > 1 ? (
                <>
                  <div className="section-label">
                    <Icon name="sort" size={16} className="ic--sm" />
                    分档价格
                  </div>
                  <table className="detail-table">
                    <thead>
                      <tr>
                        <th>条件</th>
                        <th>输入</th>
                        <th>输出</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.condition} className={row.active ? 'is-current' : undefined}>
                          <td>
                            {row.condition}
                            {row.active ? <span className="compare-tag compare-tag--current">当前</span> : null}
                          </td>
                          <td>{price(row.input)}</td>
                          <td>{price(row.output)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ) : null}

              <Suspense fallback={<div className="history__loading">加载价格走势…</div>}>
                <PriceHistory group={shown} unit={unit} />
              </Suspense>

              <div className="section-label">
                <Icon name="pricing" size={16} className="ic--sm" />
                成本估算
              </div>
              <CostEstimator group={shown} />
            </div>
            <div className="sheet__col sheet__col--insight">
              <Suspense fallback={<div className="history__loading">加载接入信息…</div>}>
                <IntegrationCard model={model} onCopy={onCopy} />
              </Suspense>

              {meta ? (
                <>
                  <div className="section-label">
                    <Icon name="sparkle" size={16} className="ic--sm" />
                    模型画像
                  </div>
                  <div className="ai-meta">
                    {meta.summary ? <p className="ai-meta__summary">{meta.summary}</p> : null}
                    <dl className="kv">
                      {meta.params ? (
                        <>
                          <dt>参数规模</dt>
                          <dd>
                            {meta.params.totalB ? `${meta.params.totalB}B` : '未公开'}
                            {meta.params.activeB ? ` · 激活 ${meta.params.activeB}B` : ''}
                            <span className={`confidence confidence--${meta.params.confidence}`}>
                              {CONFIDENCE_LABEL[meta.params.confidence]}
                            </span>
                          </dd>
                        </>
                      ) : null}
                      {meta.reasoning ? (
                        <>
                          <dt>深度思考</dt>
                          <dd>
                            {meta.reasoning.supported ? '支持' : '不支持'}
                            <span className={`confidence confidence--${meta.reasoning.confidence}`}>
                              {CONFIDENCE_LABEL[meta.reasoning.confidence]}
                            </span>
                          </dd>
                        </>
                      ) : null}
                      {meta.tier?.value ? (
                        <>
                          <dt>定位</dt>
                          <dd>{META_LABEL[meta.tier.value] ?? meta.tier.value}</dd>
                        </>
                      ) : null}
                      {meta.strengths?.values.length ? (
                        <>
                          <dt>擅长</dt>
                          <dd>{meta.strengths.values.map((value) => META_LABEL[value] ?? value).join(' · ')}</dd>
                        </>
                      ) : null}
                      {meta.capabilities?.values.length ? (
                        <>
                          <dt>能力</dt>
                          <dd>{meta.capabilities.values.map((value) => META_LABEL[value] ?? value).join(' · ')}</dd>
                        </>
                      ) : null}
                    </dl>
                    {collectSources(meta).length ? (
                      <div className="ai-meta__sources">
                        <span>信息来源</span>
                        {collectSources(meta).map((url) => (
                          <a key={url} href={url} target="_blank" rel="noreferrer noopener">
                            {hostOf(url)}
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </>
              ) : null}

              <div className="section-label">
                <Icon name="tag" size={16} className="ic--sm" />
                模型信息
              </div>
              <dl className="kv">
                <dt>模型 ID</dt>
                <dd className="mono">{model.modelId}</dd>
                {model.aliases?.length ? (
                  <>
                    <dt>别名</dt>
                    <dd className="mono">{model.aliases.join(' / ')}</dd>
                  </>
                ) : null}
                <dt>上下文</dt>
                <dd>{model.contextLength ? `${formatContext(model.contextLength)} tokens` : '未收录'}</dd>
                {model.maxOutput ? (
                  <>
                    <dt>最大输出</dt>
                    <dd>{formatContext(model.maxOutput)} tokens</dd>
                  </>
                ) : null}
                <dt>分类</dt>
                <dd>{model.category ? CATEGORY_LABEL[model.category] ?? model.category : '未标注'}</dd>
                <dt>计价币种</dt>
                <dd>人民币 CNY</dd>
                <dt>当前价格来源</dt>
                <dd>
                  <a href={model.sourceUrl} target="_blank" rel="noreferrer noopener">
                    {model.sourceLabel}
                  </a>
                </dd>
                <dt>价格更新</dt>
                <dd>{formatDateTime(model.updatedAt)}</dd>
              </dl>

              {note ? (
                <>
                  <div className="section-label">
                    <Icon name="info" size={16} className="ic--sm" />
                    备注
                  </div>
                  <div className="detail-note">{note}</div>
                </>
              ) : null}
            </div>
          </div>
        </div>

        <div className="sheet__foot">
          <FilledButton onClick={() => onCopy(model.modelId, '模型 ID')}>
            <Icon slot="icon" name="copy" size={18} className="ic--18" />
            复制模型 ID
          </FilledButton>
          <TonalButton onClick={() => window.open(model.sourceUrl, '_blank', 'noopener')}>
            <Icon slot="icon" name="external" size={18} className="ic--18" />
            官方定价页
          </TonalButton>
          <TonalButton onClick={onShare}>
            <Icon slot="icon" name="share" size={18} className="ic--18" />
            分享此模型
          </TonalButton>
        </div>
      </div>
    </>
  );
}
