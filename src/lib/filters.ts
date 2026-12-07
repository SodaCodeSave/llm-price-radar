import type { AAMetric, CapabilityScores, ModelCategory, ModelView } from '../types';
import { capabilityOf, meetsAbilityFloor, type LMArenaIndex } from './capabilities';
import { matchQuery } from './pricing';

export { ABILITY_BANDS } from './capabilities';

/** 参数规模档位，单位十亿（B） */
export const SIZE_BANDS: { value: string; label: string; test: (view: ModelView) => boolean }[] = [
  { value: 'lt10', label: '10B 以内', test: (view) => (view.aiMeta?.params?.totalB ?? Infinity) < 10 },
  {
    value: '10to70',
    label: '10 – 70B',
    test: (view) => {
      const size = view.aiMeta?.params?.totalB ?? -1;
      return size >= 10 && size < 70;
    },
  },
  {
    value: '70to200',
    label: '70 – 200B',
    test: (view) => {
      const size = view.aiMeta?.params?.totalB ?? -1;
      return size >= 70 && size < 200;
    },
  },
  {
    value: '200to500',
    label: '200 – 500B',
    test: (view) => {
      const size = view.aiMeta?.params?.totalB ?? -1;
      return size >= 200 && size < 500;
    },
  },
  { value: 'gt500', label: '500B 以上', test: (view) => (view.aiMeta?.params?.totalB ?? -1) >= 500 },
];

/** 输入单价档位，单位统一为元 / 百万 tokens */
export const PRICE_BANDS: { value: string; label: string; test: (view: ModelView) => boolean }[] = [
  { value: 'free', label: '免费', test: (view) => Boolean(view.free) || view.inputPerM === 0 },
  {
    value: 'lt1',
    label: '1 元以内',
    test: (view) => view.inputPerM !== null && view.inputPerM > 0 && view.inputPerM <= 1,
  },
  {
    value: '1to5',
    label: '1 – 5 元',
    test: (view) => view.inputPerM !== null && view.inputPerM > 1 && view.inputPerM <= 5,
  },
  {
    value: '5to10',
    label: '5 – 10 元',
    test: (view) => view.inputPerM !== null && view.inputPerM > 5 && view.inputPerM <= 10,
  },
  { value: 'gt10', label: '10 元以上', test: (view) => view.inputPerM !== null && view.inputPerM > 10 },
];

/** 标签特性分组，命中任一关键词即算匹配 */
export const TAG_GROUPS: { value: string; label: string; keywords: string[] }[] = [
  { value: 'flagship', label: '旗舰', keywords: ['旗舰'] },
  { value: 'thinking', label: '深度思考', keywords: ['思考', '推理'] },
  { value: 'multimodal', label: '多模态', keywords: ['多模态', '视觉', 'OCR'] },
  { value: 'free', label: '免费', keywords: ['免费'] },
  { value: 'agent', label: '智能体', keywords: ['智能体', 'Agent', 'GUI'] },
  { value: 'code', label: '编程', keywords: ['编程', 'Coder', 'Vibe Coding'] },
  { value: 'light', label: '轻量', keywords: ['轻量', '端侧'] },
  { value: 'moe', label: 'MoE', keywords: ['MoE'] },
  { value: 'value', label: '高性价比', keywords: ['高性价比', '极低价', '无分段加价'] },
  { value: 'cache', label: '前缀缓存', keywords: ['前缀缓存'] },
  { value: 'function', label: '工具调用', keywords: ['Function Call'] },
  { value: 'longctx', label: '长上下文', keywords: ['上下文'] },
];

/** 判断条目是否命中标签分组 */
export function matchTagGroup(view: ModelView, value: string): boolean {
  const group = TAG_GROUPS.find((item) => item.value === value);
  if (!group) return true;
  const tags = (view.tags ?? []).map((tag) => tag.toLowerCase());
  return tags.some((tag) => group.keywords.some((keyword) => tag.includes(keyword.toLowerCase())));
}

/** 档位值与判定函数的查找表，避免在逐个条目的筛选中线性搜索 */
const PRICE_BAND_MAP = new Map(PRICE_BANDS.map((band) => [band.value, band.test]));
const SIZE_BAND_MAP = new Map(SIZE_BANDS.map((band) => [band.value, band.test]));

/** 多选档位命中任一即可；空选择视为不限制 */
function hitsAnyBand(view: ModelView, values: string[], table: Map<string, (view: ModelView) => boolean>): boolean {
  return values.some((value) => table.get(value)?.(view) ?? false);
}

/** 价格页与成本沙盘共用的筛选条件 */
export interface FilterSelection {
  category: ModelCategory | 'all';
  vendorFilter: string[];
  familyFilter: string[];
  priceBands: string[];
  sizeBands: string[];
  tagFilter: string[];
  /** 能力下限：AA 智能指数阈值或「仅看有评分」 */
  minAa: string | null;
  /** 隐藏低于最新两个版本的旧模型 */
  hideStale: boolean;
}

/** 按条件筛选价格条目；family 与旧版本判定由调用方传入 */
export function applyFilters(
  views: ModelView[],
  filters: FilterSelection,
  context: {
    familyMap: Map<string, string>;
    staleIds: Set<string>;
    query: string;
    metrics?: Map<string, AAMetric>;
    /** 已算好的能力分，命中时跳过重复匹配 */
    capabilities?: Map<string, CapabilityScores>;
    arena?: LMArenaIndex;
    abilityDates?: { aa?: string | null; lmarena?: string | null };
  },
): ModelView[] {
  const { familyMap, staleIds, query, metrics, capabilities, arena, abilityDates } = context;
  return views.filter((view) => {
    if (filters.hideStale && staleIds.has(view.id)) return false;
    if (filters.vendorFilter.length && !filters.vendorFilter.includes(view.vendorId)) return false;
    if (filters.category !== 'all' && view.category !== filters.category) return false;
    if (filters.familyFilter.length && !filters.familyFilter.includes(familyMap.get(view.id) ?? '')) {
      return false;
    }
    if (filters.priceBands.length && !hitsAnyBand(view, filters.priceBands, PRICE_BAND_MAP)) return false;
    if (filters.sizeBands.length && !hitsAnyBand(view, filters.sizeBands, SIZE_BAND_MAP)) return false;
    if (filters.tagFilter.length && !filters.tagFilter.some((value) => matchTagGroup(view, value))) {
      return false;
    }
    if (filters.minAa) {
      const scores = capabilities?.get(view.id) ?? capabilityOf(view, metrics, arena, abilityDates);
      if (!meetsAbilityFloor(filters.minAa, scores)) return false;
    }
    return matchQuery(view, query);
  });
}

/** 已启用的筛选项数量，用于展示筛选器角标 */
export function activeFilterCount(filters: FilterSelection): number {
  return (
    (filters.category !== 'all' ? 1 : 0) +
    (filters.vendorFilter.length ? 1 : 0) +
    (filters.familyFilter.length ? 1 : 0) +
    (filters.priceBands.length ? 1 : 0) +
    (filters.sizeBands.length ? 1 : 0) +
    (filters.tagFilter.length ? 1 : 0) +
    (filters.minAa ? 1 : 0) +
    (filters.hideStale ? 1 : 0)
  );
}

/** 多选数组的增删 */
export function toggleValue(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}
