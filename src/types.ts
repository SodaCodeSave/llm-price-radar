/** 价格计费单位 */
export type PriceUnit = 'per_1m_tokens' | 'per_1k_tokens' | 'per_call';

/** 模型分类 */
export type ModelCategory = 'chat' | 'reasoning' | 'code' | 'vision' | 'multimodal' | 'embedding';

/** 分档价格：区间条件 + 该区间单价 */
export interface PriceTier {
  condition: string;
  input?: number | null;
  cachedInput?: number | null;
  output?: number | null;
  unit?: PriceUnit;
}

/** 元数据字段的置信度与来源 */
export interface MetaConfidence {
  confidence: 'high' | 'medium' | 'low';
  sources: string[];
}

/** AI 补充的模型画像 */
export interface AiMeta {
  params: (MetaConfidence & { totalB: number | null; activeB: number | null }) | null;
  reasoning: (MetaConfidence & { supported: boolean | null }) | null;
  strengths: (MetaConfidence & { values: string[] }) | null;
  capabilities: (MetaConfidence & { values: string[] }) | null;
  tier: (MetaConfidence & { value: string | null }) | null;
  summary: string;
}

/** 平台支持的请求协议，只代表请求结构兼容，不代表工具调用/JSON/流式等能力一致 */
export type ApiCompat = 'openai' | 'anthropic' | 'gemini' | 'native';

/** 厂商元信息 */
export interface Vendor {
  id: string;
  name: string;
  shortName: string;
  color: string;
  homepage: string;
  pricingUrl: string;
  apiKeysUrl?: string;
  keyHint?: string;
  note?: string;
  /** LobeHub Icons 图标名 */
  icon?: string;
  /** 平台性质标签，如「官方直营」「聚合平台」 */
  badge?: string;
  /** 平台地区，overseas 可被设置页统一隐藏 */
  region?: 'domestic' | 'overseas';
  /** SDK 使用的 API 基址，含或不含 /v1 按官方文档原样记录 */
  apiBase?: string;
  /** 基址差异、地域限制与能力边界说明 */
  apiBaseNote?: string;
  /** Anthropic 协议的独立基址 */
  anthropicBase?: string;
  /** Chat Completions 路径，缺省时由基址推导 */
  chatPath?: string;
  /** Anthropic Messages 路径，缺省时由基址推导 */
  messagesPath?: string;
  compat?: ApiCompat[];
  authScheme?: string;
  docsUrl?: string;
  sdk?: string[];
  /** 最近一次人工核对官方接入文档的日期 */
  apiVerifiedAt?: string;
}

/** 单个模型的价格条目 */
export interface ModelEntry {
  id: string;
  vendorId: string;
  name: string;
  modelId: string;
  aliases?: string[];
  originVendor?: string;
  /** 图标品牌名，优先于厂商图标 */
  iconBrand?: string;
  contextLength?: number | null;
  maxOutput?: number | null;
  category?: ModelCategory;
  input: number | null;
  cachedInput?: number | null;
  output: number | null;
  unit?: PriceUnit;
  free?: boolean;
  tiers?: PriceTier[];
  tags?: string[];
  aiMeta?: AiMeta | null;
  note?: string;
  sourceUrl?: string;
  /** 仅用于同厂商多端点的聚合平台，覆盖厂商默认基址 */
  apiBase?: string;
  updatedAt: string;
}

/** 整份价格数据集 */
export interface PricingDataset {
  schemaVersion: number;
  generatedAt: string;
  currency: string;
  vendors: Vendor[];
  models: ModelEntry[];
}

/** 供 UI 使用的合并视图 */
export interface ModelView extends ModelEntry {
  vendor: Vendor;
  inputPerM: number | null;
  outputPerM: number | null;
  cachedPerM: number | null;
  blendedPerM: number | null;
  sourceLabel: string;
  sourceUrl: string;
  /** 去掉版本描述后的展示名，如「DeepSeek-V4.1-Flash」 */
  displayName: string;
  /** 从名称中剥离的版本描述，如「经济版」「原厂直供」 */
  variants: string[];
  /** 当前时段命中的时间分档，未命中时为 null */
  activeTier: PriceTier | null;
}

/** 跨平台合并后的同款模型分组 */
export interface ModelGroup {
  key: string;
  /** 组内最低价条目，维持原有排序与指标口径 */
  primary: ModelView;
  /** 卡片与详情头展示条目，同价时优先原厂供应商 */
  display: ModelView;
  /** 组内统一的展示名，取组内出现最多的名称 */
  label: string;
  /** 组内全部条目，按综合价升序 */
  entries: ModelView[];
  /** 每个平台只保留最便宜的一条，按综合价升序 */
  perVendor: ModelView[];
  /** 比价表条目：每个平台按版本各保留最便宜的一条，便于并列展示普通版/经济版 */
  compareEntries: ModelView[];
  /** 覆盖的平台数 */
  vendorCount: number;
  /** 组内最高综合价，用于展示跨平台价差 */
  maxBlended: number | null;
}

export type SortKey = 'value' | 'blended' | 'input' | 'output' | 'context' | 'params' | 'updated';
export type DisplayUnit = 'per_1m_tokens' | 'per_1k_tokens';
export type ThemeMode = 'system' | 'light' | 'dark';

/** AA 排行榜中的单个模型 */
export interface AAEntry {
  id: string;
  name: string;
  shortName: string;
  creator: string;
  slug: string | null;
  intelligenceIndex: number | null;
  codingIndex?: number | null;
  mathIndex?: number | null;
  contextWindow: number | null;
  price1mInput: number | null;
  price1mOutput: number | null;
  cacheHitPrice?: number | null;
  outputSpeed: number | null;
  latencyFirstToken?: number | null;
  isReasoning: boolean;
  openWeights: boolean;
  parameters?: number | null;
  /** 幻觉率指标，越低越好 */
  omniscience?: number | null;
  /** AA 页面分项原始分（0~1），键名沿用 AA 的 benchmark slug */
  benchmarks?: Record<string, number | null> | null;
}

/** AA 排行榜数据集（快照或实时） */
export interface AADataset {
  schemaVersion: number;
  source: string;
  sourceUrl: string;
  fetchedAt: string;
  /** 评测分数最近一次发生变化的时间；抓取本身不代表榜单更新 */
  scoresUpdatedAt?: string | null;
  models: AAEntry[];
}

/** 合并到价格模型上的 AA 指标 */
export interface AAMetric {
  entry: AAEntry;
  /** 性价比指数 = 智能指数 / 综合价（美元/百万 tokens） */
  valueIndex: number | null;
  /** 在全部可匹配模型中的性价比名次（1 为最高） */
  valueRank: number | null;
  /** 智能指数在全部 AA 模型中的名次 */
  intelligenceRank: number | null;
}

/** 排行榜条目对应到的本地在售条目 */
export interface AAEntryMatch extends AAMetric {
  /** 匹配最可信、价格最低的在售条目 */
  model: ModelView;
}

export type LeaderboardSort =
  | 'intelligence'
  | 'overall'
  | 'value'
  | 'price'
  | 'context'
  | 'coding'
  | 'math'
  | 'speed'
  | 'ttft';

/** 评测榜来源，分数只在同一来源内比较 */
export type ScoreSource = 'aa' | 'lmarena';

/** AA Coding Agent Index 的单条 harness × 模型记录 */
export interface CodingAgentRow {
  id: string;
  /** harness（Codex、Claude Code、OpenCode 等） */
  agent: string | null;
  agentName: string | null;
  provider: string | null;
  model: string | null;
  /** 页面展示名，形如「Claude Code - Claude Fable 5.2 (Xhigh)」 */
  label: string | null;
  /** 多模型组合的路由 agent，分数不代表单一模型 */
  isRouter: boolean;
  /** Coding Agent Index 原始值 0~1 */
  index: number;
  costPerTask: number | null;
  agentSeconds: number | null;
  tokensPerTask: number | null;
  cacheHitRate: number | null;
  safetyRefusalRate: number | null;
  components: Record<string, { label: string; weight: number | null; reward: number | null }> | null;
}

/** AA Coding Agent 榜单快照 */
export interface CodingAgentDataset {
  schemaVersion: number;
  source: string;
  sourceUrl: string;
  fetchedAt: string;
  components: { key: string; label: string; weight: number | null }[] | null;
  rows: CodingAgentRow[];
}

/** 单个模型按来源归并后的能力分数 */
export interface CapabilityScores {
  intelligence: number | null;
  coding: number | null;
  math: number | null;
  speed: number | null;
  ttft: number | null;
  /** 每个维度实际使用的榜单来源 */
  sources: Partial<Record<'intelligence' | 'coding' | 'math' | 'speed' | 'ttft', ScoreSource>>;
  evaluatedAt: string | null;
}

/** LMArena 排行榜中的单个模型 */
export interface LMArenaEntry {
  key: string;
  name: string;
  organization: string;
  overall: number | null;
  coding: number | null;
  math: number | null;
  overallRank: number | null;
  codingRank: number | null;
  mathRank: number | null;
  votes: number | null;
  publishDate: string | null;
  variants: string[];
}

/** LMArena 排行榜离线快照 */
export interface LMArenaDataset {
  schemaVersion: number;
  source: string;
  sourceUrl: string;
  fetchedAt: string;
  publishDate: string | null;
  scoreScale: string;
  /** 全榜条目数；快照只保留本地能匹配的部分，名次分母要用这个 */
  totalModels?: number | null;
  models: LMArenaEntry[];
}

/** 订阅套餐条目（Plan 价格对比） */
export interface PlanEntry {
  id: string;
  vendorId: string;
  vendorName: string;
  /** LobeHub 图标名，缺省时用字母兜底 */
  icon?: string;
  /** 档位名，如 Lite / Pro / Max */
  plan: string;
  /** 面向人群的一句话描述 */
  audience?: string;
  currency: 'CNY' | 'USD';
  /** 标准月付价 */
  monthly: number;
  /** 季付折算月价 */
  quarterlyMonthly?: number;
  /** 年付折算月价 */
  yearlyMonthly?: number;
  /** 年付一次性总额 */
  yearlyTotal?: number;
  /** 是否按席位计价 */
  perSeat?: boolean;
  benefits: string[];
  models: string[];
  /** 可用模型总数（列表只展示代表项时用） */
  modelCount?: number;
  tools?: string[];
  badge?: string;
  note?: string;
  /** 备注的来源链接，缺省时沿用官方链接 */
  noteSourceUrl?: string;
  /** 编辑整理的使用评价 */
  review?: string;
  /** 评价的来源链接 */
  reviewSourceUrl?: string;
  sourceUrl: string;
  updatedAt: string;
}

/** 套餐数据集 */
export interface PlanDataset {
  schemaVersion: number;
  generatedAt: string;
  note?: string;
  plans: PlanEntry[];
}

/** 单条调价记录：同一模型的某个价格字段在一期内的变化 */
export interface PriceChange {
  modelId: string;
  name: string;
  vendorId: string;
  vendorName: string;
  /** 价格字段的中文名：输入 / 输出 / 缓存命中 */
  field: string;
  from: number;
  to: number;
  /** 涨跌百分比，正数为涨价 */
  pct: number;
  unit: string;
  /** 免费转收费单独标记，不做百分比换算 */
  kind?: 'billing';
}

/** 一期调价快照 */
export interface ChangePeriod {
  date: string;
  /** 对比的上一期日期 */
  from?: string;
  total: number;
  items: PriceChange[];
}

/** 调价历史数据集，滚动保留最近若干期 */
export interface ChangesDataset {
  schemaVersion: number;
  updatedAt: string;
  periods: ChangePeriod[];
}

/** 历史价格点，全部按每百万 tokens 归一化；per_call 保留原口径 */
export interface PriceHistoryPoint {
  /** 记录日期 YYYY-MM-DD */
  d: string;
  in: number | null;
  out: number | null;
  cached: number | null;
  unit: 'per_1m_tokens' | 'per_call';
  free: boolean;
  /** 分档条件指纹 */
  tiers: string;
  /** 只有分档变化、基础价未变 */
  event?: 'tiers';
  /** 模型下线 */
  removed?: boolean;
}

/** 按厂商 + 同款模型键组织的价格时序 */
export interface PriceHistoryDataset {
  schemaVersion: number;
  updatedAt: string;
  retention: number;
  series: Record<string, PriceHistoryPoint[]>;
}
