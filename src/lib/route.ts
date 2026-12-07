import { ABILITY_BANDS } from './capabilities';
import { HAS_CHANGES } from './changes';
import { CATEGORY_OPTIONS, MAX_COMPARE } from './constants';
import { PRICE_BANDS, SIZE_BANDS, TAG_GROUPS } from './filters';
import { PAGE_NAMES, type Page } from './pages';
import type { ModelCategory, SortKey } from '../types';

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'value', label: '性价比排名（AA）' },
  { value: 'blended', label: '按价格估算' },
  { value: 'input', label: '输入价从低到高' },
  { value: 'output', label: '输出价从低到高' },
  { value: 'context', label: '上下文从大到小' },
  { value: 'params', label: '参数规模从大到小' },
  { value: 'updated', label: '最近更新优先' },
];

/** 价格页的全部可分享状态 */
export interface RouteState {
  page: Page;
  hasQuery: boolean;
  query: string;
  vendorFilter: string[];
  category: ModelCategory | 'all';
  familyFilter: string[];
  priceBands: string[];
  sizeBands: string[];
  tagFilter: string[];
  minAa: string | null;
  sort: SortKey;
  /** 隐藏低于最新两个版本的旧模型 */
  hideStale: boolean;
  mergeSame: boolean;
  /** 深链打开的模型分组 key */
  model: string | null;
  /** 对比清单中的模型 id */
  compare: string[];
  /** 是否直接展开对比面板 */
  openCompare: boolean;
  /** 只看关注清单 */
  watchOnly: boolean;
}

/** 从 hash 解析页面名（忽略筛选参数） */
function parsePage(hash: string): Page {
  const name = hash.replace(/^#\/?/, '').split('?')[0];
  /* 还没有调价记录时该页面未上线，直接回落到价格速查 */
  if (name === 'changes' && !HAS_CHANGES) return 'pricing';
  return PAGE_NAMES.includes(name as Page) ? (name as Page) : 'pricing';
}

const hasValue = <T extends string>(list: { value: T }[], value: string | null): value is T =>
  Boolean(value) && list.some((item) => item.value === value);

/** 从 hash 还原筛选状态，非法值回落到默认 */
export function readRoute(hash: string): RouteState {
  const raw = hash.replace(/^#\/?/, '');
  const path = raw.split('?')[0];
  const qs = raw.split('?')[1] ?? '';
  const params = new URLSearchParams(qs);
  const list = (key: string) => (params.get(key) ?? '').split(',').filter(Boolean);
  const category = params.get('cat');
  const sort = params.get('sort');
  const minAa = params.get('minaa');
  /* 兼容 #/model/<key> 这种更自然的手写地址 */
  const deepPath = path.startsWith('model/') ? path.slice('model/'.length) : '';
  let modelFromPath = '';
  try {
    modelFromPath = deepPath ? decodeURIComponent(deepPath) : '';
  } catch {
    modelFromPath = '';
  }
  return {
    page: deepPath ? 'pricing' : parsePage(hash),
    hasQuery: qs.length > 0,
    query: params.get('q') ?? '',
    vendorFilter: list('vendor'),
    category: hasValue(CATEGORY_OPTIONS, category) ? category : 'all',
    familyFilter: list('origin'),
    priceBands: list('price').filter((value) => hasValue(PRICE_BANDS, value)),
    sizeBands: list('size').filter((value) => hasValue(SIZE_BANDS, value)),
    tagFilter: list('tag').filter((value) => hasValue(TAG_GROUPS, value)),
    minAa: hasValue(ABILITY_BANDS, minAa) ? minAa : null,
    sort: hasValue(SORT_OPTIONS, sort) ? sort : 'value',
    hideStale: params.get('stale') === '1',
    mergeSame: params.get('merge') !== '0',
    model: modelFromPath || params.get('model') || null,
    compare: list('cmp').slice(0, MAX_COMPARE),
    openCompare: params.get('open') === '1',
    watchOnly: params.get('watch') === '1',
  };
}

/** 把筛选状态写回 hash，默认值不落 URL */
export function buildHash(route: Omit<RouteState, 'hasQuery'>): string {
  if (route.page !== 'pricing') return `#/${route.page}`;
  const params = new URLSearchParams();
  if (route.query.trim()) params.set('q', route.query.trim());
  if (route.vendorFilter.length) params.set('vendor', route.vendorFilter.join(','));
  if (route.category !== 'all') params.set('cat', route.category);
  if (route.familyFilter.length) params.set('origin', route.familyFilter.join(','));
  if (route.priceBands.length) params.set('price', route.priceBands.join(','));
  if (route.sizeBands.length) params.set('size', route.sizeBands.join(','));
  if (route.tagFilter.length) params.set('tag', route.tagFilter.join(','));
  if (route.minAa) params.set('minaa', route.minAa);
  if (route.sort !== 'value') params.set('sort', route.sort);
  if (route.hideStale) params.set('stale', '1');
  if (!route.mergeSame) params.set('merge', '0');
  if (route.model) params.set('model', route.model);
  if (route.compare.length) params.set('cmp', route.compare.join(','));
  if (route.openCompare) params.set('open', '1');
  if (route.watchOnly) params.set('watch', '1');
  const qs = params.toString();
  return qs ? `#/pricing?${qs}` : '#/pricing';
}

/** 当前站点根地址，用于生成可分享链接 */
export function shareUrlOf(route: Omit<RouteState, 'hasQuery'>): string {
  return `${window.location.origin}${window.location.pathname}${buildHash(route)}`;
}
