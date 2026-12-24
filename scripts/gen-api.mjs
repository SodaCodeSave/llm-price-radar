/**
 * 生成静态 REST API（v1 资源端点）与兼容的旧版价格、索引文件。
 * 产物供外部集成方直接拉取，站点本身不发起请求。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/api');
const v1Dir = resolve(outDir, 'v1');

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

/** 输出稳定的 JSON，字段顺序固定便于做 diff */
function stable(value) {
  return `${JSON.stringify(value, null, 0)}\n`;
}

/** 写出 JSON 文件 */
async function writeJson(path, value) {
  await writeFile(path, stable(value));
}

const dataset = await readJson(resolve(root, 'src/data/pricing.json'));
const leaderboard = await readJson(resolve(root, 'src/data/aa-leaderboard.json')).catch(() => null);
const plansDataset = await readJson(resolve(root, 'src/data/plans.json'));
const changes = await readJson(resolve(root, 'src/data/changes.json'));
const history = await readJson(resolve(root, 'src/data/history.json'));
const media = await readJson(resolve(root, 'src/data/media-pricing.json'));

const vendors = dataset.vendors.map((vendor) => ({
  id: vendor.id,
  name: vendor.name,
  shortName: vendor.shortName,
  badge: vendor.badge ?? null,
  region: vendor.region ?? null,
  homepage: vendor.homepage,
  pricingUrl: vendor.pricingUrl,
}));

/** v1 平台对象包含接入信息，旧版文件只保留原有字段 */
// These source brands render a generic icon, rather than a LobeHub logo.
const genericVendorIcons = new Set(['UCloud', 'SCNet', 'Unbranded']);
const v1Vendors = vendors.map((vendor, index) => {
  const source = dataset.vendors[index];
  return {
    ...vendor,
    lobeIconId: typeof source.icon !== 'string' || !source.icon || genericVendorIcons.has(source.icon)
      ? null
      : source.icon === 'MiniMax' ? 'Minimax' : source.icon,
    apiBase: source.apiBase ?? null,
    anthropicBase: source.anthropicBase ?? null,
    chatPath: source.chatPath ?? null,
    messagesPath: source.messagesPath ?? null,
    compat: source.compat ?? null,
    authScheme: source.authScheme ?? null,
    docsUrl: source.docsUrl ?? null,
    sdk: source.sdk ?? null,
    apiVerifiedAt: source.apiVerifiedAt ?? null,
    apiBaseNote: source.apiBaseNote ?? null,
    keyHint: source.keyHint ?? null,
    apiKeysUrl: source.apiKeysUrl ?? null,
  };
});

const integrationFields = [
  'apiBase',
  'anthropicBase',
  'chatPath',
  'messagesPath',
  'compat',
  'authScheme',
  'docsUrl',
  'sdk',
  'apiVerifiedAt',
  'apiBaseNote',
  'keyHint',
  'apiKeysUrl',
];

const models = dataset.models.map((model) => ({
  id: model.id,
  vendorId: model.vendorId,
  name: model.name,
  modelId: model.modelId,
  aliases: model.aliases ?? [],
  category: model.category ?? null,
  contextLength: model.contextLength ?? null,
  maxOutput: model.maxOutput ?? null,
  input: model.input,
  cachedInput: model.cachedInput ?? null,
  output: model.output,
  unit: model.unit ?? 'per_1m_tokens',
  free: Boolean(model.free),
  tiers: model.tiers ?? [],
  tags: model.tags ?? [],
  sourceUrl: model.sourceUrl ?? null,
  updatedAt: model.updatedAt,
}));

const pricingPayload = {
  schemaVersion: dataset.schemaVersion,
  currency: dataset.currency ?? 'CNY',
  generatedAt: dataset.generatedAt,
  vendors,
  models,
};

const meta = {
  name: 'LLM Price Radar 只读 API',
  generatedAt: dataset.generatedAt,
  schemaVersion: dataset.schemaVersion,
  currency: dataset.currency ?? 'CNY',
  counts: {
    vendors: vendors.length,
    models: models.length,
    withCachePrice: models.filter((model) => model.cachedInput !== null).length,
    withTiers: models.filter((model) => model.tiers.length > 0).length,
  },
  leaderboard: leaderboard
    ? { fetchedAt: leaderboard.fetchedAt, source: leaderboard.source, models: leaderboard.models.length }
    : null,
  files: {
    pricing: 'pricing.json',
    meta: 'meta.json',
  },
  notes: [
    '价格为各平台官方公示价，单位为元 / 百万 tokens（unit 指明原始计价单位）。',
    'tiers 为峰谷或长度分档，condition 是官方条件原文。',
    '免费额度条目 free 为 true，不代表持续可用。',
  ],
};

const plans = Array.isArray(plansDataset.plans) ? plansDataset.plans : [];
const periods = Array.isArray(changes.periods) ? changes.periods : [];
const series = history.series && typeof history.series === 'object' ? history.series : {};

const endpoints = [
  {
    path: 'models.json',
    resource: 'models',
    key: 'models',
    count: models.length,
    description: '全量模型价格，字段与旧版 pricing.json 的 models 一致',
  },
  {
    path: 'media-pricing.json',
    resource: 'media', key: 'quotes', count: media.quotes.length,
    description: '图像、视频、语音和音频独立按量报价；按 unit、charge 和 condition 解释，不是 Token 价格',
  },
  {
    path: 'vendors.json',
    resource: 'vendors',
    key: 'vendors',
    count: v1Vendors.length,
    description: '平台列表，含官网、定价页、API Base、兼容协议、鉴权方式、Key 申请链接与 LobeHub 图标 ID',
    fields: integrationFields,
  },
  {
    path: 'plans.json',
    resource: 'plans',
    key: 'plans',
    count: plans.length,
    description: '订阅套餐档位、权益与可用模型',
  },
  {
    path: 'changes.json',
    resource: 'changes',
    key: 'periods',
    count: periods.length,
    description: '按抓取期次组织的调价记录',
  },
  {
    path: 'history.json',
    resource: 'history',
    key: 'series',
    count: Object.keys(series).length,
    description: '按厂商与模型归一键索引的价格时序，对象键即序列键',
  },
];

const index = {
  name: 'LLM Price Radar REST API',
  apiVersion: 'v1',
  generatedAt: dataset.generatedAt,
  basePath: 'api/v1/',
  format: 'JSON; charset=utf-8',
  endpoints,
  legacy: [
    { path: 'api/pricing.json', description: '旧版全量价格与平台数据，保留兼容' },
    { path: 'api/meta.json', description: '旧版规模统计与数据说明，保留兼容' },
  ],
  notes: [
    '所有端点都是构建期生成的静态 JSON，只读、无需 Key，不支持查询参数或写入。',
    '路径相对站点根目录；站点使用相对 base 部署时，请以页面所在目录为基准拼接。',
    'models 的价格为人民币元 / 百万 tokens，media-pricing 使用自身 unit 与 charge 字段。',
    'vendors 的接入字段在源数据未提供时为 null；旧版 pricing.json 不包含接入字段。',
    'history 的序列键为「厂商 id:同款归一化名」；changes 按抓取期次记录调价，可能为空。',
    '推荐先拉取 index.json 获取端点清单，再按资源分别拉取。',
  ],
};

const v1Files = {
  'media-pricing.json': {...media, count: media.quotes.length},
  'index.json': index,
  'models.json': {
    schemaVersion: dataset.schemaVersion,
    generatedAt: dataset.generatedAt,
    currency: dataset.currency ?? 'CNY',
    count: models.length,
    models,
  },
  'vendors.json': {
    schemaVersion: dataset.schemaVersion,
    generatedAt: dataset.generatedAt,
    count: v1Vendors.length,
    vendors: v1Vendors,
  },
  'plans.json': {
    schemaVersion: plansDataset.schemaVersion ?? 1,
    generatedAt: plansDataset.generatedAt ?? null,
    note: plansDataset.note ?? null,
    count: plans.length,
    plans,
  },
  'changes.json': {
    schemaVersion: changes.schemaVersion ?? 1,
    updatedAt: changes.updatedAt ?? null,
    count: periods.length,
    periods,
  },
  'history.json': {
    schemaVersion: history.schemaVersion ?? 1,
    updatedAt: history.updatedAt ?? null,
    retention: history.retention ?? null,
    seriesCount: Object.keys(series).length,
    series,
  },
};

const field = (name, type, description) => ({ name, type, description });

/** 各资源的字段说明，字段名与接口实际输出一致 */
const FIELD_DOCS = {
  media: [
    field('id','string','报价唯一标识'), field('vendorId','string','平台 ID'), field('modelId','string','官方价目表中的模型名称或 ID（非必然可直接用于 API 调用）'),
    field('category','string','image / video / tts / asr / audio'), field('charge','string','input / output / combined / service'),
    field('unit','string','image / second / minute / hour / 1k_characters / 10k_characters / call / video / voice / song'),
    field('price','number','人民币元 / 指定 unit；不同计费项不能直接相比'), field('condition','string','地域、规格或计费条件'),
    field('sourceUrl','string','官方计价来源'), field('checkedAt','string','该报价核对日期 YYYY-MM-DD'),
  ],
  models: [
    field('id', 'string', '模型唯一 id'),
    field('vendorId', 'string', '所属平台 id，关联 vendors.json'),
    field('name', 'string', '模型展示名'),
    field('modelId', 'string', '厂商 API 里使用的 model id'),
    field('aliases', 'string[]', '可用别名'),
    field('category', 'string | null', 'chat / reasoning / code / vision / multimodal / embedding'),
    field('contextLength', 'number | null', '上下文长度，未提供为 null'),
    field('maxOutput', 'number | null', '最大输出 tokens，未提供为 null'),
    field('input', 'number', '输入单价，单位由 unit 决定'),
    field('cachedInput', 'number | null', '缓存命中单价，无则为 null'),
    field('output', 'number', '输出单价，单位由 unit 决定'),
    field('unit', 'string', 'per_1m_tokens / per_1k_tokens / per_call'),
    field('free', 'boolean', '免费条目标记'),
    field('tiers', 'object[]', '峰谷或长度分档，condition 为官方条件原文'),
    field('tags', 'string[]', '模型标签'),
    field('sourceUrl', 'string | null', '官方定价来源'),
    field('updatedAt', 'string', '价格核对日期 YYYY-MM-DD'),
  ],
  vendors: [
    field('id', 'string', '平台唯一 id'),
    field('name', 'string', '平台名称'),
    field('shortName', 'string', '平台简称'),
    field('badge', 'string | null', '官方直营 / 聚合平台等标记'),
    field('region', 'string | null', 'overseas 表示海外平台'),
    field('homepage', 'string', '平台官网'),
    field('lobeIconId', 'string | null', 'LobeHub 图标组件 ID（区分大小写）；无对应品牌图标时为 null'),
    field('pricingUrl', 'string', '官方定价页'),
    field('apiBase', 'string | null', 'OpenAI 兼容 API 基址'),
    field('anthropicBase', 'string | null', 'Anthropic 兼容 API 基址'),
    field('chatPath', 'string | null', 'Chat Completions 路径'),
    field('messagesPath', 'string | null', 'Messages 路径'),
    field('compat', 'string[] | null', '兼容协议，如 openai / anthropic'),
    field('authScheme', 'string | null', '鉴权方式'),
    field('docsUrl', 'string | null', '官方 API 文档'),
    field('sdk', 'string[] | null', '可用 SDK'),
    field('apiVerifiedAt', 'string | null', '接入信息核对日期'),
    field('apiBaseNote', 'string | null', '接入注意事项'),
    field('keyHint', 'string | null', 'API Key 格式提示'),
    field('apiKeysUrl', 'string | null', '申请 API Key 的地址'),
  ],
  plans: [
    field('id', 'string', '套餐唯一 id'),
    field('vendorId', 'string', '所属平台 id'),
    field('vendorName', 'string', '平台与套餐系列名称'),
    field('icon', 'string', '图标名'),
    field('plan', 'string', '档位名'),
    field('audience', 'string', '适用人群'),
    field('currency', 'string', 'CNY 或 USD，不做汇率折算'),
    field('monthly', 'number', '月付价'),
    field('quarterlyMonthly', 'number | undefined', '季付折算月价'),
    field('yearlyMonthly', 'number | undefined', '年付折算月价'),
    field('benefits', 'string[]', '权益要点'),
    field('models', 'string[]', '可用模型'),
    field('tools', 'string[]', '支持的工具'),
    field('note', 'string | undefined', '补充说明'),
    field('sourceUrl', 'string', '官方定价页'),
    field('updatedAt', 'string', '核对日期'),
  ],
  changes: [
    field('schemaVersion', 'number', '数据结构版本'),
    field('updatedAt', 'string', '最近一次生成日期'),
    field('count', 'number', '调价期数'),
    field('periods', 'object[]', '按抓取期次组织的调价记录'),
    field('periods[].date', 'string', '本期抓取日期'),
    field('periods[].from', 'string', '对比基线日期'),
    field('periods[].total', 'number', '本期变动条数'),
    field('periods[].items', 'object[]', '逐条价格变动'),
    field('periods[].items[].modelId', 'string', '模型 id'),
    field('periods[].items[].field', 'string', '变动字段：输入 / 输出 / 缓存命中'),
    field('periods[].items[].from', 'number', '变动前单价'),
    field('periods[].items[].to', 'number', '变动后单价'),
    field('periods[].items[].pct', 'number', '涨跌百分比'),
  ],
  history: [
    field('schemaVersion', 'number', '数据结构版本'),
    field('updatedAt', 'string', '最近一次生成日期'),
    field('retention', 'number', '每条序列最多保留的点数'),
    field('seriesCount', 'number', '序列条数'),
    field('series', 'object', '价格时序，键为「厂商 id:同款归一化名」'),
    field('series[].d', 'string', '落点日期 YYYY-MM-DD，只在价格变化时记录'),
    field('series[].in', 'number | null', '输入单价'),
    field('series[].out', 'number | null', '输出单价'),
    field('series[].cached', 'number | null', '缓存命中单价'),
    field('series[].unit', 'string', '计价单位'),
    field('series[].free', 'boolean', '免费标记'),
    field('series[].tiers', 'string', '分档价签名，变化视为事件'),
    field('series[].removed', 'boolean | undefined', '模型下架标记'),
  ],
};

const DOC_TITLES = {
  media: '多模态报价',
  models: '模型价格',
  vendors: '平台与接入信息',
  plans: '订阅套餐',
  changes: '调价记录',
  history: '价格历史',
};

/** 从当前数据取一条示例，避免文档里出现编造的值 */
function sampleOf(resource) {
  if (resource === 'media') return media.quotes[0] ?? null;
  if (resource === 'models') return models[0] ?? null;
  if (resource === 'vendors') return v1Vendors[0] ?? null;
  if (resource === 'plans') return plans[0] ?? null;
  if (resource === 'changes') {
    const first = periods[0];
    return first ? { ...first, items: first.items.slice(0, 2) } : null;
  }
  if (resource === 'history') {
    const key = Object.keys(series)[0];
    return key ? { key, points: series[key].slice(0, 3) } : null;
  }
  return null;
}

const docEndpoints = endpoints.map((endpoint) => ({
  path: endpoint.path,
  method: 'GET',
  resource: endpoint.resource,
  key: endpoint.key,
  count: endpoint.count,
  title: DOC_TITLES[endpoint.resource],
  description: endpoint.description,
  fields: FIELD_DOCS[endpoint.resource],
  integrationFields: endpoint.resource === 'vendors' ? integrationFields : undefined,
  sample: sampleOf(endpoint.resource),
}));

const apiDocs = {
  apiVersion: index.apiVersion,
  generatedAt: index.generatedAt,
  basePath: index.basePath,
  currency: dataset.currency ?? 'CNY',
  endpoints: docEndpoints,
  legacy: index.legacy,
  notes: index.notes,
};

await mkdir(v1Dir, { recursive: true });
await writeJson(resolve(outDir, 'pricing.json'), pricingPayload);
await writeJson(resolve(outDir, 'meta.json'), meta);
for (const [name, value] of Object.entries(v1Files)) {
  await writeJson(resolve(v1Dir, name), value);
}
await writeJson(resolve(root, 'src/data/api-docs.json'), apiDocs);
console.log(
  `[api] v1 ${Object.keys(v1Files).length} 个端点 · ${models.length} 模型 / ${vendors.length} 平台 / ${plans.length} 套餐 / ${Object.keys(series).length} 历史序列`,
);
console.log(`[api] 文档索引 → src/data/api-docs.json`);
