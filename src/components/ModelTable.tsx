import { BrandIcon } from './BrandIcon';
import { Icon } from './Icons';
import { hasAnyScore } from '../lib/capabilities';
import { formatContext, formatPrice, fromPerMillion } from '../lib/pricing';
import type { AAMetric, CapabilityScores, DisplayUnit, ModelGroup, SortKey } from '../types';

interface ModelTableProps {
  groups: ModelGroup[];
  unit: DisplayUnit;
  metrics: Map<string, AAMetric>;
  capabilities?: Map<string, CapabilityScores>;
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
  className?: string;
}

/** 可排序表头：点击切换排序，方向由全局排序规则决定 */
function SortableHead({ label, sortKey, current, onSort, align, className }: SortableHeadProps) {
  const active = current === sortKey;
  return (
    <th
      scope="col"
      aria-sort={active ? 'ascending' : 'none'}
      className={[align === 'right' ? 'is-num' : '', className].filter(Boolean).join(' ') || undefined}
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
  capabilities,
  compareIds,
  sort,
  onSort,
  onOpen,
  onToggleCompare,
}: ModelTableProps) {
  const unitShort = unit === 'per_1k_tokens' ? '元/K' : '元/M';
  const price = (value: number | null) => (value === null ? '—' : formatPrice(fromPerMillion(value, unit)));
  const normalizeName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  /* 模型名与 model id 一致时只保留一行，避免表格里重复占位 */
  const showModelId = (group: ModelGroup, model: ModelGroup['display']) =>
    Boolean(model.modelId) &&
    normalizeName(model.modelId) !== normalizeName(group.label) &&
    normalizeName(model.modelId) !== normalizeName(model.name ?? '');

  return (
    <>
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
            <th scope="col" className="is-num mtable__col--cache">
              缓存 {unitShort}
            </th>
            <SortableHead label="上下文" sortKey="context" current={sort} onSort={onSort} />
            <SortableHead
              label="参数"
              sortKey="params"
              current={sort}
              onSort={onSort}
              className="mtable__col--params"
            />
            <SortableHead label="AA 智能" sortKey="value" current={sort} onSort={onSort} />
            <th scope="col" className="is-num mtable__col--platforms">
              平台数
            </th>
            <SortableHead
              label="更新"
              sortKey="updated"
              current={sort}
              onSort={onSort}
              align="right"
              className="mtable__col--updated"
            />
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
                      {showModelId(group, model) ? <span className="mtable__id">{model.modelId}</span> : null}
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
                <td className="is-num mtable__col--cache">{model.cachedPerM ? price(model.cachedPerM) : '—'}</td>
                <td className="is-num">{model.contextLength ? formatContext(model.contextLength) : '—'}</td>
                <td className="is-num mtable__col--params">{model.aiMeta?.params?.totalB ? `${model.aiMeta.params.totalB}B` : '—'}</td>
                <td className="is-num">
                  {metric?.entry.intelligenceIndex !== null && metric ? (
                    <span className="mtable__aa">
                      {metric.entry.intelligenceIndex.toFixed(1)}
                      {metric.valueRank ? <small>性价比 #{metric.valueRank}</small> : null}
                    </span>
                  ) : capabilities?.has(group.primary.id) &&
                    !hasAnyScore(capabilities.get(group.primary.id)!) ? (
                    <span title="当前收录的评测榜单均未覆盖该模型，不代表能力低">暂无评测</span>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="is-num mtable__col--platforms">{group.vendorCount}</td>
                <td className="is-num mtable__col--updated">{model.updatedAt}</td>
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

      {/* 窄屏下表格改为紧凑卡片，避免横向滚动丢列 */}
      <div className="tcards">
        {groups.map((group) => {
          const model = group.display;
          const metric = metrics.get(group.primary.id);
          const inCompare = compareIds.includes(group.primary.id);
          return (
            <article
              key={group.key}
              className="tcard"
              style={{ ['--vendor' as string]: model.vendor.color }}
            >
              <div className="tcard__head">
                <BrandIcon
                  name={group.label}
                  icon={model.iconBrand}
                  vendorIcon={model.vendor.icon}
                  vendorName={model.vendor.name}
                  size={22}
                  fallbackColor={model.vendor.color}
                  fallbackLabel={model.vendor.shortName}
                />
                <div className="tcard__title">
                  <button
                    type="button"
                    className="tcard__name"
                    aria-label={`查看 ${group.label} 详情`}
                    onClick={() => onOpen(group)}
                  >
                    {group.label}
                    {model.free ? <span className="tag tag--free">免费</span> : null}
                    {model.tiers?.length ? <span className="tag tag--warn">{model.tiers.length + 1} 档</span> : null}
                  </button>
                  <span className="tcard__meta">
                    {model.vendor.name}
                    {group.vendorCount > 1 ? ` 等 ${group.vendorCount} 家` : ''}
                    {model.contextLength ? ` · ${formatContext(model.contextLength)}` : ''}
                    {model.aiMeta?.params?.totalB ? ` · ${model.aiMeta.params.totalB}B` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  className={`card__cmp tcard__cmp${inCompare ? ' card__cmp--on' : ''}`}
                  aria-pressed={inCompare}
                  aria-label={`${inCompare ? '移出对比清单' : '加入对比清单'}：${group.label}`}
                  onClick={() => onToggleCompare(group)}
                >
                  <Icon name={inCompare ? 'check' : 'plus'} size={13} className="ic--sm" />
                </button>
              </div>
              <div className="tcard__stats">
                <span className="tcard__stat">
                  <span>输入</span>
                  <strong>{model.free ? '免费' : price(model.inputPerM)}<small>{unitShort}</small></strong>
                </span>
                <span className="tcard__stat">
                  <span>输出</span>
                  <strong>{model.free ? '免费' : price(model.outputPerM)}<small>{unitShort}</small></strong>
                </span>
                <span className="tcard__stat">
                  <span>缓存</span>
                  <strong>{model.free ? '免费' : model.cachedPerM ? price(model.cachedPerM) : '—'}<small>{model.cachedPerM ? unitShort : ''}</small></strong>
                </span>
                <span className="tcard__stat">
                  <span>AA 智能</span>
                  <strong>
                    {metric?.entry.intelligenceIndex !== null && metric ? metric.entry.intelligenceIndex.toFixed(1) : '—'}
                    {metric?.valueRank ? <small>#{metric.valueRank}</small> : null}
                  </strong>
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
