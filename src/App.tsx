import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrandIcon } from './components/BrandIcon';
import { inferBrandKey, resolveBrandKey } from './components/BrandAvatars';
import { CompareTray } from './components/CompareTray';
import { Icon } from './components/Icons';
import { ModelCard } from './components/ModelCard';
import { ModelIconGrid } from './components/ModelIconGrid';
import { ModelSheet } from './components/ModelSheet';
import { ModelTable } from './components/ModelTable';
import { useAppState } from './hooks/useAppState';
import { clearLocalData } from './lib/storage';
import { canonicalKey, copyText, formatDateTime, formatPrice, groupViews, matchQuery, singleGroup } from './lib/pricing';
import { HAS_CHANGES } from './lib/changes';
import { FilterChip, FilledButton, IconButton, NavigationBar, NavigationTab, OutlinedTextField, TextButton } from './ui/controls';
import type { AAMetric, ModelCategory, ModelGroup, ModelView, SortKey, Vendor } from './types';

/* 非首屏页面按需加载，避免首包带上排行榜与套餐页代码 */
const LeaderboardPage = lazy(() =>
  import('./components/LeaderboardPage').then((module) => ({ default: module.LeaderboardPage })),
);
const PlansPage = lazy(() =>
  import('./components/PlansPage').then((module) => ({ default: module.PlansPage })),
);
const SettingsPage = lazy(() =>
  import('./components/SettingsPage').then((module) => ({ default: module.SettingsPage })),
);
const ChangesPage = lazy(() =>
  import('./components/ChangesPage').then((module) => ({ default: module.ChangesPage })),
);

const PAGE_FALLBACK = (
  <div className="page-head">
    <p>加载中…</p>
  </div>
);

type Page = 'pricing' | 'leaderboard' | 'changes' | 'plans' | 'settings';

const CATEGORIES: { value: ModelCategory | 'all'; label: string }[] = [
  { value: 'all', label: '全部类型' },
  { value: 'chat', label: '对话' },
  { value: 'reasoning', label: '推理' },
  { value: 'multimodal', label: '多模态' },
  { value: 'code', label: '代码' },
  { value: 'vision', label: '视觉' },
];

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'value', label: '性价比排名（AA）' },
  { value: 'blended', label: '按价格估算' },
  { value: 'input', label: '输入价从低到高' },
  { value: 'output', label: '输出价从低到高' },
  { value: 'context', label: '上下文从大到小' },
  { value: 'params', label: '参数规模从大到小' },
  { value: 'updated', label: '最近更新优先' },
];

/** 参数规模档位，单位十亿（B） */
const SIZE_BANDS: { value: string; label: string; test: (view: ModelView) => boolean }[] = [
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
  { value: '200to500', label: '200 – 500B', test: (view) => {
    const size = view.aiMeta?.params?.totalB ?? -1;
    return size >= 200 && size < 500;
  } },
  { value: 'gt500', label: '500B 以上', test: (view) => (view.aiMeta?.params?.totalB ?? -1) >= 500 },
];

/** 输入单价档位，单位统一为元 / 百万 tokens */
const PRICE_BANDS: { value: string; label: string; test: (view: ModelView) => boolean }[] = [
  { value: 'free', label: '免费', test: (view) => view.free || view.inputPerM === 0 },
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

/** 厂家别名归一化 */
const ORIGIN_ALIASES: Record<string, string> = {
  qwen: '千问',
  千问: '千问',
  智谱: '智谱',
  glm: '智谱',
  deepseek: 'DeepSeek',
  kimi: 'Kimi',
  月之暗面: 'Kimi',
  腾讯混元: '腾讯混元',
  hunyuan: '腾讯混元',
  minimax: 'MiniMax',
  百度: '百度',
  文心: '百度',
  字节跳动: '字节跳动',
  豆包: '字节跳动',
  阶跃星辰: '阶跃星辰',
  智源研究院: '智源研究院',
  京东云: '京东云',
  蚂蚁百灵: '蚂蚁百灵',
  '天翼 ai': '天翼 AI',
  美团: '美团',
  '讯飞星火': '讯飞星火',
  'iflytek': '讯飞星火',
};

/** 官方直营平台缺省厂家，按平台归属推断 */
const VENDOR_ORIGIN: Record<string, string> = {
  deepseek: 'DeepSeek',
  aliyun: '千问',
  zhipu: '智谱',
  kimi: 'Kimi',
  minimax: 'MiniMax',
  hunyuan: '腾讯混元',
  doubao: '字节跳动',
  baidu: '百度',
  stepfun: '阶跃星辰',
  xfyun: '讯飞星火',
};

/** 取条目所属厂家 */
function originOf(view: ModelView): string {
  const raw = view.originVendor?.trim();
  if (raw) {
    const key = raw.toLowerCase();
    return ORIGIN_ALIASES[key] ?? raw;
  }
  return VENDOR_ORIGIN[view.vendorId] ?? '未标注';
}

/** 模型名识别系列，顺序即优先级 */
const FAMILY_RULES: { label: string; pattern: RegExp }[] = [
  { label: 'DeepSeek', pattern: /deepseek|深度求索/i },
  { label: '千问', pattern: /qwen|qwq|通义|千问/i },
  { label: '智谱', pattern: /chatglm|glm|zhipu|智谱/i },
  { label: 'Kimi', pattern: /kimi|moonshot|月之暗面/i },
  { label: 'MiniMax', pattern: /minimax|abab|hailuo|海螺/i },
  { label: '腾讯混元', pattern: /hunyuan|混元|tencent[\s-]?hy|(^|[^a-z])hy[-\s]?(mt[-\s]?)?\d/i },
  { label: '豆包', pattern: /doubao|豆包|seed[-\s]/i },
  { label: '百度', pattern: /ernie|wenxin|文心|qianfan|paddleocr|百度/i },
  { label: '讯飞星火', pattern: /spark|xfyun|讯飞|星火/i },
  { label: '阶跃星辰', pattern: /step[-\s]?\d|stepfun|stepaudio|阶跃/i },
  { label: '智源研究院', pattern: /baai|智源|aquila|bge[-_]|flagembedding/i },
  { label: '百川智能', pattern: /baichuan|百川/i },
  { label: '蚂蚁百灵', pattern: /(^|[^a-z])ling([^a-z]|$)|百灵|inclusion/i },
  { label: '美团', pattern: /longcat|龙猫/i },
  { label: '零一万物', pattern: /(^|[^a-z0-9])yi[-.\s]|零一万物|01\.ai/i },
  { label: 'InternLM', pattern: /internlm|书生/i },
  { label: 'Meta', pattern: /llama|meta[-/]/i },
  { label: 'Mistral', pattern: /mistral|mixtral|devstral/i },
  { label: 'Google', pattern: /gemma|gemini/i },
  { label: 'OpenAI', pattern: /gpt|openai|(^|[^a-z])o[13](-|$)/i },
  { label: '小米', pattern: /mimo|小米/i },
  { label: '商汤', pattern: /sensenova|sensechat|商汤|日日新/i },
  { label: '京东云', pattern: /joyai|jdcloud|京东/i },
  { label: '华为云', pattern: /pangu|华为/i },
  { label: '天翼 AI', pattern: /xing\d|天翼|中国电信/i },
];

/** 按模型名、模型 ID 与别名识别系列，识别不出时返回兜底厂家 */
function familyOf(view: ModelView): string {
  const text = [view.name, view.modelId, ...(view.aliases ?? [])].join(' ');
  for (const rule of FAMILY_RULES) {
    if (rule.pattern.test(text)) return rule.label;
  }
  return originOf(view);
}

/** 标签特性分组，命中任一关键词即算匹配 */
const TAG_GROUPS: { value: string; label: string; keywords: string[] }[] = [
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
function matchTagGroup(view: ModelView, value: string): boolean {
  const group = TAG_GROUPS.find((item) => item.value === value);
  if (!group) return true;
  const tags = (view.tags ?? []).map((tag) => tag.toLowerCase());
  return tags.some((tag) => group.keywords.some((keyword) => tag.includes(keyword.toLowerCase())));
}

interface RouteState {
  page: Page;
  hasQuery: boolean;
  query: string;
  vendorFilter: string[];
  category: ModelCategory | 'all';
  familyFilter: string[];
  priceBands: string[];
  sizeBands: string[];
  tagFilter: string[];
  sort: SortKey;
  mergeSame: boolean;
  /** 深链打开的模型分组 key */
  model: string | null;
  /** 对比清单中的模型 id */
  compare: string[];
}

const PAGE_NAMES: Page[] = ['pricing', 'leaderboard', 'changes', 'plans', 'settings'];

/** 移动端底部导航的页面顺序，与 NavigationTab 一一对应；没有调价记录时不占位 */
const MOBILE_TABS: Page[] = HAS_CHANGES
  ? ['pricing', 'leaderboard', 'changes', 'plans', 'settings']
  : ['pricing', 'leaderboard', 'plans', 'settings'];

/** 列表首屏渲染条数，滚动到末尾再按批追加，避免一次性创建上千个节点 */
const PAGE_SIZE = 48;

/** 从 hash 解析页面名（忽略筛选参数） */
function parsePage(hash: string): Page {
  const name = hash.replace(/^#\/?/, '').split('?')[0];
  /* 还没有调价记录时该页面未上线，直接回落到价格速查 */
  if (name === 'changes' && !HAS_CHANGES) return 'pricing';
  return PAGE_NAMES.includes(name as Page) ? (name as Page) : 'pricing';
}

/** 从 hash 还原筛选状态，非法值回落到默认 */
function readRoute(hash: string): RouteState {
  const raw = hash.replace(/^#\/?/, '');
  const path = raw.split('?')[0];
  const qs = raw.split('?')[1] ?? '';
  const params = new URLSearchParams(qs);
  const list = (key: string) => (params.get(key) ?? '').split(',').filter(Boolean);
  const category = params.get('cat');
  const sort = params.get('sort');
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
    category: CATEGORIES.some((item) => item.value === category) ? (category as ModelCategory | 'all') : 'all',
    familyFilter: list('origin'),
    priceBands: list('price').filter((value) => PRICE_BANDS.some((band) => band.value === value)),
    sizeBands: list('size').filter((value) => SIZE_BANDS.some((band) => band.value === value)),
    tagFilter: list('tag').filter((value) => TAG_GROUPS.some((group) => group.value === value)),
    sort: SORT_OPTIONS.some((option) => option.value === sort) ? (sort as SortKey) : 'value',
    mergeSame: params.get('merge') !== '0',
    model: modelFromPath || params.get('model') || null,
    compare: list('cmp').slice(0, 6),
  };
}

/** 把筛选状态写回 hash，默认值不落 URL */
function buildHash(route: Omit<RouteState, 'hasQuery'>): string {
  if (route.page !== 'pricing') return `#/${route.page}`;
  const params = new URLSearchParams();
  if (route.query.trim()) params.set('q', route.query.trim());
  if (route.vendorFilter.length) params.set('vendor', route.vendorFilter.join(','));
  if (route.category !== 'all') params.set('cat', route.category);
  if (route.familyFilter.length) params.set('origin', route.familyFilter.join(','));
  if (route.priceBands.length) params.set('price', route.priceBands.join(','));
  if (route.sizeBands.length) params.set('size', route.sizeBands.join(','));
  if (route.tagFilter.length) params.set('tag', route.tagFilter.join(','));
  if (route.sort !== 'value') params.set('sort', route.sort);
  if (!route.mergeSame) params.set('merge', '0');
  if (route.model) params.set('model', route.model);
  if (route.compare.length) params.set('cmp', route.compare.join(','));
  const qs = params.toString();
  return qs ? `#/pricing?${qs}` : '#/pricing';
}

const INITIAL_ROUTE = readRoute(window.location.hash);

/** 系列名能否解析出品牌图形 */
function hasFamilyIcon(family: string): boolean {
  return Boolean(inferBrandKey(family) ?? resolveBrandKey(family));
}

interface ChipBrandProps {
  slot: 'icon' | 'selected-icon';
  icon?: string | null;
  name?: string | null;
  vendorIcon?: string | null;
  vendorName?: string | null;
  fallbackColor?: string;
  fallbackLabel?: string;
}

/** 筛选 chip 的厂家图标：选中态复用同一图标，避免勾选后 chip 宽度跳动 */
function ChipBrand({ slot, icon, name, vendorIcon, vendorName, fallbackColor, fallbackLabel }: ChipBrandProps) {
  return (
    <span slot={slot} className="chip-brand">
      <BrandIcon
        icon={icon}
        name={name}
        vendorIcon={vendorIcon}
        vendorName={vendorName}
        size={18}
        fallbackColor={fallbackColor}
        fallbackLabel={fallbackLabel}
      />
    </span>
  );
}

/** 模型比较器，供条目排序与分组排序共用 */
function compareModels(a: ModelView, b: ModelView, sort: SortKey, metrics: Map<string, AAMetric>): number {
  switch (sort) {
    case 'input':
      return (a.inputPerM ?? 0) - (b.inputPerM ?? 0);
    case 'output':
      return (a.outputPerM ?? 0) - (b.outputPerM ?? 0);
    case 'context':
      return (b.contextLength ?? 0) - (a.contextLength ?? 0);
    case 'params':
      return (b.aiMeta?.params?.totalB ?? -1) - (a.aiMeta?.params?.totalB ?? -1);
    case 'updated':
      return b.updatedAt.localeCompare(a.updatedAt);
    case 'value': {
      const av = metrics.get(a.id)?.valueIndex ?? -1;
      const bv = metrics.get(b.id)?.valueIndex ?? -1;
      if (bv !== av) return bv - av;
      return (a.blendedPerM ?? 0) - (b.blendedPerM ?? 0);
    }
    default:
      return (a.blendedPerM ?? 0) - (b.blendedPerM ?? 0);
  }
}

export default function App() {
  const state = useAppState();
  const { ready, loading, loadError, fromCache, reload, settings, patchSettings, dataset, overseasVendors, views, vendorStats, aa, aaMetrics, aaEntryMatches } = state;

  const [page, setPage] = useState<Page>(INITIAL_ROUTE.page);
  const [query, setQuery] = useState(INITIAL_ROUTE.query);
  const [vendorFilter, setVendorFilter] = useState<string[]>(
    INITIAL_ROUTE.hasQuery ? INITIAL_ROUTE.vendorFilter : settings.vendorFilter,
  );
  const [category, setCategory] = useState<ModelCategory | 'all'>(INITIAL_ROUTE.category);
  const [familyFilter, setFamilyFilter] = useState<string[]>(INITIAL_ROUTE.familyFilter);
  const [priceBands, setPriceBands] = useState<string[]>(INITIAL_ROUTE.priceBands);
  const [sizeBands, setSizeBands] = useState<string[]>(INITIAL_ROUTE.sizeBands);
  const [tagFilter, setTagFilter] = useState<string[]>(INITIAL_ROUTE.tagFilter);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sort, setSort] = useState<SortKey>(INITIAL_ROUTE.sort);
  const [mergeSame, setMergeSame] = useState(INITIAL_ROUTE.mergeSame);
  const [compareIds, setCompareIds] = useState<string[]>(
    INITIAL_ROUTE.compare.length ? INITIAL_ROUTE.compare : settings.compareIds,
  );
  const [catalogView, setCatalogView] = useState<'card' | 'table' | 'icon'>(settings.catalogView);
  const [renderLimit, setRenderLimit] = useState(PAGE_SIZE);
  const [activeGroup, setActiveGroup] = useState<ModelGroup | null>(null);
  const [routeModel, setRouteModel] = useState<string | null>(INITIAL_ROUTE.model);
  const [scrolled, setScrolled] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [snack, setSnack] = useState<{ id: number; message: string } | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const lastHashRef = useRef(window.location.hash);

  const toast = useCallback((message: string) => {
    setSnack({ id: Date.now(), message });
  }, []);

  /* hash -> 筛选状态：后退/前进或手动改地址时还原 */
  const applyRoute = useCallback((route: RouteState) => {
    setQuery(route.query);
    setVendorFilter(route.vendorFilter);
    setCategory(route.category);
    setFamilyFilter(route.familyFilter);
    setPriceBands(route.priceBands);
    setSizeBands(route.sizeBands);
    setTagFilter(route.tagFilter);
    setSort(route.sort);
    setMergeSame(route.mergeSame);
    /* 分享链接里带了对比清单时才覆盖，避免普通链接清空本地清单 */
    if (route.compare.length) setCompareIds(route.compare);
  }, []);

  /* 主题应用到根节点 */
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      if (settings.theme === 'system') {
        const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        root.dataset.theme = dark ? 'dark' : 'light';
      } else {
        root.dataset.theme = settings.theme;
      }
    };
    apply();
    if (settings.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme]);

  /* 页面切换压一条历史，筛选变化只替换当前记录，URL 可直接分享 */
  useEffect(() => {
    const next = buildHash({
      page,
      query,
      vendorFilter,
      category,
      familyFilter,
      priceBands,
      sizeBands,
      tagFilter,
      sort,
      mergeSame,
      model: activeGroup?.key ?? routeModel,
      compare: compareIds,
    });
    if (next === window.location.hash) {
      lastHashRef.current = next;
      return;
    }
    const previous = readRoute(lastHashRef.current);
    const nextModel = activeGroup?.key ?? routeModel;
    const pageChanged = previous.page !== page;
    /* 只在「打开详情」时压历史，关闭时替换当前记录，避免历史里堆积空壳 */
    const openingModel = !previous.model && Boolean(nextModel);
    lastHashRef.current = next;
    if (pageChanged) {
      window.location.hash = next;
    } else if (openingModel) {
      window.history.pushState(null, '', next);
    } else {
      window.history.replaceState(null, '', next);
    }
  }, [page, query, vendorFilter, category, familyFilter, priceBands, sizeBands, tagFilter, sort, mergeSame, activeGroup?.key, routeModel, compareIds]);

  /* 隐藏海外平台时清掉已保存的相关厂商筛选，避免结果为空 */
  useEffect(() => {
    if (!settings.hideOverseas || !overseasVendors.length) return;
    const hiddenIds = new Set(overseasVendors.map((vendor) => vendor.id));
    const next = vendorFilter.filter((id) => !hiddenIds.has(id));
    if (next.length === vendorFilter.length) return;
    setVendorFilter(next);
    patchSettings({ vendorFilter: next });
  }, [settings.hideOverseas, overseasVendors, vendorFilter, patchSettings]);

  useEffect(() => {
    const onHash = () => {
      const route = readRoute(window.location.hash);
      lastHashRef.current = window.location.hash;
      setPage(route.page);
      setRouteModel(route.model);
      // 只在回到价格页时还原筛选，离开时保留用户当前的筛选状态
      if (route.page === 'pricing') applyRoute(route);
      // 地址里没有 model 参数时收起详情，支持浏览器后退关闭
      if (route.page !== 'pricing' || !route.model) setActiveGroup(null);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [applyRoute]);

  /* 展示方式与对比清单写回本地偏好 */
  useEffect(() => {
    patchSettings({ catalogView });
  }, [catalogView, patchSettings]);

  useEffect(() => {
    patchSettings({ compareIds });
  }, [compareIds, patchSettings]);

  /* 顶栏分隔阴影与回到顶部按钮 */
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 4);
      setShowTop(window.scrollY > 900);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  /* snackbar 自动消失 */
  useEffect(() => {
    if (!snack) return;
    const timer = window.setTimeout(() => setSnack(null), 3200);
    return () => window.clearTimeout(timer);
  }, [snack]);

  /* 快捷键 / 聚焦搜索 */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
      if (typing) return;
      if (event.key === '/') {
        event.preventDefault();
        setPage('pricing');
        window.setTimeout(() => searchRef.current?.focus(), 30);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleVendor = (id: string) => {
    setVendorFilter((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      patchSettings({ vendorFilter: next });
      return next;
    });
  };

  const officialVendors = useMemo(() => dataset.vendors.filter((vendor) => vendor.badge !== '聚合平台'), [dataset.vendors]);
  const platformVendors = useMemo(() => dataset.vendors.filter((vendor) => vendor.badge === '聚合平台'), [dataset.vendors]);

  const clearVendorGroup = (group: Vendor[]) => {
    const ids = group.map((vendor) => vendor.id);
    setVendorFilter((prev) => {
      const next = prev.filter((id) => !ids.includes(id));
      patchSettings({ vendorFilter: next });
      return next;
    });
  };

  const familyStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const view of views) {
      const family = familyOf(view);
      counts.set(family, (counts.get(family) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
  }, [views]);

  const { mainFamilies, otherFamilies } = useMemo(() => {
    const main: [string, number][] = [];
    const other: [string, number][] = [];
    for (const item of familyStats) {
      if (item[0] === '未标注' || item[1] <= 3 || !hasFamilyIcon(item[0])) other.push(item);
      else main.push(item);
    }
    return { mainFamilies: main, otherFamilies: other };
  }, [familyStats]);

  const otherFamilyCount = otherFamilies.reduce((sum, [, count]) => sum + count, 0);

  const toggleFamily = (family: string) => {
    setFamilyFilter((prev) => (prev.includes(family) ? prev.filter((item) => item !== family) : [...prev, family]));
  };

  const toggleOtherFamilies = () => {
    const families = otherFamilies.map(([family]) => family);
    setFamilyFilter((prev) =>
      families.every((family) => prev.includes(family))
        ? prev.filter((family) => !families.includes(family))
        : [...new Set([...prev, ...families])],
    );
  };

  const togglePriceBand = (value: string) => {
    setPriceBands((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]));
  };

  const toggleSizeBand = (value: string) => {
    setSizeBands((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]));
  };

  const toggleTag = (value: string) => {
    setTagFilter((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]));
  };

  const maxInput = useMemo(
    () => Math.max(1, ...views.map((item) => item.inputPerM ?? 0)),
    [views],
  );
  const maxOutput = useMemo(
    () => Math.max(1, ...views.map((item) => item.outputPerM ?? 0)),
    [views],
  );
  /* 价格条按对数刻度绘制，需要知道最小值才能铺满区间 */
  const minInputBar = useMemo(() => {
    const list = views.map((item) => item.inputPerM).filter((value): value is number => value !== null && value > 0);
    return list.length ? Math.min(...list) : 0;
  }, [views]);
  const minOutputBar = useMemo(() => {
    const list = views.map((item) => item.outputPerM).filter((value): value is number => value !== null && value > 0);
    return list.length ? Math.min(...list) : 0;
  }, [views]);

  const filtered = useMemo(() => {
    const list = views.filter((view) => {
      if (vendorFilter.length && !vendorFilter.includes(view.vendorId)) return false;
      if (category !== 'all' && view.category !== category) return false;
      if (familyFilter.length && !familyFilter.includes(familyOf(view))) return false;
      if (priceBands.length && !priceBands.some((value) => PRICE_BANDS.find((band) => band.value === value)?.test(view))) return false;
      if (sizeBands.length && !sizeBands.some((value) => SIZE_BANDS.find((band) => band.value === value)?.test(view))) return false;
      if (tagFilter.length && !tagFilter.some((value) => matchTagGroup(view, value))) return false;
      return matchQuery(view, query);
    });
    return [...list].sort((a, b) => compareModels(a, b, sort, aaMetrics));
  }, [views, vendorFilter, category, familyFilter, priceBands, sizeBands, tagFilter, query, sort, aaMetrics]);

  /* 未指定厂商时按同款合并，组内展示最低价 */
  const merged = mergeSame && vendorFilter.length === 0;

  const groups = useMemo(() => {
    if (!merged) return filtered.map(singleGroup);
    return groupViews(filtered).sort((a, b) => compareModels(a.primary, b.primary, sort, aaMetrics));
  }, [filtered, merged, sort, aaMetrics]);

  const allGroups = useMemo(
    () => (mergeSame ? groupViews(views) : views.map(singleGroup)),
    [views, mergeSame],
  );

  /* 筛选、排序或展示方式变化后回到首批结果 */
  useEffect(() => {
    setRenderLimit(PAGE_SIZE);
  }, [query, vendorFilter, category, familyFilter, priceBands, sizeBands, tagFilter, sort, mergeSame, catalogView]);

  const visibleGroups = useMemo(() => groups.slice(0, renderLimit), [groups, renderLimit]);
  const hasMore = groups.length > visibleGroups.length;

  /* 滚动到列表底部附近时自动追加下一批，按钮作为无 IO 环境的兜底 */
  useEffect(() => {
    if (!hasMore) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRenderLimit((prev) => prev + PAGE_SIZE);
        }
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, visibleGroups.length]);

  /* 深链/分享链接里的 model → 打开对应详情 */
  useEffect(() => {
    if (!ready || !routeModel) return;
    const target = allGroups.find((group) => group.key === routeModel);
    if (target) {
      setActiveGroup(target);
      setRouteModel(null);
      return;
    }
    /* 合并模式切换后 key 会变，回退到按模型 id 反查；兼容旧链接的 single:/free: 前缀 */
    const id = routeModel.replace(/^(?:single|free):/, '');
    const view = views.find((item) => item.id === id);
    if (!view) {
      /* 链接里的模型已下线或拼写错误，静默去掉参数 */
      setRouteModel(null);
      return;
    }
    const sameKey = views.filter((item) => canonicalKey(item) === canonicalKey(view));
    setActiveGroup(mergeSame ? groupViews(sameKey)[0] : singleGroup(view));
    setRouteModel(null);
  }, [ready, routeModel, allGroups, views, mergeSame]);

  /* 对比清单按同款合并后展示，避免同一模型重复 */
  const compareGroups = useMemo(() => {
    if (!compareIds.length) return [];
    const selected = views.filter((view) => compareIds.includes(view.id));
    return groupViews(selected);
  }, [views, compareIds]);

  const toggleCompare = useCallback(
    (group: ModelGroup) => {
      const id = group.primary.id;
      setCompareIds((prev) => {
        if (prev.includes(id)) return prev.filter((item) => item !== id);
        if (prev.length >= 6) {
          toast('最多同时对比 6 款模型');
          return prev;
        }
        return [...prev, id];
      });
    },
    [toast],
  );

  const cheapest = useMemo(() => {
    const paid = views.filter((item) => !item.free && item.inputPerM !== null);
    if (!paid.length) return null;
    return paid.reduce((min, item) => ((item.inputPerM ?? 0) < (min.inputPerM ?? 0) ? item : min), paid[0]);
  }, [views]);

  const minOutput = useMemo(() => {
    const paid = views.filter((item) => !item.free && item.outputPerM !== null);
    if (!paid.length) return null;
    return Math.min(...paid.map((item) => item.outputPerM ?? Number.POSITIVE_INFINITY));
  }, [views]);

  const handleCopy = async (text: string, label: string) => {
    const ok = await copyText(text);
    toast(ok ? `${label} 已复制` : '复制失败，请手动选择');
  };

  /* 分享当前模型详情：保留筛选条件与对比清单，复制完整地址 */
  const handleShare = () => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const hash = buildHash({
      page: 'pricing',
      query,
      vendorFilter,
      category,
      familyFilter,
      priceBands,
      sizeBands,
      tagFilter,
      sort,
      mergeSame,
      model: activeGroup?.key ?? null,
      compare: compareIds,
    });
    void handleCopy(`${base}${hash}`, '详情链接');
  };

  const handleTagClick = (tag: string) => {
    if (tag === '免费') {
      setQuery('');
      setPriceBands(['free']);
      return;
    }
    setQuery(tag);
  };

  const resetFilters = () => {
    setQuery('');
    setVendorFilter([]);
    setCategory('all');
    setFamilyFilter([]);
    setPriceBands([]);
    setSizeBands([]);
    setTagFilter([]);
    patchSettings({ vendorFilter: [] });
  };

  const hasFilter =
    vendorFilter.length > 0 || category !== 'all' || familyFilter.length > 0 || priceBands.length > 0 || sizeBands.length > 0 || tagFilter.length > 0 || query.trim() !== '';
  const activeFilterCount =
    vendorFilter.length + (category === 'all' ? 0 : 1) + familyFilter.length + priceBands.length + sizeBands.length + tagFilter.length + (query.trim() ? 1 : 0);

  /* 价格数据未就绪时先出骨架，避免首屏空白；加载失败则给出可重试的说明页 */
  if (!ready) {
    if (!loading) {
      return (
        <div className="app">
          <div className="load-error">
            <div className="load-error__art">
              <Icon name="alert" size={30} />
            </div>
            <h1>价格数据没有加载出来</h1>
            <p className="load-error__reason">{loadError ?? '未知错误'}</p>
            <p className="load-error__hint">
              页面读取的是随站点发布的内置数据文件，通常是网络中断、代理拦截或浏览器缓存损坏导致的。
              如果之前成功打开过，会自动退回本地缓存。
            </p>
            <div className="load-error__actions">
              <FilledButton onClick={reload}>重新加载</FilledButton>
              <TextButton onClick={() => window.location.reload()}>刷新页面</TextButton>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="app" aria-busy="true">
        <div className="main">
          <header className="topbar topbar--raised">
            <div className="topbar__title">
              <h1>国内大模型价格速查</h1>
              <span>正在加载价格数据…</span>
            </div>
          </header>
          <div className="content">
            <div className="catalog-layout">
              <aside className="filter-sidebar" aria-hidden="true">
                <div className="skeleton skeleton--rail" />
              </aside>
              <div className="catalog-main">
                <div className="skeleton skeleton--search" />
                <div className="grid" aria-hidden="true">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <div className="skeleton" key={index} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <nav className="rail" aria-label="主导航">
        <div className="rail__logo">
          <Icon name="pricing" size={24} />
        </div>
        <button
          type="button"
          className="rail__item"
          aria-current={page === 'pricing' ? 'page' : undefined}
          onClick={() => setPage('pricing')}
        >
          <span className="rail__pill">
            <Icon name="grid" size={22} />
          </span>
          价格速查
        </button>
        <button
          type="button"
          className="rail__item"
          aria-current={page === 'leaderboard' ? 'page' : undefined}
          onClick={() => setPage('leaderboard')}
        >
          <span className="rail__pill">
            <Icon name="pricing" size={22} />
          </span>
          排行榜
        </button>
        {HAS_CHANGES ? (
          <button
            type="button"
            className="rail__item"
            aria-current={page === 'changes' ? 'page' : undefined}
            onClick={() => setPage('changes')}
          >
            <span className="rail__pill">
              <Icon name="refresh" size={22} />
            </span>
            调价动态
          </button>
        ) : null}
        <button
          type="button"
          className="rail__item"
          aria-current={page === 'plans' ? 'page' : undefined}
          onClick={() => setPage('plans')}
        >
          <span className="rail__pill">
            <Icon name="tag" size={22} />
          </span>
          套餐价格
        </button>
        <button
          type="button"
          className="rail__item"
          aria-current={page === 'settings' ? 'page' : undefined}
          onClick={() => setPage('settings')}
        >
          <span className="rail__pill">
            <Icon name="settings" size={22} />
          </span>
          设置
        </button>
        <span className="rail__spacer" />
      </nav>

      <div className="main">
        <header className={`topbar${scrolled ? ' topbar--raised' : ''}`}>
          <div className="topbar__title">
            <h1>
              {page === 'settings'
                ? '设置'
                : page === 'leaderboard'
                  ? 'AA 排行榜'
                  : page === 'changes'
                    ? '调价动态'
                    : page === 'plans'
                      ? '订阅套餐价格对比'
                      : '国内大模型价格速查'}
            </h1>
            <span>
              价格数据更新于 {formatDateTime(dataset.generatedAt).slice(0, 10)} · 每周自动抓取
            </span>
          </div>
          <div className="topbar__actions">
            <IconButton
              aria-label="设置"
              onClick={() => setPage(page === 'settings' ? 'pricing' : 'settings')}
              selected={page === 'settings'}
            >
              <Icon name="settings" size={20} className="ic--20" />
            </IconButton>
          </div>
        </header>

        {fromCache ? (
          <div className="notice notice--warn" role="status">
            <Icon name="alert" size={16} className="ic--sm" />
            <span>当前显示的是本地缓存的价格，可能落后于线上版本。</span>
            <TextButton onClick={reload}>重新获取</TextButton>
          </div>
        ) : null}

        <div className="content">
          {page === 'leaderboard' ? (
            <Suspense fallback={PAGE_FALLBACK}>
              <LeaderboardPage
                aa={aa}
                matches={aaEntryMatches}
                onOpenModel={(model) => {
                  const sameKey = views.filter((item) => canonicalKey(item) === canonicalKey(model));
                  setActiveGroup(sameKey.length > 1 ? groupViews(sameKey)[0] : singleGroup(model));
                }}
              />
            </Suspense>
          ) : page === 'changes' && HAS_CHANGES ? (
            <Suspense fallback={PAGE_FALLBACK}>
              <ChangesPage
                onOpenModel={(name) => {
                  setQuery(name);
                  setPage('pricing');
                  window.scrollTo({ top: 0 });
                }}
              />
            </Suspense>
          ) : page === 'plans' ? (
            <Suspense fallback={PAGE_FALLBACK}>
              <PlansPage
                usdCnyRate={settings.usdCnyRate}
                showCny={settings.plansShowCny}
                onToggleShowCny={(value) => patchSettings({ plansShowCny: value })}
                showNotes={settings.plansShowNotes}
                onToggleShowNotes={(value) => patchSettings({ plansShowNotes: value })}
                showReviews={settings.plansShowReviews}
                onToggleShowReviews={(value) => patchSettings({ plansShowReviews: value })}
              />
            </Suspense>
          ) : page === 'settings' ? (
            <Suspense fallback={PAGE_FALLBACK}>
              <SettingsPage
                settings={settings}
                modelCount={dataset.models.length}
                vendorCount={dataset.vendors.length}
                datasetGeneratedAt={dataset.generatedAt}
                overseasVendorNames={overseasVendors.map((vendor) => vendor.name)}
                aaModelCount={aa.models.length}
                aaFetchedAt={aa.fetchedAt}
                onPatch={patchSettings}
                onClear={() => {
                  clearLocalData();
                  window.location.reload();
                }}
                onToast={toast}
              />
            </Suspense>
          ) : (
            <>
              <div className="catalog-layout">
                <aside className={`filter-sidebar${filterOpen ? ' filter-sidebar--open' : ''}`} aria-label="筛选器">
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

                    <section className="filter-group" aria-label="模型类型">
                      <h3 className="filter-group__title">类型</h3>
                      <div className="filter-group__chips">
                        {CATEGORIES.map((item) => (
                          <FilterChip
                            key={item.value}
                            label={item.label}
                            selected={category === item.value}
                            onClick={() => setCategory(item.value)}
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
                          selected={familyFilter.length === 0}
                          onClick={() => setFamilyFilter([])}
                        />
                        {mainFamilies.map(([family, count]) => (
                          <FilterChip
                            key={family}
                            label={`${family} ${count}`}
                            selected={familyFilter.includes(family)}
                            onClick={() => toggleFamily(family)}
                          >
                            <ChipBrand slot="icon" icon={family} name={family} fallbackLabel={family.slice(0, 2)} />
                            <ChipBrand slot="selected-icon" icon={family} name={family} fallbackLabel={family.slice(0, 2)} />
                          </FilterChip>
                        ))}
                        {otherFamilies.length ? (
                          <FilterChip
                            label={`其他 ${otherFamilyCount}`}
                            selected={otherFamilies.every(([family]) => familyFilter.includes(family))}
                            onClick={toggleOtherFamilies}
                          />
                        ) : null}
                      </div>
                    </section>

                    <section className="filter-group" aria-label="官方直营筛选">
                      <h3 className="filter-group__title">
                        官方直营
                        <small>{officialVendors.length} 家 · 多选</small>
                      </h3>
                      <div className="filter-group__chips">
                        <FilterChip
                          label="全部"
                          selected={officialVendors.every((vendor) => !vendorFilter.includes(vendor.id))}
                          onClick={() => clearVendorGroup(officialVendors)}
                        />
                        {officialVendors.map((vendor) => (
                          <FilterChip
                            key={vendor.id}
                            label={`${vendor.name.split(' ')[0]} ${vendorStats.get(vendor.id) ?? 0}`}
                            selected={vendorFilter.includes(vendor.id)}
                            onClick={() => toggleVendor(vendor.id)}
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

                    <section className="filter-group" aria-label="聚合平台筛选">
                      <h3 className="filter-group__title">
                        聚合平台
                        <small>{platformVendors.length} 家 · 多选</small>
                      </h3>
                      <div className="filter-group__chips">
                        <FilterChip
                          label="全部"
                          selected={platformVendors.every((vendor) => !vendorFilter.includes(vendor.id))}
                          onClick={() => clearVendorGroup(platformVendors)}
                        />
                        {platformVendors.map((vendor) => (
                          <FilterChip
                            key={vendor.id}
                            label={`${vendor.name.split(' ')[0]} ${vendorStats.get(vendor.id) ?? 0}`}
                            selected={vendorFilter.includes(vendor.id)}
                            onClick={() => toggleVendor(vendor.id)}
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
                            selected={priceBands.includes(band.value)}
                            onClick={() => togglePriceBand(band.value)}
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
                            selected={sizeBands.includes(band.value)}
                            onClick={() => toggleSizeBand(band.value)}
                          />
                        ))}
                      </div>
                    </section>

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
                            selected={tagFilter.includes(tag.value)}
                            onClick={() => toggleTag(tag.value)}
                          />
                        ))}
                      </div>
                    </section>

                    <section className="filter-group" aria-label="其他选项">
                      <h3 className="filter-group__title">其他</h3>
                      <div className="filter-group__chips">
                        {vendorFilter.length === 0 ? (
                          <FilterChip
                            label="同款合并"
                            selected={mergeSame}
                            onClick={() => setMergeSame((prev) => !prev)}
                          />
                        ) : null}
                      </div>
                    </section>
                  </div>

                  <div className="filter-sidebar__foot">
                    <span className="filter-sidebar__foot-count">
                      共 <strong>{groups.length}</strong> 款匹配
                    </span>
                    <FilledButton onClick={() => setFilterOpen(false)}>查看结果</FilledButton>
                  </div>
                </aside>

                <div className="catalog-main">
                  <div className="search-region">
                    <OutlinedTextField
                      ref={searchRef}
                      className="search-field"
                      value={query}
                      placeholder="请输入模型名称、model id 或标签"
                      onInput={(event: Event) => setQuery((event.target as HTMLInputElement).value)}
                      aria-label="搜索模型"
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

                  <div className="stats stats--strip">
                <div className="stat">
                  <div className="stat__label">
                    <Icon name="grid" size={12} className="ic--sm" />
                    收录模型
                  </div>
                  <div className="stat__value">
                    {allGroups.length}
                    <small>款</small>
                  </div>
                  <div className="stat__sub">共 {views.length} 个在售条目</div>
                </div>
                <div className="stat">
                  <div className="stat__label">
                    <Icon name="cloud" size={12} className="ic--sm" />
                    接入平台
                  </div>
                  <div className="stat__value">
                    {dataset.vendors.length}
                    <small>家</small>
                  </div>
                  <div className="stat__sub">官方与聚合平台</div>
                </div>
                <div className="stat">
                  <div className="stat__label">
                    <Icon name="arrow-down" size={12} className="ic--sm" />
                    最低输入价
                  </div>
                  <div className="stat__value">
                    {cheapest ? formatPrice(cheapest.inputPerM) : '—'}
                    <small>{settings.displayUnit === 'per_1k_tokens' ? '元/K' : '元/M'}</small>
                  </div>
                  <div className="stat__sub">{cheapest ? cheapest.name : '暂无付费模型'}</div>
                </div>
                <div className="stat">
                  <div className="stat__label">
                    <Icon name="arrow-up" size={12} className="ic--sm" />
                    最低输出价
                  </div>
                  <div className="stat__value">
                    {minOutput === null ? '—' : formatPrice(minOutput)}
                    <small>{settings.displayUnit === 'per_1k_tokens' ? '元/K' : '元/M'}</small>
                  </div>
                  <div className="stat__sub">全平台最低输出单价</div>
                </div>
              </div>

              <div className="result-bar result-bar--slim">
                <span className="result-bar__count">
                  共 {groups.length} 款
                  {merged && groups.length !== filtered.length ? (
                    <span className="result-bar__sub">（{filtered.length} 个在售条目）</span>
                  ) : null}
                </span>
                {hasFilter ? (
                  <TextButton onClick={resetFilters}>
                    重置筛选
                  </TextButton>
                ) : (
                  <span className="result-bar__hint">按官方定价页人工核对，点击卡片看分档与来源</span>
                )}
                <span className="result-bar__spacer" />
                <div className="view-toggle" role="group" aria-label="展示方式">
                  <button
                    type="button"
                    className={catalogView === 'card' ? 'is-on' : undefined}
                    aria-pressed={catalogView === 'card'}
                    title="卡片视图"
                    onClick={() => setCatalogView('card')}
                  >
                    <Icon name="grid" size={16} className="ic--sm" />
                  </button>
                  <button
                    type="button"
                    className={catalogView === 'table' ? 'is-on' : undefined}
                    aria-pressed={catalogView === 'table'}
                    title="表格视图"
                    onClick={() => setCatalogView('table')}
                  >
                    <Icon name="table" size={16} className="ic--sm" />
                  </button>
                  <button
                    type="button"
                    className={catalogView === 'icon' ? 'is-on' : undefined}
                    aria-pressed={catalogView === 'icon'}
                    title="图标视图"
                    onClick={() => setCatalogView('icon')}
                  >
                    <Icon name="apps" size={16} className="ic--sm" />
                  </button>
                </div>
                <div className="sort-control">
                  <Icon name="sort" size={16} className="ic--sm" />
                  <select
                    value={sort}
                    onChange={(event) => setSort(event.target.value as SortKey)}
                    aria-label="排序方式"
                  >
                    {SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <Icon name="chevron-down" size={16} className="ic--sm" />
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="empty">
                  <div className="empty__art">
                    <Icon name="search" size={36} />
                  </div>
                  <h3>没有匹配的模型</h3>
                  <p>换个关键词，或清空厂商 / 类型筛选再看看。</p>
                  <TextButton onClick={resetFilters}>
                    清空全部筛选
                  </TextButton>
                </div>
              ) : catalogView === 'table' ? (
                <ModelTable
                  groups={visibleGroups}
                  unit={settings.displayUnit}
                  metrics={aaMetrics}
                  compareIds={compareIds}
                  sort={sort}
                  onSort={setSort}
                  onOpen={setActiveGroup}
                  onToggleCompare={toggleCompare}
                />
              ) : catalogView === 'icon' ? (
                <ModelIconGrid groups={visibleGroups} unit={settings.displayUnit} onOpen={setActiveGroup} />
              ) : (
                <div className="grid">
                  {visibleGroups.map((group) => (
                    <ModelCard
                      key={group.key}
                      group={group}
                      unit={settings.displayUnit}
                      minInput={minInputBar}
                      maxInput={maxInput}
                      minOutput={minOutputBar}
                      maxOutput={maxOutput}
                      inCompare={compareIds.includes(group.primary.id)}
                      onOpen={setActiveGroup}
                      onTagClick={handleTagClick}
                      onToggleCompare={toggleCompare}
                      metric={aaMetrics.get(group.primary.id)}
                    />
                  ))}
                </div>
              )}

              {hasMore ? (
                <div className="load-more" ref={loadMoreRef}>
                  <button
                    type="button"
                    className="load-more__button"
                    onClick={() => setRenderLimit((prev) => prev + PAGE_SIZE)}
                  >
                    加载更多
                  </button>
                  <span className="load-more__hint">
                    已显示 {visibleGroups.length} / {groups.length} 款
                  </span>
                </div>
              ) : null}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mnav">
        <NavigationBar
          activeIndex={MOBILE_TABS.indexOf(page)}
          onNavigationBarActivated={(event: Event) => {
            const index = (event as CustomEvent<{ activeIndex: number }>).detail.activeIndex;
            setPage(MOBILE_TABS[index] ?? 'pricing');
          }}
        >
          <NavigationTab label="价格">
            <Icon slot="inactive-icon" name="grid" size={22} />
            <Icon slot="active-icon" name="grid" size={22} />
          </NavigationTab>
          <NavigationTab label="排行榜">
            <Icon slot="inactive-icon" name="pricing" size={22} />
            <Icon slot="active-icon" name="pricing" size={22} />
          </NavigationTab>
          {HAS_CHANGES ? (
            <NavigationTab label="调价">
              <Icon slot="inactive-icon" name="refresh" size={22} />
              <Icon slot="active-icon" name="refresh" size={22} />
            </NavigationTab>
          ) : null}
          <NavigationTab label="套餐">
            <Icon slot="inactive-icon" name="tag" size={22} />
            <Icon slot="active-icon" name="tag" size={22} />
          </NavigationTab>
          <NavigationTab label="设置">
            <Icon slot="inactive-icon" name="settings" size={22} />
            <Icon slot="active-icon" name="settings" size={22} />
          </NavigationTab>
        </NavigationBar>
      </div>

      <CompareTray
        groups={compareGroups}
        unit={settings.displayUnit}
        metrics={aaMetrics}
        onRemove={(id) => setCompareIds((prev) => prev.filter((item) => item !== id))}
        onClear={() => setCompareIds([])}
      />

      {showTop ? (
        <button
          type="button"
          className="to-top"
          aria-label="回到顶部"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <Icon name="arrow-up-circle" size={22} className="ic--20" />
        </button>
      ) : null}

      <ModelSheet
        group={activeGroup}
        unit={settings.displayUnit}
        onClose={() => setActiveGroup(null)}
        onCopy={handleCopy}
        onShare={handleShare}
      />

      {snack ? (
        <div className="snackbar" role="status" key={snack.id}>
          <span className="snackbar__text">{snack.message}</span>
          <TextButton onClick={() => setSnack(null)}>关闭</TextButton>
        </div>
      ) : null}
    </div>
  );
}
