import { useState } from 'react';
import { Icon } from './Icons';
import { LATEST_CHANGES, formatPct } from '../lib/changes';
import { formatPrice, fromPerMillion } from '../lib/pricing';
import type { DisplayUnit, ModelGroup } from '../types';

interface WatchlistProps {
  groups: ModelGroup[];
  unit: DisplayUnit;
  watchOnly: boolean;
  onOpen: (group: ModelGroup) => void;
  onToggleWatch: (group: ModelGroup) => void;
  onToggleWatchOnly: () => void;
}

/** 价格页顶部的关注清单，不新增一级页面 */
export function Watchlist({
  groups,
  unit,
  watchOnly,
  onOpen,
  onToggleWatch,
  onToggleWatchOnly,
}: WatchlistProps) {
  const [open, setOpen] = useState(false);
  if (!groups.length) return null;

  return (
    <section className="watchlist" aria-label="我的关注">
      <div className="watchlist__head">
        <button
          type="button"
          className="watchlist__expand"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
        >
          <Icon name="star" size={16} className="ic--sm" />
          <strong>我的关注</strong>
          <span>{groups.length} 款</span>
          <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} className="ic--sm" />
        </button>
        <span className="result-bar__spacer" />
        <button
          type="button"
          className="watchlist__toggle"
          aria-pressed={watchOnly}
          onClick={onToggleWatchOnly}
        >
          {watchOnly ? '显示全部' : '只看关注'}
        </button>
      </div>
      {open ? (
        <div className="watchlist__items">
          {groups.map((group) => {
            const model = group.display;
            const change = LATEST_CHANGES.get(model.id) ?? null;
            return (
              <div className="watchlist__item" key={group.key}>
                <button type="button" className="watchlist__open" onClick={() => onOpen(group)}>
                  <span className="watchlist__name">{group.label}</span>
                  <span className="watchlist__vendor">{model.vendor.name}</span>
                  <span className="watchlist__price">
                    {model.free ? '免费' : formatPrice(fromPerMillion(model.blendedPerM, unit))}
                  </span>
                  {change ? (
                    <span
                      className={`tag tag--delta${change.kind === 'billing' ? '' : ` tag--delta-${change.pct > 0 ? 'up' : 'down'}`}`}
                      title={`最近一期${change.field}价变动`}
                    >
                      {change.kind === 'billing' ? '开始计费' : formatPct(change.pct)}
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  className="watchlist__remove"
                  aria-label={`取消关注：${group.label}`}
                  title="取消关注"
                  onClick={() => onToggleWatch(group)}
                >
                  <Icon name="close" size={14} className="ic--sm" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
