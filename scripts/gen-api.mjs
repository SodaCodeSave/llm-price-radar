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
const v1Vendors = vendors.map((vendor, index) => {
  const source = dataset.vendors[index];
  return {
    ...vendor,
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
    path: 'vendors.json',
    resource: 'vendors',
    key: 'vendors',
    count: v1Vendors.length,
    description: '平台列表，含官网、定价页、API Base、兼容协议、鉴权方式与 Key 申请链接',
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
    '价格为人民币元 / 百万 tokens，unit 字段标明原始计价单位。',
    'vendors 的接入字段在源数据未提供时为 null；旧版 pricing.json 不包含接入字段。',
    'history 的序列键为「厂商 id:同款归一化名」；changes 按抓取期次记录调价，可能为空。',
    '推荐先拉取 index.json 获取端点清单，再按资源分别拉取。',
  ],
};

const v1Files = {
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

await mkdir(v1Dir, { recursive: true });
await writeJson(resolve(outDir, 'pricing.json'), pricingPayload);
await writeJson(resolve(outDir, 'meta.json'), meta);
for (const [name, value] of Object.entries(v1Files)) {
  await writeJson(resolve(v1Dir, name), value);
}
console.log(
  `[api] v1 ${Object.keys(v1Files).length} 个端点 · ${models.length} 模型 / ${vendors.length} 平台 / ${plans.length} 套餐 / ${Object.keys(series).length} 历史序列`,
);
