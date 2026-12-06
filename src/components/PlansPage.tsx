import { useMemo, useRef, useState } from 'react';
import { BrandIcon } from './BrandIcon';
import { Icon } from './Icons';
import { FilterChip, IconButton, OutlinedTextField, TextButton } from '../ui/controls';
import { createWheelWirer } from '../lib/scroll';
import { formatDateTime } from '../lib/pricing';
import type { PlanDataset, PlanEntry } from '../types';
import planData from '../data/plans.json';

const dataset = planData as PlanDataset;

/** 免费档不进对比：没有价格就无法衡量单位成本 */
const PAID_PLANS = dataset.plans.filter((plan) => plan.monthly > 0);

type Currency = PlanEntry['currency'];
type SortKey = 'price' | 'vendor';

const PAYMENT_LABEL: Record<Currency, string> = { CNY: '人民币支付', USD: '美元支付' };

/** B站链接取 BV 号，其他链接取域名 */
function sourceLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (/(^|\.)bilibili\.com$/.test(host) || host === 'b23.tv') {
      const bv = parsed.pathname.match(/BV[0-9A-Za-z]{10}/)?.[0];
      if (bv) return bv;
    }
    return host;
  } catch {
    return '来源链接';
  }
}

/** 备注与评价共用的来源链接 */
function SourceLink({ url, className }: { url: string; className?: string }) {
  return (
    <a className={className} href={url} target="_blank" rel="noreferrer noopener">
      <Icon name="external" size={11} className="ic--sm" />
      {sourceLabel(url)}
    </a>
  );
}

/** 字母兜底时的品牌色 */
const VENDOR_COLOR: Record<string, string> = {
  zhipu: '#1F7A8C',
  kimi: '#111111',
  minimax: '#E8452C',
  opencode: '#111111',
  commandcode: '#1F2937',
  opendesign: '#6D5BD0',
  'aliyun-token': '#FF6A00',
  'mimo-token': '#FF6900',
  'step-plan': '#0F62FE',
  'xfyun-coding': '#0B5CFF',
};

/** 月付价格档位，按币种分别划分区间 */
const PRICE_BANDS: { value: string; label: string; currency: Currency; min: number; max: number }[] = [
  { value: 'cny-lt100', label: '¥100 以内', currency: 'CNY', min: 0, max: 100 },
  { value: 'cny-100to300', label: '¥100–300', currency: 'CNY', min: 100, max: 300 },
  { value: 'cny-300to700', label: '¥300–700', currency: 'CNY', min: 300, max: 700 },
  { value: 'cny-gt700', label: '¥700 以上', currency: 'CNY', min: 700, max: Infinity },
  { value: 'usd-lt10', label: '$10 以内', currency: 'USD', min: 0, max: 10 },
  { value: 'usd-10to50', label: '$10–50', currency: 'USD', min: 10, max: 50 },
  { value: 'usd-50to100', label: '$50–100', currency: 'USD', min: 50, max: 100 },
  { value: 'usd-gt100', label: '$100 以上', currency: 'USD', min: 100, max: Infinity },
];

/** 从模型名推断可用模型所属厂商 */
const MODEL_VENDOR_RULES: { value: string; label: string; keywords: string[] }[] = [
  { value: 'glm', label: 'GLM / 智谱', keywords: ['glm', '智谱'] },
  { value: 'kimi', label: 'Kimi', keywords: ['kimi'] },
  { value: 'deepseek', label: 'DeepSeek', keywords: ['deepseek'] },
  { value: 'minimax', label: 'MiniMax', keywords: ['minimax'] },
  { value: 'qwen', label: 'Qwen / 千问', keywords: ['qwen', '千问', '通义'] },
  { value: 'claude', label: 'Claude', keywords: ['claude', 'anthropic'] },
  { value: 'gpt', label: 'GPT / OpenAI', keywords: ['gpt', 'openai'] },
  { value: 'gemini', label: 'Gemini', keywords: ['gemini'] },
  { value: 'hunyuan', label: '腾讯混元', keywords: ['hunyuan', '混元'] },
  { value: 'step', label: '阶跃星辰', keywords: ['step', '阶跃'] },
  { value: 'other', label: '其他 / 自带模型', keywords: ['mimo', 'longcat', 'magi', 'seedream', 'seedance', '任意模型'] },
];

/** 套餐权益能力的判定规则 */
const CAPABILITIES: { value: string; label: string; test: (plan: PlanEntry) => boolean }[] = [
  { value: 'yearly', label: '年付折扣', test: (plan) => plan.yearlyMonthly !== undefined },
  { value: 'api', label: 'API 接入', test: (plan) => (plan.tools ?? []).some((tool) => /api/i.test(tool)) },
  { value: 'image', label: '图像生成', test: (plan) => /image|图像|生图|seedream/i.test(planText(plan)) },
  { value: 'video', label: '视频生成', test: (plan) => /视频|video|seedance/i.test(planText(plan)) },
  {
    value: 'team',
    label: '团队共享',
    test: (plan) => Boolean(plan.perSeat) || /团队|teams|共享/i.test(`${plan.plan} ${plan.audience ?? ''} ${plan.benefits.join(' ')}`),
  },
  { value: 'multimodal', label: '多模态', test: (plan) => /多模态|vision|视觉/i.test(planText(plan)) },
  {
    value: 'ide',
    label: '主流 IDE',
    test: (plan) => (plan.tools ?? []).some((tool) => /ide|vs code|cursor|claude code|codex|workbuddy/i.test(tool)),
  },
];

const symbolOf = (currency: Currency) => (currency === 'CNY' ? '¥' : '$');

/** 没有官方 Logo 时用驼峰首字母做兜底标识 */
function initials(name: string): string {
  const caps = name.match(/[A-Z]/g);
  if (caps && caps.length >= 2) return caps.slice(0, 2).join('');
  return name.slice(0, 2).toUpperCase();
}

/** 金额格式化：千分位 + 最多两位小数 */
function money(value: number, currency: Currency): string {
  const rounded = Math.round(value * 100) / 100;
  return `${symbolOf(currency)}${rounded.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

/** 年付折算月价，没有年付时返回 null */
function yearlyMonthlyOf(plan: PlanEntry): number | null {
  if (plan.yearlyMonthly !== undefined) return plan.yearlyMonthly;
  return null;
}

/** 展示价格：全部人民币模式下按汇率折算美元档 */
function displayPrice(plan: PlanEntry, showCny: boolean, rate: number) {
  const yearly = yearlyMonthlyOf(plan);
  if (!showCny || plan.currency === 'CNY') {
    return {
      currency: plan.currency,
      monthly: plan.monthly,
      yearlyMonthly: yearly,
      yearlyTotal: plan.yearlyTotal ?? null,
    };
  }
  return {
    currency: 'CNY' as Currency,
    monthly: plan.monthly * rate,
    yearlyMonthly: yearly === null ? null : yearly * rate,
    yearlyTotal: plan.yearlyTotal === undefined ? null : plan.yearlyTotal * rate,
  };
}

/** 套餐内可搜索的文本集合 */
function planText(plan: PlanEntry): string {
  return [...plan.models, ...plan.benefits, ...(plan.tools ?? [])].join(' ');
}

/** 切换多选筛选值 */
function toggleValue(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/** 价格档位筛选：按展示币种与展示月价落在区间内 */
function matchPriceBand(plan: PlanEntry, band: (typeof PRICE_BANDS)[number], showCny: boolean, rate: number): boolean {
  const price = displayPrice(plan, showCny, rate);
  return price.currency === band.currency && price.monthly > band.min && price.monthly <= band.max;
}

/** 模型厂商筛选：模型名命中任一关键词即算可用 */
function matchModelVendor(plan: PlanEntry, rule: (typeof MODEL_VENDOR_RULES)[number]): boolean {
  const text = plan.models.join(' ').toLowerCase();
  return rule.keywords.some((keyword) => text.includes(keyword));
}

/** 搜索模型名或套餐信息，空格分隔的关键词需全部命中 */
function matchPlanQuery(plan: PlanEntry, query: string): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const text = [plan.vendorName, plan.plan, plan.audience ?? '', ...plan.models, ...plan.benefits, ...(plan.tools ?? [])]
    .join(' ')
    .toLowerCase();
  return tokens.every((token) => text.includes(token));
}

interface PlansPageProps {
  usdCnyRate: number;
  showCny: boolean;
  onToggleShowCny: (value: boolean) => void;
  showNotes: boolean;
  onToggleShowNotes: (value: boolean) => void;
  showReviews: boolean;
  onToggleShowReviews: (value: boolean) => void;
}

export function PlansPage({
  usdCnyRate,
  showCny,
  onToggleShowCny,
  showNotes,
  onToggleShowNotes,
  showReviews,
  onToggleShowReviews,
}: PlansPageProps) {
  const [query, setQuery] = useState('');
  const [vendorFilter, setVendorFilter] = useState<string[]>([]);
  const [payment, setPayment] = useState<Currency | 'all'>('all');
  const [priceBands, setPriceBands] = useState<string[]>([]);
  const [modelVendors, setModelVendors] = useState<string[]>([]);
  const [capabilities, setCapabilities] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sort, setSort] = useState<SortKey>('price');
  const [selected, setSelected] = useState<string[]>([]);
  const searchRef = useRef<HTMLInputElement | null>(null);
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

  const modelVendorStats = useMemo(
    () =>
      MODEL_VENDOR_RULES.map((rule) => ({
        ...rule,
        count: PAID_PLANS.filter((plan) => matchModelVendor(plan, rule)).length,
      })),
    [],
  );

  const capabilityStats = useMemo(
    () =>
      CAPABILITIES.map((capability) => ({
        ...capability,
        count: PAID_PLANS.filter(capability.test).length,
      })),
    [],
  );

  const priceBandsActive = useMemo(
    () => (showCny ? PRICE_BANDS.filter((band) => band.currency === 'CNY') : PRICE_BANDS),
    [showCny],
  );

  const priceBandStats = useMemo(
    () =>
      priceBandsActive.map((band) => ({
        ...band,
        count: PAID_PLANS.filter((plan) => matchPriceBand(plan, band, showCny, usdCnyRate)).length,
      })),
    [priceBandsActive, showCny, usdCnyRate],
  );

  const currencyCounts = useMemo(
    () => ({
      CNY: PAID_PLANS.filter((plan) => plan.currency === 'CNY').length,
      USD: PAID_PLANS.filter((plan) => plan.currency === 'USD').length,
    }),
    [],
  );

  const list = useMemo(() => {
    const filtered = PAID_PLANS.filter((plan) => {
      if (vendorFilter.length && !vendorFilter.includes(plan.vendorId)) return false;
      if (payment !== 'all' && plan.currency !== payment) return false;
      if (priceBands.length && !priceBands.some((value) => {
        const band = PRICE_BANDS.find((item) => item.value === value);
        return band ? matchPriceBand(plan, band, showCny, usdCnyRate) : false;
      })) return false;
      if (modelVendors.length && !modelVendors.some((value) => {
        const rule = MODEL_VENDOR_RULES.find((item) => item.value === value);
        return rule ? matchModelVendor(plan, rule) : false;
      })) return false;
      if (capabilities.length && !capabilities.some((value) => CAPABILITIES.find((item) => item.value === value)?.test(plan))) return false;
      return matchPlanQuery(plan, query);
    });
    const sorted = [...filtered];
    if (sort === 'price') {
      // 未折算时按支付币种分组，折算后统一按人民币价格排序
      sorted.sort((a, b) => {
        const pa = displayPrice(a, showCny, usdCnyRate);
        const pb = displayPrice(b, showCny, usdCnyRate);
        if (!showCny && pa.currency !== pb.currency) return pa.currency === 'CNY' ? -1 : 1;
        if (pa.monthly !== pb.monthly) return pa.monthly - pb.monthly;
        return a.plan.localeCompare(b.plan);
      });
    } else {
      sorted.sort((a, b) => a.vendorName.localeCompare(b.vendorName) || a.monthly - b.monthly);
    }
    return sorted;
  }, [vendorFilter, payment, priceBands, modelVendors, capabilities, query, sort, showCny, usdCnyRate]);

  const selectedPlans = useMemo(
    () => selected.map((id) => PAID_PLANS.find((plan) => plan.id === id)).filter((plan): plan is PlanEntry => Boolean(plan)),
    [selected],
  );

  const hasFilter =
    Boolean(query.trim()) || vendorFilter.length > 0 || payment !== 'all' || priceBands.length > 0 || modelVendors.length > 0 || capabilities.length > 0;
  const activeFilterCount =
    vendorFilter.length + (payment === 'all' ? 0 : 1) + priceBands.length + modelVendors.length + capabilities.length + (query.trim() ? 1 : 0);

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const resetFilters = () => {
    setQuery('');
    setVendorFilter([]);
    setPayment('all');
    setPriceBands([]);
    setModelVendors([]);
    setCapabilities([]);
  };

  const changeShowCny = (value: boolean) => {
    onToggleShowCny(value);
    if (value) setPriceBands((prev) => prev.filter((item) => item.startsWith('cny-')));
  };

  return (
    <div className="plans">
      <div className="catalog-layout">
        <aside className={`filter-sidebar${filterOpen ? ' filter-sidebar--open' : ''}`} aria-label="套餐筛选器">
          <button
            type="button"
            className="filter-sidebar__mobile-toggle"
            onClick={() => setFilterOpen((prev) => !prev)}
            aria-expanded={filterOpen}
          >
            <Icon name="tune" size={18} className="ic--18" />
            <span>筛选器</span>
            {hasFilter ? <span className="filter-sidebar__count">{activeFilterCount}</span> : null}
            <span className="filter-sidebar__spacer" />
            <Icon name={filterOpen ? 'chevron-down' : 'chevron-right'} size={18} className="ic--18" />
          </button>

          <div className="filter-sidebar__inner">
            <div className="filter-sidebar__head">
              <Icon name="tune" size={18} className="ic--18" />
              <strong>筛选器</strong>
              <span className="filter-sidebar__spacer" />
              {hasFilter ? <TextButton onClick={resetFilters}>重置</TextButton> : null}
            </div>

            <section className="filter-group" aria-label="支付方式筛选">
              <h3 className="filter-group__title">
                支付方式
                <small>按官方收款币种</small>
              </h3>
              <div className="filter-group__chips">
                <FilterChip label={`全部 ${PAID_PLANS.length}`} selected={payment === 'all'} onClick={() => setPayment('all')} />
                <FilterChip
                  label={`人民币支付 ${currencyCounts.CNY}`}
                  selected={payment === 'CNY'}
                  onClick={() => setPayment(payment === 'CNY' ? 'all' : 'CNY')}
                />
                <FilterChip
                  label={`美元支付 ${currencyCounts.USD}`}
                  selected={payment === 'USD'}
                  onClick={() => setPayment(payment === 'USD' ? 'all' : 'USD')}
                />
              </div>
            </section>

            <section className="filter-group" aria-label="价格显示方式">
              <h3 className="filter-group__title">
                显示方式
                <small>汇率在设置页修改</small>
              </h3>
              <div className="filter-group__chips">
                <FilterChip label="保留原币种" selected={!showCny} onClick={() => changeShowCny(false)} />
                <FilterChip label="全部显示人民币" selected={showCny} onClick={() => changeShowCny(true)} />
              </div>
            </section>

            <section className="filter-group" aria-label="套餐厂商筛选">
              <h3 className="filter-group__title">
                套餐厂商
                <small>{vendors.length} 家 · 多选</small>
              </h3>
              <div className="filter-group__chips">
                <FilterChip label="全部" selected={vendorFilter.length === 0} onClick={() => setVendorFilter([])} />
                {vendors.map((vendor) => (
                  <FilterChip
                    key={vendor.id}
                    label={`${vendor.name.split(' ')[0]} ${vendor.count}`}
                    selected={vendorFilter.includes(vendor.id)}
                    onClick={() => setVendorFilter((prev) => toggleValue(prev, vendor.id))}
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
            </section>

            <section className="filter-group" aria-label="月付价格档位">
              <h3 className="filter-group__title">
                月付价格
                <small>{showCny ? '统一按人民币分档 · 多选' : '按支付币种分档 · 多选'}</small>
              </h3>
              <div className="filter-group__chips">
                {priceBandStats.map((band) => (
                  <FilterChip
                    key={band.value}
                    label={`${band.label} ${band.count}`}
                    selected={priceBands.includes(band.value)}
                    onClick={() => setPriceBands((prev) => toggleValue(prev, band.value))}
                  />
                ))}
              </div>
            </section>

            <section className="filter-group" aria-label="可用模型厂商筛选">
              <h3 className="filter-group__title">
                可用模型厂商
                <small>多选</small>
              </h3>
              <div className="filter-group__chips">
                {modelVendorStats.map((rule) => (
                  <FilterChip
                    key={rule.value}
                    label={`${rule.label} ${rule.count}`}
                    selected={modelVendors.includes(rule.value)}
                    onClick={() => setModelVendors((prev) => toggleValue(prev, rule.value))}
                  />
                ))}
              </div>
            </section>

            <section className="filter-group" aria-label="权益能力筛选">
              <h3 className="filter-group__title">
                权益能力
                <small>多选</small>
              </h3>
              <div className="filter-group__chips">
                {capabilityStats.map((capability) => (
                  <FilterChip
                    key={capability.value}
                    label={`${capability.label} ${capability.count}`}
                    selected={capabilities.includes(capability.value)}
                    onClick={() => setCapabilities((prev) => toggleValue(prev, capability.value))}
                  />
                ))}
              </div>
            </section>
          </div>
        </aside>

        <div className="catalog-main">
          <div className="page-head">
            <p>
              同一份需求的月费横评：只对比<strong>价格与权益</strong>，暂不做额度等价换算。
              {showCny
                ? `美元套餐按 1 美元 = ¥${usdCnyRate} 折算展示，支付方式仍按原价币种。`
                : '美元套餐按原币展示，不折算人民币。'}
              数据核对于 {formatDateTime(dataset.generatedAt).slice(0, 10)}，共 {PAID_PLANS.length} 个付费档位 / {vendors.length} 家；免费档不纳入对比。
            </p>
          </div>

          <div className="search-region">
            <OutlinedTextField
              ref={searchRef}
              className="search-field"
              value={query}
              placeholder="搜索可用模型，如 GLM / Claude / Kimi"
              onInput={(event: Event) => setQuery((event.target as HTMLInputElement).value)}
              aria-label="搜索可用模型或套餐"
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
          </div>

          <div className="result-bar">
            <span className="result-bar__count">共 {list.length} 个档位</span>
            {hasFilter ? <TextButton onClick={resetFilters}>重置筛选</TextButton> : null}
            <button
              type="button"
              className={`note-toggle${showNotes ? ' is-on' : ''}`}
              onClick={() => onToggleShowNotes(!showNotes)}
              aria-pressed={showNotes}
            >
              <Icon name="info" size={16} className="ic--sm" />
              {showNotes ? '隐藏备注' : '显示备注'}
            </button>
            <button
              type="button"
              className={`note-toggle${showReviews ? ' is-on' : ''}`}
              onClick={() => onToggleShowReviews(!showReviews)}
              aria-pressed={showReviews}
            >
              <Icon name="sparkle" size={16} className="ic--sm" />
              {showReviews ? '隐藏评价' : '显示评价'}
            </button>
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
                      {selectedPlans.map((plan) => {
                        const price = displayPrice(plan, showCny, usdCnyRate);
                        return (
                          <td key={plan.id} className="plan-cell__price">
                            {money(price.monthly, price.currency)}
                            <small>/月{plan.perSeat ? '/人' : ''}</small>
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <th scope="row">年付折算</th>
                      {selectedPlans.map((plan) => {
                        const price = displayPrice(plan, showCny, usdCnyRate);
                        return (
                          <td key={plan.id}>
                            {price.yearlyMonthly === null ? '—' : `${money(price.yearlyMonthly, price.currency)}/月`}
                            {price.yearlyTotal !== null ? (
                              <span className="plan-cell__sub">全年 {money(price.yearlyTotal, price.currency)}</span>
                            ) : null}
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
                    {showNotes ? (
                      <tr>
                        <th scope="row">备注 / 来源</th>
                        {selectedPlans.map((plan) => (
                          <td key={plan.id}>
                            <div className="plan-cell__note">{plan.note ?? '—'}</div>
                            {plan.note ? (
                              <SourceLink className="plan-cell__source" url={plan.noteSourceUrl ?? plan.sourceUrl} />
                            ) : null}
                          </td>
                        ))}
                      </tr>
                    ) : null}
                    {showReviews ? (
                      <tr>
                        <th scope="row">评价 / 来源</th>
                        {selectedPlans.map((plan) => (
                          <td key={plan.id}>
                            <div className="plan-cell__note">{plan.review ?? '—'}</div>
                            {plan.review && plan.reviewSourceUrl ? (
                              <SourceLink className="plan-cell__source" url={plan.reviewSourceUrl} />
                            ) : null}
                          </td>
                        ))}
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {list.length === 0 ? (
            <div className="empty">
              <div className="empty__art">
                <Icon name="search" size={36} />
              </div>
              <h3>没有匹配的套餐</h3>
              <p>换个模型名，或清空部分筛选再看看。</p>
              <TextButton onClick={resetFilters}>清空全部筛选</TextButton>
            </div>
          ) : (
            <div className="plan-grid">
              {list.map((plan) => {
                const active = selected.includes(plan.id);
                const price = displayPrice(plan, showCny, usdCnyRate);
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
                      <span className={`tag tag--currency tag--${plan.currency.toLowerCase()}`}>{PAYMENT_LABEL[plan.currency]}</span>
                    </header>

                    <div className="plan-card__title">
                      <h3>{plan.plan}</h3>
                      {plan.audience ? <span>{plan.audience}</span> : null}
                    </div>

                    <div className="plan-card__price">
                      <span className="plan-card__amount">{money(price.monthly, price.currency)}</span>
                      <span className="plan-card__unit">/ 月{plan.perSeat ? ' / 人' : ''}</span>
                      {price.yearlyMonthly !== null ? (
                        <span className="plan-card__yearly">年付折合 {money(price.yearlyMonthly, price.currency)}/月</span>
                      ) : null}
                      {showCny && plan.currency === 'USD' ? (
                        <span className="plan-card__converted">按 1 美元 = ¥{usdCnyRate} 折算</span>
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

                    {showNotes && plan.note ? (
                      <div className="plan-note">
                        <p className="plan-note__text">{plan.note}</p>
                        <div className="plan-note__source">
                          <span>信息来源</span>
                          <SourceLink url={plan.noteSourceUrl ?? plan.sourceUrl} />
                        </div>
                      </div>
                    ) : null}

                    {showReviews && plan.review ? (
                      <div className="plan-note plan-note--review">
                        <p className="plan-note__text">{plan.review}</p>
                        {plan.reviewSourceUrl ? (
                          <div className="plan-note__source">
                            <span>评价来源</span>
                            <SourceLink url={plan.reviewSourceUrl} />
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    <footer className="plan-card__foot">
                      <a href={plan.sourceUrl} target="_blank" rel="noreferrer noopener">
                        <Icon name="external" size={11} className="ic--sm" />
                        {plan.updatedAt}
                      </a>
                      <span className="spacer" />
                      <button
                        type="button"
                        className={`plan-card__pick ${active ? 'is-on' : ''}`}
                        onClick={() => toggleSelected(plan.id)}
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
          )}

          <p className="plans__foot">
            说明：额度类数字（prompts / 积分 / 美元额度）口径各家不同，本页只做原文陈述，不做等价换算；「年付折算」为官方年付总价除以 12。
          </p>
        </div>
      </div>
    </div>
  );
}
