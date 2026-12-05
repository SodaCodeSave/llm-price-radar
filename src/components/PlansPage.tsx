import { useMemo, useRef, useState } from 'react';
import { BrandIcon } from './BrandIcon';
import { Icon } from './Icons';
import { FilterChip, TextButton } from '../ui/md';
import { createWheelWirer } from '../lib/scroll';
import { formatDateTime } from '../lib/pricing';
import type { PlanDataset, PlanEntry } from '../types';
import planData from '../data/plans.json';

const dataset = planData as PlanDataset;

/** 免费档不进对比：没有价格就无法衡量单位成本，页面上只保留付费档 */
const PAID_PLANS = dataset.plans.filter((plan) => plan.monthly > 0);

type Currency = PlanEntry['currency'];
type SortKey = 'price' | 'vendor';

const CURRENCY_LABEL: Record<Currency, string> = { CNY: '人民币', USD: '美元' };

/** 字母兜底时的品牌色 */
const VENDOR_COLOR: Record<string, string> = {
  zhipu: '#1F7A8C',
  kimi: '#111111',
  minimax: '#E8452C',
  opencode: '#111111',
  commandcode: '#1F2937',
  opendesign: '#6D5BD0',
};

const symbolOf = (currency: Currency) => (currency === 'CNY' ? '¥' : '$');

/** 没有官方 Logo 时用驼峰首字母做兜底标识 */
function initials(name: string): string {
  const caps = name.match(/[A-Z]/g);
  if (caps && caps.length >= 2) return caps.slice(0, 2).join('');
  return name.slice(0, 2).toUpperCase();
}

/** 金额格式化：千分位 + 最多两位小数（1299 → ¥1,299，1082.5 → ¥1,082.5） */
function money(value: number, currency: Currency): string {
  const rounded = Math.round(value * 100) / 100;
  return `${symbolOf(currency)}${rounded.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

/** 年付折算月价，没有年付时返回 null */
function yearlyMonthlyOf(plan: PlanEntry): number | null {
  if (plan.yearlyMonthly !== undefined) return plan.yearlyMonthly;
  return null;
}

function planKey(plan: PlanEntry): string {
  return plan.id;
}

export function PlansPage() {
  const [vendorFilter, setVendorFilter] = useState<string[]>([]);
  const [currency, setCurrency] = useState<Currency | 'all'>('all');
  const [sort, setSort] = useState<SortKey>('price');
  const [selected, setSelected] = useState<string[]>([]);
  const wirer = useRef(createWheelWirer());
  const wireWheel = wirer.current;

  const vendors = useMemo(() => {
    const map = new Map<string, { id: string; name: string; icon?: string; count: number }>();
    for (const plan of PAID_PLANS) {
      const current = map.get(plan.vendorId);
      if (current) current.count += 1;
      else map.set(plan.vendorId, { id: plan.vendorId, name: plan.vendorName, icon: plan.icon, count: 1 });
    }
    return [...map.values()];
  }, []);

  const list = useMemo(() => {
    const filtered = PAID_PLANS.filter((plan) => {
      if (vendorFilter.length && !vendorFilter.includes(plan.vendorId)) return false;
      if (currency !== 'all' && plan.currency !== currency) return false;
      return true;
    });
    const sorted = [...filtered];
    if (sort === 'price') {
      // 不同币种不混排：先按币种分组，再各自按价格升序
      sorted.sort((a, b) => {
        if (a.currency !== b.currency) return a.currency === 'CNY' ? -1 : 1;
        if (a.monthly !== b.monthly) return a.monthly - b.monthly;
        return a.plan.localeCompare(b.plan);
      });
    } else {
      sorted.sort((a, b) => a.vendorName.localeCompare(b.vendorName) || a.monthly - b.monthly);
    }
    return sorted;
  }, [vendorFilter, currency, sort]);

  const selectedPlans = useMemo(
    () => selected.map((id) => PAID_PLANS.find((plan) => plan.id === id)).filter((plan): plan is PlanEntry => Boolean(plan)),
    [selected],
  );

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const resetAll = () => {
    setVendorFilter([]);
    setCurrency('all');
  };

  return (
    <div className="plans">
      <div className="page-head">
        <p>
          同一份需求的月费横评：只对比<strong>价格与权益</strong>，暂不做额度等价换算。美元套餐按原币展示，不折算人民币。
          数据核对于 {formatDateTime(dataset.generatedAt).slice(0, 10)}，共 {PAID_PLANS.length} 个付费档位 / {vendors.length} 家；免费档不纳入对比。
        </p>
      </div>

      <div className="filter-row" aria-label="币种筛选" ref={wireWheel}>
        <FilterChip label={`全部 ${PAID_PLANS.length}`} selected={currency === 'all' && vendorFilter.length === 0} onClick={resetAll} />
        <FilterChip label="人民币" selected={currency === 'CNY'} onClick={() => setCurrency(currency === 'CNY' ? 'all' : 'CNY')} />
        <FilterChip label="美元" selected={currency === 'USD'} onClick={() => setCurrency(currency === 'USD' ? 'all' : 'USD')} />
        <span className="filter-divider" />
        {vendors.map((vendor) => (
          <FilterChip
            key={vendor.id}
            label={`${vendor.name.split(' ')[0]} ${vendor.count}`}
            selected={vendorFilter.includes(vendor.id)}
            onClick={() =>
              setVendorFilter((prev) =>
                prev.includes(vendor.id) ? prev.filter((item) => item !== vendor.id) : [...prev, vendor.id],
              )
            }
          >
            <span slot="icon" className="chip-brand">
              <BrandIcon
                icon={vendor.icon}
                name={vendor.name}
                vendorIcon={vendor.icon}
                vendorName={vendor.name}
                size={18}
                fallbackColor={VENDOR_COLOR[vendor.id] ?? '#6750A4'}
                fallbackLabel={initials(vendor.name)}
              />
            </span>
          </FilterChip>
        ))}
      </div>

      <div className="result-bar">
        <span className="result-bar__count">共 {list.length} 个档位</span>
        {vendorFilter.length || currency !== 'all' ? <TextButton onClick={resetAll}>重置筛选</TextButton> : null}
        <span className="result-bar__spacer" />
        <div className="sort-control">
          <Icon name="sort" size={16} className="ic--sm" />
          <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)} aria-label="排序方式">
            <option value="price">月付价格从低到高</option>
            <option value="vendor">按厂商分组</option>
          </select>
          <Icon name="chevron-down" size={16} className="ic--sm" />
        </div>
      </div>

      {selectedPlans.length > 1 ? (
        <section className="plan-cmp" aria-label="套餐对比">
          <div className="plan-cmp__head">
            <div className="section-label" style={{ margin: 0 }}>
              <Icon name="sort" size={16} className="ic--sm" />
              对比 {selectedPlans.length} 个档位
            </div>
            <span className="plan-cmp__hint">左右滑动看全部</span>
            <TextButton onClick={() => setSelected([])}>清空</TextButton>
          </div>
          <div className="plan-cmp__scroll" ref={wireWheel}>
            <table className="plan-table">
              <tbody>
                <tr>
                  <th scope="row">套餐</th>
                  {selectedPlans.map((plan) => (
                    <td key={plan.id}>
                      <span className="plan-cell__title">{plan.vendorName.split(' ')[0]} {plan.plan}</span>
                      {plan.audience ? <span className="plan-cell__sub">{plan.audience}</span> : null}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">月付</th>
                  {selectedPlans.map((plan) => (
                    <td key={plan.id} className="plan-cell__price">
                      {money(plan.monthly, plan.currency)}
                      <small>/月{plan.perSeat ? '/人' : ''}</small>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">年付折算</th>
                  {selectedPlans.map((plan) => {
                    const yearly = yearlyMonthlyOf(plan);
                    return (
                      <td key={plan.id}>
                        {yearly === null ? '—' : `${money(yearly, plan.currency)}/月`}
                        {plan.yearlyTotal ? <span className="plan-cell__sub">全年 {money(plan.yearlyTotal, plan.currency)}</span> : null}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th scope="row">权益</th>
                  {selectedPlans.map((plan) => (
                    <td key={plan.id}>
                      <ul className="plan-cell__list">
                        {plan.benefits.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">可用模型</th>
                  {selectedPlans.map((plan) => (
                    <td key={plan.id}>
                      <div className="plan-cell__models">
                        {plan.models.map((model) => (
                          <span key={model} className="tag tag--accent">
                            {model}
                          </span>
                        ))}
                        {plan.modelCount && plan.modelCount > plan.models.length ? (
                          <span className="tag">+{plan.modelCount - plan.models.length}</span>
                        ) : null}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">支持工具</th>
                  {selectedPlans.map((plan) => (
                    <td key={plan.id}>{(plan.tools ?? []).join(' · ') || '—'}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <div className="plan-grid">
        {list.map((plan) => {
          const active = selected.includes(planKey(plan));
          const yearly = yearlyMonthlyOf(plan);
          return (
            <article key={plan.id} className={`plan-card ${active ? 'plan-card--active' : ''}`}>
              <header className="plan-card__head">
                <BrandIcon
                  icon={plan.icon}
                  name={plan.vendorName}
                  vendorIcon={plan.icon}
                  vendorName={plan.vendorName}
                  size={28}
                  fallbackColor={VENDOR_COLOR[plan.vendorId] ?? '#6750A4'}
                  fallbackLabel={initials(plan.vendorName)}
                />
                <div className="plan-card__vendor">
                  <span>{plan.vendorName}</span>
                  {plan.badge ? <span className="tag tag--accent">{plan.badge}</span> : null}
                </div>
                <span className={`tag tag--currency tag--${plan.currency.toLowerCase()}`}>{CURRENCY_LABEL[plan.currency]}</span>
              </header>

              <div className="plan-card__title">
                <h3>{plan.plan}</h3>
                {plan.audience ? <span>{plan.audience}</span> : null}
              </div>

              <div className="plan-card__price">
                <span className="plan-card__amount">{money(plan.monthly, plan.currency)}</span>
                <span className="plan-card__unit">/ 月{plan.perSeat ? ' / 人' : ''}</span>
                {yearly !== null ? (
                  <span className="plan-card__yearly">年付折合 {money(yearly, plan.currency)}/月</span>
                ) : null}
              </div>

              <ul className="plan-card__benefits">
                {plan.benefits.map((item) => (
                  <li key={item}>
                    <Icon name="check" size={12} className="ic--sm" />
                    {item}
                  </li>
                ))}
              </ul>

              <div className="plan-card__models">
                <div className="plan-card__label">
                  可用模型
                  {plan.modelCount ? <span>共 {plan.modelCount} 款</span> : null}
                </div>
                <div className="plan-card__tags">
                  {plan.models.slice(0, 6).map((model) => (
                    <span key={model} className="tag tag--accent">
                      {model}
                    </span>
                  ))}
                  {plan.modelCount && plan.modelCount > Math.min(6, plan.models.length) ? (
                    <span className="tag">+{plan.modelCount - Math.min(6, plan.models.length)}</span>
                  ) : null}
                </div>
              </div>

              {plan.note ? <p className="plan-card__note">{plan.note}</p> : null}

              <footer className="plan-card__foot">
                <a href={plan.sourceUrl} target="_blank" rel="noreferrer noopener">
                  <Icon name="external" size={11} className="ic--sm" />
                  {plan.updatedAt}
                </a>
                <span className="spacer" />
                <button
                  type="button"
                  className={`plan-card__pick ${active ? 'is-on' : ''}`}
                  onClick={() => toggleSelected(planKey(plan))}
                  aria-pressed={active}
                >
                  <Icon name={active ? 'check' : 'sort'} size={12} className="ic--sm" />
                  {active ? '已加入对比' : '加入对比'}
                </button>
              </footer>
            </article>
          );
        })}
      </div>

      <p className="plans__foot">
        说明：额度类数字（prompts / 积分 / 美元额度）口径各家不同，本页只做原文陈述，不做等价换算；「年付折算」为官方年付总价除以 12。
      </p>
    </div>
  );
}
