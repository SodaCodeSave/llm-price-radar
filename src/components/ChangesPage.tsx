import { useMemo, useState } from 'react';
import { Icon } from './Icons';
import {
  CHANGE_PERIODS,
  LATEST_CHANGES,
  formatPct,
  periodSummary,
} from '../lib/changes';
import { formatPrice, toPerMillion } from '../lib/pricing';
import { TextButton } from '../ui/controls';
import type { PriceUnit } from '../types';

interface ChangesPageProps {
  onOpenModel: (name: string) => void;
}

const PAGE_SIZE = 6;

/** 调价动态：按抓取期次列出各平台的价格变动 */
export function ChangesPage({ onOpenModel }: ChangesPageProps) {
  const [expanded, setExpanded] = useState<string[]>([]);

  const totals = useMemo(() => {
    const models = new Set<string>();
    let count = 0;
    for (const period of CHANGE_PERIODS) {
      count += period.items.length;
      for (const item of period.items) models.add(item.modelId);
    }
    return { count, models: models.size };
  }, []);

  if (!CHANGE_PERIODS.length) {
    return (
      <div>
        <div className="page-head">
          <p>
            这里记录各平台每次抓取之间的价格变动，用来回答「这个模型最近是涨了还是降了」。
            数据每周抓取一次，最多保留最近 12 期。
          </p>
        </div>
        <div className="empty">
          <div className="empty__art">
            <Icon name="pricing" size={36} />
          </div>
          <h3>还没有调价记录</h3>
          <p>
            调价历史从下一次抓取开始累积：站点会把新价格和上一版逐条比对，自动抽取出涨跌。
            现在看到的仍是首期基准价。
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-head">
        <p>
          各平台每次抓取之间的价格变动。涨跌按同一条价格字段计算，涨为红、降为绿；
          最多保留最近 12 期，可订阅 <a href="./rss.xml">RSS</a> 跟进。
        </p>
      </div>

      <div className="stats stats--strip">
        <div className="stat">
          <div className="stat__label">
            <Icon name="pricing" size={12} className="ic--sm" />
            累计变动
          </div>
          <div className="stat__value">
            {totals.count}
            <small>条</small>
          </div>
          <div className="stat__sub">最近 {CHANGE_PERIODS.length} 期</div>
        </div>
        <div className="stat">
          <div className="stat__label">
            <Icon name="database" size={12} className="ic--sm" />
            涉及模型
          </div>
          <div className="stat__value">
            {totals.models}
            <small>款</small>
          </div>
          <div className="stat__sub">同款只计一次</div>
        </div>
        <div className="stat">
          <div className="stat__label">
            <Icon name="cloud" size={12} className="ic--sm" />
            最新一期
          </div>
          <div className="stat__value stat__value--date">{CHANGE_PERIODS[0].date}</div>
          <div className="stat__sub">{CHANGE_PERIODS[0].total} 条调价</div>
        </div>
        <div className="stat">
          <div className="stat__label">
            <Icon name="refresh" size={12} className="ic--sm" />
            抓取频率
          </div>
          <div className="stat__value">
            每周
            <small>一次</small>
          </div>
          <div className="stat__sub">周一 03:00 自动执行</div>
        </div>
      </div>

      <div className="changes">
        {CHANGE_PERIODS.map((period) => {
          const summary = periodSummary(period);
          const isOpen = expanded.includes(period.date);
          const items = isOpen ? period.items : period.items.slice(0, PAGE_SIZE);
          return (
            <section className="changes__period" key={period.date}>
              <header className="changes__head">
                <div className="changes__date">
                  <strong>{period.date}</strong>
                  {period.from ? <span>对比 {period.from}</span> : null}
                </div>
                <div className="changes__summary">
                  {summary.up ? <span className="changes__badge changes__badge--up">涨 {summary.up}</span> : null}
                  {summary.down ? <span className="changes__badge changes__badge--down">降 {summary.down}</span> : null}
                  {summary.billing ? <span className="changes__badge">开始计费 {summary.billing}</span> : null}
                  {!summary.up && !summary.down && !summary.billing ? <span className="changes__badge">无变化</span> : null}
                </div>
              </header>

              <table className="detail-table changes__table">
                <thead>
                  <tr>
                    <th>模型</th>
                    <th>字段</th>
                    <th>变动</th>
                    <th>幅度</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const up = item.pct > 0;
                    return (
                      <tr key={`${item.modelId}-${item.field}`}>
                        <td>
                          <button
                            type="button"
                            className="changes__model"
                            onClick={() => onOpenModel(item.name)}
                            title="在价格速查里查看该模型"
                          >
                            {item.name}
                            <span className="changes__vendor">{item.vendorName}</span>
                          </button>
                        </td>
                        <td>{item.field}</td>
                        <td>
                          <span className="changes__prices">
                            {formatPrice(toPerMillion(item.from, item.unit as PriceUnit))}
                            <Icon name="chevron-right" size={11} className="ic--sm" />
                            {formatPrice(toPerMillion(item.to, item.unit as PriceUnit))}
                          </span>
                        </td>
                        <td className={item.kind === 'billing' ? 'changes__pct' : up ? 'changes__pct changes__pct--up' : 'changes__pct changes__pct--down'}>
                          {item.kind === 'billing' ? '开始计费' : `${up ? '↑' : '↓'} ${formatPct(item.pct)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {period.items.length > PAGE_SIZE ? (
                <div className="changes__more">
                  <TextButton
                    onClick={() =>
                      setExpanded((prev) =>
                        isOpen ? prev.filter((date) => date !== period.date) : [...prev, period.date],
                      )
                    }
                  >
                    {isOpen ? '收起' : `展开全部 ${period.items.length} 条`}
                  </TextButton>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** 卡片角标用：取该模型最近一次的变动 */
export function changeOf(modelId: string) {
  return LATEST_CHANGES.get(modelId) ?? null;
}
