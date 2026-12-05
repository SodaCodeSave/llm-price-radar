import { BrandIcon } from './BrandIcon';
import { Icon } from './Icons';
import { formatContext, formatPrice, fromPerMillion } from '../lib/pricing';
import type { AAMetric, DisplayUnit, ModelGroup, SortKey } from '../types';

interface ModelTableProps {
  groups: ModelGroup[];
  unit: DisplayUnit;
  metrics: Map<string, AAMetric>;
  compareIds: string[];
  sort: SortKey;
  onSort: (sort: SortKey) => void;
  onOpen: (group: ModelGroup) => void;
  onToggleCompare: (group: ModelGroup) => void;
}

interface SortableHeadProps {
  label: string;
  sortKey: SortKey;
  current: SortKey;
  onSort: (sort: SortKey) => void;
  align?: 'right';
}

/** 可排序表头：点击切换排序，方向由全局排序规则决定 */
function SortableHead({ label, sortKey, current, onSort, align }: SortableHeadProps) {
  const active = current === sortKey;
  return (
    <th
      scope="col"
      aria-sort={active ? 'ascending' : 'none'}
      className={align === 'right' ? 'is-num' : undefined}
    >
      <button type="button" className={`mtable__sort${active ? ' is-active' : ''}`} onClick={() => onSort(sortKey)}>
        {label}
        <Icon name={active ? 'check' : 'sort'} size={11} className="ic--sm" />
      </button>
    </th>
  );
}

/** 表格视图：信息密度更高，适合快速扫价格 */
export function ModelTable({
  groups,
  unit,
  metrics,
  compareIds,
  sort,
  onSort,
  onOpen,
  onToggleCompare,
}: ModelTableProps) {
  const unitShort = unit === 'per_1k_tokens' ? '元/K' : '元/M';
  const price = (value: number | null) => (value === null ? '—' : formatPrice(fromPerMillion(value, unit)));

  return (
    <div className="mtable-wrap">
      <table className="mtable">
        <thead>
          <tr>
            <th scope="col" className="mtable__model-col">
              模型
            </th>
            <th scope="col">平台</th>
            <SortableHead label={`输入 ${unitShort}`} sortKey="input" current={sort} onSort={onSort} />
            <SortableHead label={`输出 ${unitShort}`} sortKey="output" current={sort} onSort={onSort} />
            <th scope="col" className="is-num">
              缓存 {unitShort}
            </th>
            <SortableHead label="上下文" sortKey="context" current={sort} onSort={onSort} />
            <SortableHead label="参数" sortKey="params" current={sort} onSort={onSort} />
            <SortableHead label="AA 智能" sortKey="value" current={sort} onSort={onSort} />
            <th scope="col" className="is-num">
              平台数
            </th>
            <SortableHead label="更新" sortKey="updated" current={sort} onSort={onSort} />
            <th scope="col" className="mtable__cmp-col">
              对比
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => {
            const model = group.display;
            const metric = metrics.get(group.primary.id);
            const inCompare = compareIds.includes(group.primary.id);
            return (
              <tr key={group.key} className="mtable__row">
                <td className="mtable__model-col">
                  <button type="button" className="mtable__name" onClick={() => onOpen(group)}>
                    <BrandIcon
                      name={group.label}
                      icon={model.iconBrand}
                      vendorIcon={model.vendor.icon}
                      vendorName={model.vendor.name}
                      size={22}
                      fallbackColor={model.vendor.color}
                      fallbackLabel={model.vendor.shortName}
                    />
                    <span>
                      <span className="mtable__label">
                        <span className="mtable__label-text">{group.label}</span>
                        {model.free ? <span className="tag tag--free">免费</span> : null}
                        {model.tiers?.length ? <span className="tag tag--warn">{model.tiers.length + 1} 档</span> : null}
                      </span>
                      <span className="mtable__id">{model.modelId}</span>
                    </span>
                  </button>
                </td>
                <td>
                  <span className="mtable__vendor">
                    {model.vendor.name}
                    {group.vendorCount > 1 ? ` 等 ${group.vendorCount} 家` : ''}
                  </span>
                </td>
                <td className="is-num">{model.free ? '免费' : price(model.inputPerM)}</td>
                <td className="is-num">{model.free ? '免费' : price(model.outputPerM)}</td>
                <td className="is-num">{model.cachedPerM ? price(model.cachedPerM) : '—'}</td>
                <td className="is-num">{model.contextLength ? formatContext(model.contextLength) : '—'}</td>
                <td className="is-num">{model.aiMeta?.params?.totalB ? `${model.aiMeta.params.totalB}B` : '—'}</td>
                <td className="is-num">
                  {metric?.entry.intelligenceIndex !== null && metric ? (
                    <span className="mtable__aa">
                      {metric.entry.intelligenceIndex.toFixed(1)}
                      {metric.valueRank ? <small>性价比 #{metric.valueRank}</small> : null}
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="is-num">{group.vendorCount}</td>
                <td className="is-num">{model.updatedAt}</td>
                <td className="mtable__cmp-col">
                  <button
                    type="button"
                    className={`card__cmp${inCompare ? ' card__cmp--on' : ''}`}
                    aria-pressed={inCompare}
                    aria-label={`${inCompare ? '移出对比清单' : '加入对比清单'}：${group.label}`}
                    onClick={() => onToggleCompare(group)}
                  >
                    <Icon name={inCompare ? 'check' : 'plus'} size={13} className="ic--sm" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
