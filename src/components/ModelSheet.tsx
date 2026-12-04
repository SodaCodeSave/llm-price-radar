import { useEffect, useRef, useState } from 'react';
import { BrandIcon } from './BrandIcon';
import { Icon } from './Icons';
import { FilledButton, IconButton, TonalButton } from '../ui/md';
import { formatContext, formatDateTime, formatPrice, fromPerMillion, tierPerM, unitLabel } from '../lib/pricing';
import type { DisplayUnit, ModelGroup } from '../types';

interface ModelSheetProps {
  group: ModelGroup | null;
  unit: DisplayUnit;
  onClose: () => void;
  onCopy: (text: string, label: string) => void;
}

const CATEGORY_LABEL: Record<string, string> = {
  chat: '通用对话',
  reasoning: '深度推理',
  code: '代码生成',
  vision: '视觉理解',
  multimodal: '多模态',
};

/** 模型详情面板：移动端底部抽屉，桌面端居中面板 */
export function ModelSheet({ group, unit, onClose, onCopy }: ModelSheetProps) {
  const lastRef = useRef<ModelGroup | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [mounted, setMounted] = useState(false);

  if (group) lastRef.current = group;
  const shown = group ?? lastRef.current;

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
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.documentElement.classList.add('scroll-lock');
    const timer = window.setTimeout(() => panelRef.current?.focus(), 120);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('scroll-lock');
      window.clearTimeout(timer);
    };
  }, [group, onClose]);

  if (!mounted || !shown) return null;

  const model = shown.primary;
  const unitShort = unit === 'per_1k_tokens' ? '元/K' : '元/M';
  const rows = [
    ...(model.tiers?.length ? [{ condition: '标准价', input: model.inputPerM, output: model.outputPerM }] : []),
    ...(model.tiers ?? []).map((tier) => ({
      condition: tier.condition,
      input: tierPerM(tier, 'input'),
      output: tierPerM(tier, 'output'),
    })),
  ];

  const multi = shown.perVendor.length > 1;
  const price = (value: number | null) => (value === null ? '—' : formatPrice(fromPerMillion(value, unit)));
  const saveRatio =
    multi && model.blendedPerM && shown.maxBlended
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
            name={model.name}
            icon={model.iconBrand}
            vendorIcon={model.vendor.icon}
            vendorName={model.vendor.name}
            size={48}
            fallbackColor={model.vendor.color}
            fallbackLabel={model.vendor.shortName}
          />
          <div className="sheet__title">
            <h2 id="sheet-title">{model.name}</h2>
            <div className="sheet__sub">
              <span>{model.vendor.name}</span>
              {model.vendor.badge ? <span className="tag">{model.vendor.badge}</span> : null}
              {model.free ? <span className="tag tag--free">免费</span> : null}
              {multi ? <span className="tag tag--platform">{shown.vendorCount} 平台在售</span> : null}
              {model.tiers?.length ? <span className="tag tag--warn">{model.tiers.length + 1} 档价格</span> : null}
            </div>
          </div>
          <IconButton aria-label="关闭详情" onClick={onClose}>
            <Icon name="close" size={20} className="ic--20" />
          </IconButton>
        </div>

        <div className="sheet__body">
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
            计量单位：{unitLabel(unit)}
            {model.cachedPerM ? (
              <>
                <i className="card__dot" />
                缓存命中 {formatPrice(fromPerMillion(model.cachedPerM, unit))} {unitShort}
              </>
            ) : null}
          </div>

          {multi ? (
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
                  {shown.perVendor.map((entry, index) => (
                    <tr key={entry.id} className={index === 0 ? 'is-lowest' : undefined}>
                      <td>
                        <span className="compare-platform">
                          <BrandIcon
                            name={entry.vendor.name}
                            icon={entry.vendor.icon}
                            size={16}
                            fallbackColor={entry.vendor.color}
                            fallbackLabel={entry.vendor.shortName}
                          />
                          {entry.vendor.name}
                          {index === 0 ? <span className="compare-tag">最低</span> : null}
                        </span>
                      </td>
                      <td>{price(entry.inputPerM)}</td>
                      <td>{price(entry.outputPerM)}</td>
                      <td>{price(entry.blendedPerM)}</td>
                    </tr>
                  ))}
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
                    <tr key={row.condition}>
                      <td>{row.condition}</td>
                      <td>{price(row.input)}</td>
                      <td>{price(row.output)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
            <dd>{formatContext(model.contextLength)} tokens</dd>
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

          {model.note ? (
            <>
              <div className="section-label">
                <Icon name="info" size={16} className="ic--sm" />
                备注
              </div>
              <div className="detail-note">{model.note}</div>
            </>
          ) : null}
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
        </div>
      </div>
    </>
  );
}
