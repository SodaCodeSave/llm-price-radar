import { useMemo, useRef, useState } from 'react';
import { Icon } from './Icons';
import {
  HISTORY_UPDATED_AT,
  formatHistoryValue,
  historyKeyOf,
  lowestSeriesOf,
  seriesOf,
  summarize,
  valueOf,
  type HistoryMetric,
} from '../lib/history';
import type { DisplayUnit, ModelGroup, PriceHistoryPoint } from '../types';

interface PriceHistoryProps {
  group: ModelGroup;
  unit: DisplayUnit;
}

const VB_WIDTH = 320;
const VB_HEIGHT = 132;
const PAD = { left: 38, right: 10, top: 12, bottom: 24 };

const METRIC_LABEL: Record<HistoryMetric, string> = {
  blended: '综合价',
  in: '输入价',
  out: '输出价',
};

function pointLabel(point: PriceHistoryPoint, metric: HistoryMetric): string {
  if (point.removed) return '已下线';
  if (point.event === 'tiers') return '分档调整';
  return `${METRIC_LABEL[metric]} ${formatHistoryValue(valueOf(point, metric), 'per_1m_tokens')} 元/M`;
}

/** 详情页价格走势：只在价格变化时出现的离散点，用阶梯线连接 */
export function PriceHistory({ group, unit }: PriceHistoryProps) {
  const [metric, setMetric] = useState<HistoryMetric>('blended');
  const [scope, setScope] = useState<'current' | 'all'>('current');
  const [tableView, setTableView] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const points = useMemo(() => {
    const list = scope === 'all' ? lowestSeriesOf(group) : seriesOf(group.display);
    return list.filter((point) => !point.removed);
  }, [group, scope]);
  const summary = useMemo(() => summarize(points, metric), [points, metric]);
  const platformCount = group.entries.reduce((set, entry) => set.add(historyKeyOf(entry)), new Set<string>()).size;

  const geometry = useMemo(() => {
    const values = points.map((point) => valueOf(point, metric));
    const valid = values.filter((value): value is number => value !== null);
    if (!valid.length) return null;
    const low = Math.min(...valid);
    const high = Math.max(...valid);
    const span = high - low || Math.max(high * 0.1, 0.01);
    const min = low - span * 0.15;
    const max = high + span * 0.15;
    const plotWidth = VB_WIDTH - PAD.left - PAD.right;
    const plotHeight = VB_HEIGHT - PAD.top - PAD.bottom;
    const step = points.length > 1 ? plotWidth / (points.length - 1) : 0;
    const coords = points.map((point, index) => ({
      x: PAD.left + (points.length > 1 ? index * step : plotWidth / 2),
      y: PAD.top + plotHeight - (((valueOf(point, metric) ?? low) - min) / (max - min)) * plotHeight,
    }));
    const line = coords
      .map((coord, index) => {
        if (index === 0) return `M ${coord.x} ${coord.y}`;
        return `H ${coord.x} V ${coord.y}`;
      })
      .join(' ');
    const area = coords.length
      ? `${line} H ${coords[coords.length - 1].x} V ${PAD.top + plotHeight} H ${coords[0].x} Z`
      : '';
    let lowestIndex = -1;
    values.forEach((value, index) => {
      if (value !== null && (lowestIndex < 0 || value < (values[lowestIndex] ?? Infinity))) lowestIndex = index;
    });
    return { coords, line, area, min, max, lowestIndex, step };
  }, [points, metric]);

  if (points.length < 2) {
    return (
      <div className="history">
        <div className="history__head">
          <span className="section-label section-label--inline">
            <Icon name="pricing" size={16} className="ic--sm" />
            价格走势
          </span>
        </div>
        <p className="history__empty">
          从 {HISTORY_UPDATED_AT || '开始记录'} 起记录，暂无走势。价格发生变化后这里会显示曲线。
        </p>
      </div>
    );
  }

  const hovered = hover !== null && hover < points.length ? points[hover] : null;

  return (
    <div className="history">
      <div className="history__head">
        <span className="section-label section-label--inline">
          <Icon name="pricing" size={16} className="ic--sm" />
          价格走势
        </span>
        <span className="result-bar__spacer" />
        <div className="history__tabs" role="group" aria-label="价格指标">
          {(Object.keys(METRIC_LABEL) as HistoryMetric[]).map((key) => (
            <button
              key={key}
              type="button"
              className={metric === key ? 'is-on' : undefined}
              aria-pressed={metric === key}
              aria-label={`按${METRIC_LABEL[key]}查看历史`}
              onClick={() => setMetric(key)}
            >
              {METRIC_LABEL[key]}
            </button>
          ))}
        </div>
      </div>

      {platformCount > 1 ? (
        <div className="history__scopes" role="group" aria-label="历史范围">
          <button
            type="button"
            className={scope === 'current' ? 'is-on' : undefined}
            aria-pressed={scope === 'current'}
            onClick={() => setScope('current')}
          >
            当前平台
          </button>
          <button
            type="button"
            className={scope === 'all' ? 'is-on' : undefined}
            aria-pressed={scope === 'all'}
            onClick={() => setScope('all')}
          >
            同款最低
          </button>
        </div>
      ) : null}

      <div className="history__summary">
        {summary.changePct !== null ? (
          <span className={summary.changePct > 0 ? 'history__delta history__delta--up' : 'history__delta'}>
            {summary.changePct > 0 ? '↑' : summary.changePct < 0 ? '↓' : '—'}{' '}
            {summary.changePct > 0 ? '+' : ''}
            {summary.changePct.toFixed(1)}% 较记录起点
          </span>
        ) : null}
        <span>历史最低 {formatHistoryValue(summary.lowest, unit)}</span>
        {summary.isLowest ? <span className="history__best">当前为历史最低</span> : null}
        <span className="history__unit">{unit === 'per_1k_tokens' ? '元 / 千 tokens' : '元 / 百万 tokens'}</span>
      </div>

      {tableView ? (
        <table className="detail-table history__table">
          <thead>
            <tr>
              <th>日期</th>
              <th>输入</th>
              <th>输出</th>
              <th>综合价</th>
              <th>备注</th>
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((point) => (
              <tr key={point.d}>
                <td>{point.d}</td>
                <td>{formatHistoryValue(point.in, unit)}</td>
                <td>{formatHistoryValue(point.out, unit)}</td>
                <td>{formatHistoryValue(valueOf(point, 'blended'), unit)}</td>
                <td>{point.event === 'tiers' ? '分档调整' : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : geometry ? (
        <div className="history__chart">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
            role="img"
            aria-label={`${METRIC_LABEL[metric]}历史走势，从 ${points[0].d} 到 ${points[points.length - 1].d}`}
            onMouseLeave={() => setHover(null)}
            onMouseMove={(event) => {
              if (points.length < 2 || !svgRef.current) return;
              const rect = svgRef.current.getBoundingClientRect();
              const x = ((event.clientX - rect.left) / rect.width) * VB_WIDTH;
              const index = Math.round((x - PAD.left) / geometry.step);
              setHover(Math.max(0, Math.min(points.length - 1, index)));
            }}
          >
            <line
              x1={PAD.left}
              x2={VB_WIDTH - PAD.right}
              y1={PAD.top + (VB_HEIGHT - PAD.top - PAD.bottom) / 2}
              y2={PAD.top + (VB_HEIGHT - PAD.top - PAD.bottom) / 2}
              className="history__grid"
            />
            <path d={geometry.area} className="history__area" />
            <path d={geometry.line} className="history__line" />
            {geometry.lowestIndex >= 0 && geometry.lowestIndex !== points.length - 1 ? (
              <circle
                cx={geometry.coords[geometry.lowestIndex].x}
                cy={geometry.coords[geometry.lowestIndex].y}
                r={3.5}
                className="history__low"
              />
            ) : null}
            {geometry.coords.map((coord, index) => (
              <circle
                key={points[index].d}
                cx={coord.x}
                cy={coord.y}
                r={index === points.length - 1 ? 4 : 2}
                className={
                  index === points.length - 1
                    ? 'history__current'
                    : points[index].event === 'tiers'
                      ? 'history__event'
                      : 'history__dot'
                }
              />
            ))}
            <text x={PAD.left} y={VB_HEIGHT - 6} className="history__axis">
              {points[0].d}
            </text>
            <text x={VB_WIDTH - PAD.right} y={VB_HEIGHT - 6} textAnchor="end" className="history__axis">
              {points[points.length - 1].d}
            </text>
          </svg>
          {hovered && hover !== null && geometry ? (
            <div
              className="history__tip"
              style={{ left: `${(geometry.coords[hover].x / VB_WIDTH) * 100}%` }}
              role="status"
            >
              <strong>{hovered.d}</strong>
              <span>{pointLabel(hovered, metric)}</span>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="history__foot">
        <button
          type="button"
          className="history__table-toggle"
          aria-pressed={tableView}
          onClick={() => setTableView((prev) => !prev)}
        >
          {tableView ? '切换为图表' : '切换为表格'}
        </button>
        <span>只在价格变化时记录一个点 · 综合价按输入 3 : 输出 1 加权 · 估算</span>
      </div>
    </div>
  );
}
