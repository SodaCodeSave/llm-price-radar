import { ChipBrand } from './ChipBrand';
import { Icon } from './Icons';
import { FilterChip, FilledButton, TextButton } from '../ui/controls';
import {
  ABILITY_BANDS,
  PRICE_BANDS,
  SIZE_BANDS,
  TAG_GROUPS,
  activeFilterCount,
  toggleValue,
  type FilterSelection,
} from '../lib/filters';
import type { ModelCategory, Vendor } from '../types';

interface FilterSidebarProps {
  vendorGroups: { official: Vendor[]; platform: Vendor[] };
  vendorStats: Map<string, number>;
  families: { main: [string, number][]; other: [string, number][]; otherCount: number };
  filters: FilterSelection;
  /** 命中旧版本规则的条目数，用于版本分组说明 */
  staleCount: number;
  /** 当前匹配结果数，移动端底部展示 */
  resultCount: number;
  onChange: (patch: Partial<FilterSelection>) => void;
  onReset: () => void;
  open: boolean;
  onToggle: () => void;
  /** 是否展示能力下限分组，仅价格页启用 */
  showAbility?: boolean;
  /** 同款合并开关，仅价格页传入 */
  mergeSame?: boolean;
  onToggleMerge?: () => void;
  /** 关注清单数量与「只看关注」状态，仅价格页传入 */
  watchCount?: number;
  watchOnly?: boolean;
  onToggleWatchOnly?: () => void;
}

const CATEGORIES: { value: ModelCategory | 'all'; label: string }[] = [
  { value: 'all', label: '全部类型' },
  { value: 'chat', label: '对话' },
  { value: 'reasoning', label: '推理' },
  { value: 'multimodal', label: '多模态' },
  { value: 'code', label: '代码' },
  { value: 'vision', label: '视觉' },
];

/** 价格页与成本沙盘共用的筛选侧栏 */
export function FilterSidebar({
  vendorGroups,
  vendorStats,
  families,
  filters,
  staleCount,
  resultCount,
  onChange,
  onReset,
  open,
  onToggle,
  showAbility,
  mergeSame,
  onToggleMerge,
  watchCount = 0,
  watchOnly = false,
  onToggleWatchOnly,
}: FilterSidebarProps) {
  const { official, platform } = vendorGroups;
  const { main: mainFamilies, other: otherFamilies, otherCount: otherFamilyCount } = families;
  const count = activeFilterCount(filters);

  const toggleFamily = (family: string) => {
    onChange({ familyFilter: toggleValue(filters.familyFilter, family) });
  };

  const toggleOtherFamilies = () => {
    const list = otherFamilies.map(([family]) => family);
    const allSelected = list.every((family) => filters.familyFilter.includes(family));
    onChange({
      familyFilter: allSelected
        ? filters.familyFilter.filter((family) => !list.includes(family))
        : [...new Set([...filters.familyFilter, ...list])],
    });
  };

  const clearVendorGroup = (group: Vendor[]) => {
    const ids = group.map((vendor) => vendor.id);
    onChange({ vendorFilter: filters.vendorFilter.filter((id) => !ids.includes(id)) });
  };

  const vendorSection = (title: string, list: Vendor[], label: string) => (
    <section className="filter-group" aria-label={label}>
      <h3 className="filter-group__title">
        {title}
        <small>{list.length} 家 · 多选</small>
      </h3>
      <div className="filter-group__chips">
        <FilterChip
          label="全部"
          selected={list.every((vendor) => !filters.vendorFilter.includes(vendor.id))}
          onClick={() => clearVendorGroup(list)}
        />
        {list.map((vendor) => (
          <FilterChip
            key={vendor.id}
            label={`${vendor.name.split(' ')[0]} ${vendorStats.get(vendor.id) ?? 0}`}
            selected={filters.vendorFilter.includes(vendor.id)}
            onClick={() => onChange({ vendorFilter: toggleValue(filters.vendorFilter, vendor.id) })}
          >
            <ChipBrand
              slot="icon"
              icon={vendor.icon}
              vendorIcon={vendor.icon}
              vendorName={vendor.name}
              name={vendor.name}
              fallbackColor={vendor.color}
              fallbackLabel={vendor.shortName}
            />
            <ChipBrand
              slot="selected-icon"
              icon={vendor.icon}
              vendorIcon={vendor.icon}
              vendorName={vendor.name}
              name={vendor.name}
              fallbackColor={vendor.color}
              fallbackLabel={vendor.shortName}
            />
          </FilterChip>
        ))}
      </div>
    </section>
  );

  return (
    <aside className={`filter-sidebar${open ? ' filter-sidebar--open' : ''}`} aria-label="筛选器">
      <button
        type="button"
        className="filter-sidebar__mobile-toggle"
        onClick={onToggle}
        aria-expanded={open}
      >
        <Icon name="tune" size={18} className="ic--18" />
        <span>筛选器</span>
        {count ? <span className="filter-sidebar__count">{count}</span> : null}
        <span className="filter-sidebar__spacer" />
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size={18} className="ic--18" />
      </button>

      <div className="filter-sidebar__inner">
        <div className="filter-sidebar__head">
          <Icon name="tune" size={18} className="ic--18" />
          <strong>筛选器</strong>
          <span className="filter-sidebar__spacer" />
          {count ? <TextButton onClick={onReset}>重置</TextButton> : null}
        </div>

        {onToggleWatchOnly ? (
          <section className="filter-group" aria-label="关注筛选">
            <h3 className="filter-group__title">
              关注
              <small>星标模型</small>
            </h3>
            <div className="filter-group__chips">
              <FilterChip label="全部" selected={!watchOnly} onClick={() => watchOnly && onToggleWatchOnly()} />
              <FilterChip
                label={`只看关注 ${watchCount}`}
                selected={watchOnly}
                onClick={onToggleWatchOnly}
              />
            </div>
          </section>
        ) : null}

        <section className="filter-group" aria-label="模型类型">
          <h3 className="filter-group__title">类型</h3>
          <div className="filter-group__chips">
            {CATEGORIES.map((item) => (
              <FilterChip
                key={item.value}
                label={item.label}
                selected={filters.category === item.value}
                onClick={() => onChange({ category: item.value })}
              />
            ))}
          </div>
        </section>

        <section className="filter-group" aria-label="模型厂家筛选">
          <h3 className="filter-group__title">
            模型厂家
            <small>按模型名识别系列 · 多选</small>
          </h3>
          <div className="filter-group__chips">
            <FilterChip
              label="全部"
              selected={filters.familyFilter.length === 0}
              onClick={() => onChange({ familyFilter: [] })}
            />
            {mainFamilies.map(([family, familyCount]) => (
              <FilterChip
                key={family}
                label={`${family} ${familyCount}`}
                selected={filters.familyFilter.includes(family)}
                onClick={() => toggleFamily(family)}
              >
                <ChipBrand slot="icon" icon={family} name={family} fallbackLabel={family.slice(0, 2)} />
                <ChipBrand slot="selected-icon" icon={family} name={family} fallbackLabel={family.slice(0, 2)} />
              </FilterChip>
            ))}
            {otherFamilies.length ? (
              <FilterChip
                label={`其他 ${otherFamilyCount}`}
                selected={otherFamilies.every(([family]) => filters.familyFilter.includes(family))}
                onClick={toggleOtherFamilies}
              />
            ) : null}
          </div>
        </section>

        {vendorSection('官方直营', official, '官方直营筛选')}
        {vendorSection('聚合平台', platform, '聚合平台筛选')}

        <section className="filter-group" aria-label="输入单价区间">
          <h3 className="filter-group__title">
            输入单价
            <small>元 / 百万 tokens</small>
          </h3>
          <div className="filter-group__chips">
            {PRICE_BANDS.map((band) => (
              <FilterChip
                key={band.value}
                label={band.label}
                selected={filters.priceBands.includes(band.value)}
                onClick={() => onChange({ priceBands: toggleValue(filters.priceBands, band.value) })}
              />
            ))}
          </div>
        </section>

        <section className="filter-group" aria-label="参数规模筛选">
          <h3 className="filter-group__title">
            参数规模
            <small>单位 B · 多选</small>
          </h3>
          <div className="filter-group__chips">
            {SIZE_BANDS.map((band) => (
              <FilterChip
                key={band.value}
                label={band.label}
                selected={filters.sizeBands.includes(band.value)}
                onClick={() => onChange({ sizeBands: toggleValue(filters.sizeBands, band.value) })}
              />
            ))}
          </div>
        </section>

        {showAbility ? (
          <section className="filter-group" aria-label="能力下限">
            <h3 className="filter-group__title">
              能力下限
              <small>先过滤达标模型，再按当前排序</small>
            </h3>
            <div className="filter-group__chips">
              <FilterChip
                label="不限"
                selected={!filters.minAa}
                onClick={() => onChange({ minAa: null })}
              />
              {ABILITY_BANDS.map((band) => (
                <FilterChip
                  key={band.value}
                  label={band.label}
                  selected={filters.minAa === band.value}
                  onClick={() => onChange({ minAa: band.value })}
                />
              ))}
            </div>
          </section>
        ) : null}

        <section className="filter-group" aria-label="标签与特性">
          <h3 className="filter-group__title">
            标签与特性
            <small>多选</small>
          </h3>
          <div className="filter-group__chips">
            {TAG_GROUPS.map((tag) => (
              <FilterChip
                key={tag.value}
                label={tag.label}
                selected={filters.tagFilter.includes(tag.value)}
                onClick={() => onChange({ tagFilter: toggleValue(filters.tagFilter, tag.value) })}
              />
            ))}
          </div>
        </section>

        <section className="filter-group" aria-label="版本筛选">
          <h3 className="filter-group__title">
            版本
            <small>同系列只保留最新与上一版</small>
          </h3>
          <div className="filter-group__chips">
            <FilterChip
              label={
                <>
                  隐藏旧版本{staleCount ? ` ${staleCount}` : ''}
                  <span className="chip__beta">测试版</span>
                </>
              }
              title="同系列只保留最新与上一个版本，判定规则仍在验证"
              selected={filters.hideStale}
              onClick={() => onChange({ hideStale: !filters.hideStale })}
            />
          </div>
        </section>

        {onToggleMerge && mergeSame !== undefined ? (
          <section className="filter-group" aria-label="其他选项">
            <h3 className="filter-group__title">其他</h3>
            <div className="filter-group__chips">
              {filters.vendorFilter.length === 0 ? (
                <FilterChip label="同款合并" selected={mergeSame} onClick={onToggleMerge} />
              ) : null}
            </div>
          </section>
        ) : null}
      </div>

      <div className="filter-sidebar__foot">
        <span className="filter-sidebar__foot-count">
          共 <strong>{resultCount}</strong> 款匹配
        </span>
        <FilledButton onClick={onToggle}>查看结果</FilledButton>
      </div>
    </aside>
  );
}
