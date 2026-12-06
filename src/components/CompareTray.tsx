import { useEffect, useMemo } from 'react';
import { BrandIcon } from './BrandIcon';
import { Icon } from './Icons';
import { FilledButton, IconButton, TextButton } from '../ui/controls';
import { formatContext, formatPrice, fromPerMillion } from '../lib/pricing';
import type { AAMetric, DisplayUnit, ModelGroup } from '../types';

interface CompareTrayProps {
  groups: ModelGroup[];
  unit: DisplayUnit;
  metrics: Map<string, AAMetric>;
  /** 对比面板是否展开 */
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  /** 复制可分享的对比链接 */
  onShare: () => void;
}

/** 取所选列中的最低值，用于标出最便宜的一档 */
function lowestOf(values: (number | null)[]): number | null {
  const list = values.filter((value): value is number => value !== null && value > 0);
  return list.length ? Math.min(...list) : null;
}

/** 对比清单：底部托盘 + 横向对比面板 */
export function CompareTray({ groups, unit, metrics, open, onOpen, onClose, onRemove, onClear, onShare }: CompareTrayProps) {
  const unitShort = unit === 'per_1k_tokens' ? '元/K' : '元/M';

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.documentElement.classList.add('scroll-lock');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('scroll-lock');
    };
  }, [open, onClose]);

  const columns = useMemo(() => groups.slice(0, 6), [groups]);

  const price = (value: number | null) => (value === null ? '—' : formatPrice(fromPerMillion(value, unit)));
  const minInput = lowestOf(columns.map((group) => group.display.inputPerM));
  const minOutput = lowestOf(columns.map((group) => group.display.outputPerM));
  const minBlended = lowestOf(columns.map((group) => group.display.blendedPerM));

  if (!groups.length) return null;

  return (
    <>
      <div className="cmp-tray" role="region" aria-label="对比清单">
        <div className="cmp-tray__list">
          {groups.map((group) => (
            <span key={group.key} className="cmp-chip">
              <BrandIcon
                name={group.label}
                icon={group.display.iconBrand}
                vendorIcon={group.display.vendor.icon}
                vendorName={group.display.vendor.name}
                size={16}
                fallbackColor={group.display.vendor.color}
                fallbackLabel={group.display.vendor.shortName}
              />
              <span className="cmp-chip__label">{group.label}</span>
              <button
                type="button"
                className="cmp-chip__remove"
                aria-label={`从对比清单移除 ${group.label}`}
                onClick={() => onRemove(group.primary.id)}
              >
                <Icon name="close" size={12} className="ic--sm" />
              </button>
            </span>
          ))}
        </div>
        <div className="cmp-tray__actions">
          <TextButton onClick={onClear}>清空</TextButton>
          <TextButton onClick={onShare} disabled={groups.length < 2}>
            复制链接
          </TextButton>
          <FilledButton onClick={onOpen} disabled={groups.length < 2}>
            对比 {groups.length}
          </FilledButton>
        </div>
      </div>

      {open ? (
        <>
          <div className="scrim scrim--in" role="presentation" onClick={onClose} />
          <div className="cmp-sheet" role="dialog" aria-modal="true" aria-labelledby="cmp-title">
            <div className="cmp-sheet__head">
              <div className="cmp-sheet__title">
                <h2 id="cmp-title">模型对比</h2>
                <span>共 {columns.length} 款 · 价格为当前时段单价</span>
              </div>
              <IconButton aria-label="关闭对比" onClick={onClose}>
                <Icon name="close" size={20} className="ic--20" />
              </IconButton>
            </div>
            <div className="cmp-sheet__body">
              <table className="cmp-table">
                <thead>
                  <tr>
                    <th scope="col" className="cmp-table__row-head">
                      指标
                    </th>
                    {columns.map((group) => (
                      <th scope="col" key={group.key}>
                        <span className="cmp-table__head">
                          <BrandIcon
                            name={group.label}
                            icon={group.display.iconBrand}
                            vendorIcon={group.display.vendor.icon}
                            vendorName={group.display.vendor.name}
                            size={20}
                            fallbackColor={group.display.vendor.color}
                            fallbackLabel={group.display.vendor.shortName}
                          />
                          <span>{group.label}</span>
                          <button
                            type="button"
                            className="cmp-chip__remove"
                            aria-label={`从对比清单移除 ${group.label}`}
                            onClick={() => onRemove(group.primary.id)}
                          >
                            <Icon name="close" size={12} className="ic--sm" />
                          </button>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">最低价平台</th>
                    {columns.map((group) => (
                      <td key={group.key}>
                        {group.display.vendor.name}
                        {group.vendorCount > 1 ? <small>等 {group.vendorCount} 家</small> : null}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">输入 {unitShort}</th>
                    {columns.map((group) => {
                      const value = group.display.inputPerM;
                      return (
                        <td key={group.key} className={value !== null && value === minInput ? 'is-best' : undefined}>
                          {group.display.free ? '免费' : price(value)}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <th scope="row">输出 {unitShort}</th>
                    {columns.map((group) => {
                      const value = group.display.outputPerM;
                      return (
                        <td key={group.key} className={value !== null && value === minOutput ? 'is-best' : undefined}>
                          {group.display.free ? '免费' : price(value)}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <th scope="row">缓存命中 {unitShort}</th>
                    {columns.map((group) => (
                      <td key={group.key}>{group.display.cachedPerM ? price(group.display.cachedPerM) : '—'}</td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">综合价 {unitShort}</th>
                    {columns.map((group) => {
                      const value = group.display.blendedPerM;
                      return (
                        <td key={group.key} className={value !== null && value === minBlended ? 'is-best' : undefined}>
                          {group.display.free ? '免费' : price(value)}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <th scope="row">上下文</th>
                    {columns.map((group) => (
                      <td key={group.key}>{formatContext(group.display.contextLength)}</td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">参数规模</th>
                    {columns.map((group) => {
                      const params = group.display.aiMeta?.params;
                      return (
                        <td key={group.key}>
                          {params?.totalB ? `${params.totalB}B` : '—'}
                          {params?.activeB ? <small>激活 {params.activeB}B</small> : null}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <th scope="row">AA 智能指数</th>
                    {columns.map((group) => {
                      const metric = metrics.get(group.primary.id);
                      return (
                        <td key={group.key}>
                          {metric?.entry.intelligenceIndex !== null && metric
                            ? metric.entry.intelligenceIndex.toFixed(1)
                            : '—'}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <th scope="row">AA 性价比排名</th>
                    {columns.map((group) => {
                      const metric = metrics.get(group.primary.id);
                      return <td key={group.key}>{metric?.valueRank ? `#${metric.valueRank}` : '—'}</td>;
                    })}
                  </tr>
                  <tr>
                    <th scope="row">价格核对日期</th>
                    {columns.map((group) => (
                      <td key={group.key}>{group.display.updatedAt}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="cmp-sheet__foot">
              <span>最多同时对比 6 款，绿色为该行最低价。</span>
              <span className="cmp-sheet__spacer" />
              <TextButton onClick={onShare}>复制对比链接</TextButton>
              <TextButton onClick={onClear}>清空清单</TextButton>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
