import type {
  DisplayUnit,
  ModelEntry,
  ModelGroup,
  ModelView,
  PriceTier,
  PriceUnit,
  PricingDataset,
  ThemeMode,
  Vendor,
} from '../types';

/** 单位换算系数（换算到 每百万 tokens） */
const UNIT_TO_PER_M: Record<PriceUnit, number> = {
  per_1m_tokens: 1,
  per_1k_tokens: 1000,
  per_call: 1,
};

/** 把任意单位的价格归一化到「元 / 百万 tokens」 */
export function toPerMillion(price: number | null | undefined, unit: PriceUnit = 'per_1m_tokens'): number | null {
  if (price === null || price === undefined || Number.isNaN(price)) return null;
  return price * UNIT_TO_PER_M[unit];
}

/** 归一化价格换算成目标展示单位 */
export function fromPerMillion(perM: number | null | undefined, unit: DisplayUnit): number | null {
  if (perM === null || perM === undefined) return null;
  return unit === 'per_1k_tokens' ? perM / 1000 : perM;
}

/** 金额格式化：按量级自动保留小数位 */
export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  if (value === 0) return '0';
  if (value >= 100) return value.toFixed(0);
  if (value >= 10) return trimZeros(value.toFixed(2));
  if (value >= 1) return trimZeros(value.toFixed(2));
  if (value >= 0.1) return trimZeros(value.toFixed(3));
  return trimZeros(value.toFixed(4));
}

function trimZeros(input: string): string {
  return input.replace(/\.?0+$/, '');
}

/** 单位短标签 */
export function unitLabel(unit: DisplayUnit | PriceUnit): string {
  if (unit === 'per_1k_tokens') return '元 / 千 tokens';
  if (unit === 'per_call') return '元 / 次调用';
  return '元 / 百万 tokens';
}

/** 上下文长度可读化 */
export function formatContext(tokens: number | null | undefined): string {
  if (!tokens) return '—';
  if (tokens >= 1000000) return `${trimZeros((tokens / 1000000).toFixed(2))}M`;
  if (tokens >= 1000) return `${Math.round(tokens / 1000)}K`;
  return String(tokens);
}

/** 时间戳格式化 */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 单个时段区间，单位为当天分钟数 */
interface TimeWindow {
  start: number;
  end: number;
}

/** 一条分档条件解析出的时段规则 */
interface TimeRule {
  windows: TimeWindow[];
  /** 条件为「上述时段之外」时取反 */
  invert: boolean;
  /** 周末全天命中 */
  weekendAllDay: boolean;
  /** 法定节假日全天命中 */
  holidayAllDay: boolean;
}

/** 中国法定节假日（2026–2027，依据国务院办公厅节假日安排通知） */
const CN_HOLIDAYS = new Set([
  '2026-01-01', '2026-01-02', '2026-01-03',
  '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19',
  '2026-02-20', '2026-02-21', '2026-02-22', '2026-02-23',
  '2026-04-04', '2026-04-05', '2026-04-06',
  '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05',
  '2026-06-19', '2026-06-20', '2026-06-21',
  '2026-09-25', '2026-09-26', '2026-09-27',
  '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07',
  '2027-01-01', '2027-01-02', '2027-01-03',
  '2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09',
  '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13',
  '2027-04-03', '2027-04-04', '2027-04-05',
  '2027-05-01', '2027-05-02', '2027-05-03', '2027-05-04', '2027-05-05',
  '2027-06-09',
  '2027-09-15',
  '2027-10-01', '2027-10-02', '2027-10-03', '2027-10-04', '2027-10-05', '2027-10-06', '2027-10-07',
]);

/** 调休上班的周末，按工作日计算 */
const CN_MAKEUP_WORKDAYS = new Set([
  '2026-01-04', '2026-02-14', '2026-02-28', '2026-05-09', '2026-09-20', '2026-10-10',
  '2027-01-31', '2027-02-14', '2027-05-08', '2027-09-26', '2027-10-09',
]);

function localDateKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 把「9点」「2点～8点」等写法统一成时钟格式 */
function normalizeClockText(condition: string): string {
  return condition
    .replace(/：/g, ':')
    .replace(/(\d{1,2})\s*[点時时]\s*(?:(\d{1,2})\s*分?)?/g, (_, hour: string, minute?: string) => `${hour}:${minute ?? '00'}`)
    .replace(/[–—~～−]/g, '-')
    .replace(/次日/g, '');
}

/** 解析分档条件中的时段；纯长度/批量档位返回 null */
function parseTimeRule(condition: string): TimeRule | null {
  if (!condition) return null;
  const text = normalizeClockText(condition);
  const marks = [...text.matchAll(/(\d{1,2}):(\d{2})/g)]
    .map((match) => Number(match[1]) * 60 + Number(match[2]))
    .filter((minutes) => minutes >= 0 && minutes < 24 * 60);
  if (marks.length < 2) return null;
  const windows: TimeWindow[] = [];
  for (let index = 0; index + 1 < marks.length; index += 2) {
    windows.push({ start: marks[index], end: marks[index + 1] });
  }
  return {
    windows,
    invert: /之外|以外/.test(condition),
    weekendAllDay: /周末全天/.test(condition),
    holidayAllDay: /法定节假日|节假日/.test(condition),
  };
}

function inWindow(minutes: number, window: TimeWindow): boolean {
  if (window.start === window.end) return true;
  return window.start < window.end
    ? minutes >= window.start && minutes < window.end
    : minutes >= window.start || minutes < window.end;
}

function timeRuleMatches(rule: TimeRule, now: Date): boolean {
  const key = localDateKey(now);
  const holiday = CN_HOLIDAYS.has(key);
  const makeupWorkday = CN_MAKEUP_WORKDAYS.has(key);
  if (rule.holidayAllDay && holiday) return true;
  const weekend = now.getDay() === 0 || now.getDay() === 6;
  if (rule.weekendAllDay && weekend && !makeupWorkday) return true;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const inside = rule.windows.some((window) => inWindow(minutes, window));
  return rule.invert ? !inside : inside;
}

/** 是否为按时段计费的分档 */
export function isTimeTier(tier: PriceTier): boolean {
  return parseTimeRule(tier.condition) !== null;
}

/** 条目是否包含按时段计费的分档 */
export function hasTimeTier(view: { tiers?: PriceTier[] }): boolean {
  return Boolean(view.tiers?.some(isTimeTier));
}

/** 当前时刻命中的时间分档 */
function pickActiveTier(tiers: PriceTier[] | undefined, now: Date): PriceTier | null {
  for (const tier of tiers ?? []) {
    const rule = parseTimeRule(tier.condition);
    if (rule && timeRuleMatches(rule, now)) return tier;
  }
  return null;
}

/** 计算加权综合成本，用于「性价比」排序（输入:输出 按 3:1 估算） */
export function blendedCost(inputPerM: number | null, outputPerM: number | null): number | null {
  if (inputPerM === null && outputPerM === null) return null;
  return (inputPerM ?? 0) * 0.75 + (outputPerM ?? 0) * 0.25;
}

/** 数据集 -> 含厂商信息的视图模型（价格按 now 所在时段取值） */
export function buildViews(dataset: PricingDataset, now: Date = new Date()): ModelView[] {
  const vendorMap = new Map<string, Vendor>(dataset.vendors.map((v) => [v.id, v]));
  const views: ModelView[] = [];
  for (const model of dataset.models) {
    const vendor = vendorMap.get(model.vendorId);
    if (!vendor) continue;
    const activeTier = pickActiveTier(model.tiers, now);
    const inputPerM = model.free ? 0 : toPerMillion(activeTier?.input ?? model.input, activeTier?.unit ?? model.unit);
    const outputPerM = model.free ? 0 : toPerMillion(activeTier?.output ?? model.output, activeTier?.unit ?? model.unit);
    const cachedPerM = model.free
      ? 0
      : toPerMillion(activeTier?.cachedInput ?? model.cachedInput ?? null, activeTier?.unit ?? model.unit);
    const { displayName, variants } = splitVariantName(model.name);
    views.push({
      ...model,
      vendor,
      inputPerM,
      outputPerM,
      cachedPerM,
      blendedPerM: blendedCost(inputPerM, outputPerM),
      sourceLabel: sourceLabelOf(model.sourceUrl ?? vendor.pricingUrl),
      sourceUrl: model.sourceUrl ?? vendor.pricingUrl,
      displayName,
      variants,
      activeTier,
    });
  }
  return views;
}

function sourceLabelOf(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return host;
  } catch {
    return '来源';
  }
}

/** 分档价格的单位归一化展示值 */
export function tierPerM(tier: PriceTier, field: 'input' | 'cachedInput' | 'output'): number | null {
  const raw = tier[field];
  if (raw === null || raw === undefined) return null;
  return toPerMillion(raw, tier.unit ?? 'per_1m_tokens');
}

/** 搜索匹配：模型名 / 模型 ID / 别名 / 标签 / 厂商标识 */
export function matchQuery(view: ModelView, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    view.name,
    view.modelId,
    view.vendor.name,
    view.originVendor ?? '',
    ...(view.aliases ?? []),
    ...(view.tags ?? []),
  ]
    .join(' ')
    .toLowerCase();
  return q.split(/\s+/).every((token) => haystack.includes(token));
}

export const THEME_LABEL: Record<ThemeMode, string> = {
  system: '跟随系统',
  light: '浅色',
  dark: '深色',
};

/** 复制到剪贴板，兼容非安全上下文 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/* ============================================================
   同款合并：跨平台价格对比
   ============================================================ */

/** 名称中的版本描述，展示时剥离为独立标注 */
const VARIANT_WORDS = [
  '经济版',
  '经济型',
  '正式版',
  '标准版',
  '旗舰版',
  '原厂直供',
  '官方直供',
  '免费版',
  '预览版',
  '体验版',
];

/**
 * 拆分名称中的版本描述
 * 例如「DeepSeek-V4.1-Flash经济版」→ 展示名「DeepSeek-V4.1-Flash」+ 标注「经济版」
 */
export function splitVariantName(raw: string): { displayName: string; variants: string[] } {
  let base = raw.trim();
  const variants: string[] = [];
  for (let matched = true; matched; ) {
    matched = false;
    for (const word of VARIANT_WORDS) {
      const pattern = new RegExp(`[\\s·\\-_/]*${word}\\s*$`);
      if (!pattern.test(base)) continue;
      const next = base.replace(pattern, '').trim();
      if (!next) continue;
      base = next;
      variants.unshift(word);
      matched = true;
      break;
    }
  }
  return { displayName: base || raw.trim(), variants };
}

/** 是否为经济版条目 */
function isEconomyVariant(variants: string[]): boolean {
  return variants.some((variant) => /经济|economy|eco/i.test(variant));
}

/** 匹配时忽略的版本 / 营销修饰词 */
const KEY_NOISE = [
  'free',
  'preview',
  'latest',
  'beta',
  'exp',
  'default',
  'fallback',
  'thinking',
  'nonthinking',
  'eco',
  'economy',
  '正式版',
  '稳定版',
  '限时',
  '即将下线',
];

/**
 * 归一化模型名作为同款判定键
 * 去掉括号补充说明、路径前缀、日期快照后缀与修饰词后只保留字母数字，
 * 因此 DeepSeek-V4.1-Flash、deepseek-v4-1-flash、DeepSeek V4.1 Flash 1017 视为同款，
 * GLM-5.3 与 GLM-5.3-Flash 仍保持区分
 */
export function canonicalKey(view: ModelView): string {
  const candidates = [view.name, view.modelId.split('/').pop() ?? ''];
  for (const candidate of candidates) {
    const key = normalizeKey(candidate);
    if (key) return key;
  }
  return `id:${view.id}`;
}

function normalizeKey(raw: string): string {
  let key = raw.toLowerCase();
  if (!key.trim()) return '';
  key = key.split('/').pop() ?? key;
  key = key.replace(/[（(\[][^）)\]]*[）)\]]/g, '-');
  // 空格、点、下划线等一律视为分隔符，便于识别被空格隔开的日期快照
  key = key.replace(/[^a-z0-9]+/g, '-');
  key = key.replace(/(^|-)(?:\d{4}|\d{6}|\d{8})(?=-|$)/g, '$1');
  key = key.replace(new RegExp(`(^|-)(${KEY_NOISE.join('|')})(?=-|$)`, 'g'), '$1');
  key = key.replace(/[^a-z0-9]/g, '');
  return key.length >= 3 ? key : '';
}

/** 综合价升序，无价格的排最后 */
function priceAsc(a: ModelView, b: ModelView): number {
  const av = a.blendedPerM ?? Number.POSITIVE_INFINITY;
  const bv = b.blendedPerM ?? Number.POSITIVE_INFINITY;
  if (av !== bv) return av - bv;
  return (a.inputPerM ?? Number.POSITIVE_INFINITY) - (b.inputPerM ?? Number.POSITIVE_INFINITY);
}

/** 原厂品牌别名，用于把模型品牌匹配到对应供应商 */
const OFFICIAL_VENDOR_ALIASES: Record<string, string[]> = {
  deepseek: ['deepseek'],
  aliyun: ['qwen', '千问', '通义'],
  zhipu: ['glm', '智谱'],
  kimi: ['kimi', '月之暗面'],
  minimax: ['minimax'],
  hunyuan: ['hy', 'hunyuan', '混元'],
  doubao: ['doubao', 'seed', '豆包', '字节跳动'],
  baidu: ['ernie', '文心', '百度'],
  stepfun: ['step', '阶跃星辰'],
  baichuan: ['baichuan', '百川'],
  lingyiwanwu: ['yi', '零一万物'],
  sensenova: ['sensenova', '商汤'],
  mimo: ['mimo', '小米'],
};

function normalizeBrand(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
}

/** 判断供应商是否为当前模型的原厂 */
export function isOfficialSupplier(view: ModelView): boolean {
  if (view.vendor.badge !== '官方直营') return false;
  const hints = [view.name, view.modelId, ...(view.aliases ?? [])]
    .map(normalizeBrand)
    .filter(Boolean);
  if (!hints.length) return false;
  const aliases = OFFICIAL_VENDOR_ALIASES[view.vendorId] ?? [
    view.vendorId,
    view.vendor.shortName,
    view.vendor.name,
  ];
  return aliases.some((alias) => {
    const value = normalizeBrand(alias);
    return value.length >= 2 && hints.some((hint) => hint.includes(value));
  });
}

/** 取组内最低综合价，无价格时返回空 */
export function lowestBlended(entries: ModelView[]): number | null {
  const prices = entries
    .map((entry) => entry.blendedPerM)
    .filter((price): price is number => price !== null);
  return prices.length ? Math.min(...prices) : null;
}

/** 判断条目是否属于并列最低价 */
export function isLowestBlended(entry: ModelView, entries: ModelView[]): boolean {
  const lowest = lowestBlended(entries);
  return (
    lowest !== null && entry.blendedPerM !== null && Math.abs(entry.blendedPerM - lowest) < 1e-9
  );
}

/** 同价条目中优先选择原厂供应商，作为卡片与详情头展示项 */
export function preferredDisplay(entries: ModelView[], fallback: ModelView): ModelView {
  return entries.find((entry) => isLowestBlended(entry, entries) && isOfficialSupplier(entry)) ?? fallback;
}

/** 组内统一的展示名：取出现次数最多的名称，其次优先原厂条目 */
function pickLabel(entries: ModelView[]): string {
  const stats = new Map<string, { count: number; official: boolean; first: number }>();
  entries.forEach((entry, index) => {
    const current = stats.get(entry.displayName);
    if (current) {
      current.count += 1;
      return;
    }
    stats.set(entry.displayName, {
      count: 1,
      official: isOfficialSupplier(entry),
      first: index,
    });
  });
  const [best] = [...stats.entries()].sort((a, b) => {
    if (b[1].count !== a[1].count) return b[1].count - a[1].count;
    if (a[1].official !== b[1].official) return a[1].official ? -1 : 1;
    return a[1].first - b[1].first;
  });
  return best?.[0] ?? entries[0].displayName;
}

/** 比价表条目：每个平台按版本各保留最便宜的一条，普通版与经济版并列展示 */
function buildCompareEntries(entries: ModelView[]): ModelView[] {
  const seen = new Set<string>();
  const rows: ModelView[] = [];
  for (const entry of entries) {
    const key = `${entry.vendorId}:${isEconomyVariant(entry.variants) ? 'economy' : 'standard'}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(entry);
  }
  return rows.sort(priceAsc);
}

/** 把同款模型合并成一组，组内最低价条目作为主展示 */
export function groupViews(views: ModelView[]): ModelGroup[] {
  const buckets = new Map<string, ModelView[]>();
  for (const view of views) {
    const key = view.free ? `free:${view.id}` : canonicalKey(view);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(view);
    else buckets.set(key, [view]);
  }

  const groups: ModelGroup[] = [];
  for (const [key, bucket] of buckets) {
    const entries = [...bucket].sort(priceAsc);
    const perVendor: ModelView[] = [];
    for (const entry of entries) {
      if (!perVendor.some((item) => item.vendorId === entry.vendorId)) perVendor.push(entry);
    }
    const blended = entries
      .map((item) => item.blendedPerM)
      .filter((value): value is number => value !== null);
    groups.push({
      key,
      primary: entries[0],
      display: preferredDisplay(entries, entries[0]),
      label: pickLabel(entries),
      entries,
      perVendor,
      compareEntries: buildCompareEntries(entries),
      vendorCount: perVendor.length,
      maxBlended: blended.length ? Math.max(...blended) : null,
    });
  }
  return groups;
}

/** 单条目包成只含一条的分组，便于统一渲染 */
export function singleGroup(view: ModelView): ModelGroup {
  return {
    key: `single:${view.id}`,
    primary: view,
    display: view,
    label: view.displayName,
    entries: [view],
    perVendor: [view],
    compareEntries: [view],
    vendorCount: 1,
    maxBlended: view.blendedPerM,
  };
}

/** 未使用的类型占位导出，保证 ModelEntry 在本模块被引用 */
export type { ModelEntry };
