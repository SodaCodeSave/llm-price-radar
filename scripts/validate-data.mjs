// 部署与数据提交前的兜底校验：抓取异常时拦住坏数据，避免把空库或脏数据发布上线
import { validateMedia } from './lib/media-pricing.mjs';
import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** 规模阈值：低于这些数字视为抓取异常 */
const MIN_MODELS = 150;
const MIN_VENDORS = 8;
const MIN_AA_MODELS = 100;
const MIN_ARENA_MODELS = 50;
const MIN_AGENT_ROWS = 20;
const MIN_PLANS = 10;
const PRIMARY_VENDORS = [
  'deepseek',
  'siliconflow',
  'aliyun',
  'zhipu',
  'kimi',
  'minimax',
  'hunyuan',
  'doubao',
  'baidu',
  'stepfun',
];
const COMPAT_VALUES = new Set(['openai', 'anthropic', 'gemini', 'native']);

const errors = [];
const check = (ok, message) => {
  if (!ok) errors.push(message);
};
const isNum = (value) => typeof value === 'number' && Number.isFinite(value);
const isDate = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const isPrice = (value) => value === null || value === undefined || (isNum(value) && value >= 0);

function load(name) {
  try {
    return JSON.parse(readFileSync(resolve(root, 'src/data', name), 'utf8'));
  } catch (error) {
    errors.push(`${name} 读取或解析失败：${error.message}`);
    return null;
  }
}

function checkUniqueIds(list, label, key = 'id') {
  const seen = new Set();
  for (const item of list) {
    const id = item?.[key];
    if (typeof id !== 'string' || !id) {
      errors.push(`${label} 存在缺少 ${key} 的条目`);
      continue;
    }
    if (seen.has(id)) errors.push(`${label} 有重复 ${key}：${id}`);
    seen.add(id);
  }
  return seen;
}

/* ---------- 价格库 ---------- */
const pricing = load('pricing.json');
if (pricing) {
  const vendors = Array.isArray(pricing.vendors) ? pricing.vendors : [];
  const models = Array.isArray(pricing.models) ? pricing.models : [];
  check(vendors.length >= MIN_VENDORS, `厂商只有 ${vendors.length} 家，低于阈值 ${MIN_VENDORS}`);
  check(models.length >= MIN_MODELS, `模型只有 ${models.length} 条，低于阈值 ${MIN_MODELS}`);
  check(isDate(pricing.generatedAt), 'pricing.generatedAt 不是合法时间');

  const vendorIds = checkUniqueIds(vendors, 'vendors');
  checkUniqueIds(models, 'models');

  const isHttps = (value) => typeof value === 'string' && value.startsWith('https://') && value === value.trim();
  const byId = new Map(vendors.map((vendor) => [vendor.id, vendor]));
  for (const vendor of vendors) {
    for (const field of ['apiBase', 'anthropicBase', 'docsUrl']) {
      if (vendor[field] !== undefined && !isHttps(vendor[field])) {
        errors.push(`厂商 ${vendor.id} 的 ${field} 不是合法的 https 地址：${vendor[field]}`);
      }
    }
    for (const field of ['chatPath', 'messagesPath']) {
      if (vendor[field] !== undefined && (typeof vendor[field] !== 'string' || !vendor[field].startsWith('/'))) {
        errors.push(`厂商 ${vendor.id} 的 ${field} 必须以 / 开头：${vendor[field]}`);
      }
    }
    if (vendor.compat !== undefined) {
      if (!Array.isArray(vendor.compat) || !vendor.compat.length || vendor.compat.some((item) => !COMPAT_VALUES.has(item))) {
        errors.push(`厂商 ${vendor.id} 的 compat 非法：${JSON.stringify(vendor.compat)}`);
      }
    }
    if (vendor.authScheme !== undefined && (typeof vendor.authScheme !== 'string' || !vendor.authScheme.trim())) {
      errors.push(`厂商 ${vendor.id} 的 authScheme 不能为空字符串`);
    }
    if (vendor.sdk !== undefined && (!Array.isArray(vendor.sdk) || vendor.sdk.some((item) => typeof item !== 'string' || !item))) {
      errors.push(`厂商 ${vendor.id} 的 sdk 必须是非空字符串数组`);
    }
    if (vendor.apiBaseNote !== undefined && (typeof vendor.apiBaseNote !== 'string' || !vendor.apiBaseNote.trim())) {
      errors.push(`厂商 ${vendor.id} 的 apiBaseNote 不能为空字符串`);
    }
    if (vendor.apiBase !== undefined) {
      for (const field of ['apiBaseNote', 'authScheme', 'docsUrl', 'apiVerifiedAt']) {
        if (!vendor[field]) errors.push(`厂商 ${vendor.id} 有 apiBase 但缺少 ${field}`);
      }
      if (!vendor.compat?.length) errors.push(`厂商 ${vendor.id} 有 apiBase 但缺少 compat`);
    }
    if (
      vendor.apiVerifiedAt !== undefined &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(vendor.apiVerifiedAt) || !isDate(vendor.apiVerifiedAt))
    ) {
      errors.push(`厂商 ${vendor.id} 的 apiVerifiedAt 不是合法日期：${vendor.apiVerifiedAt}`);
    }
  }
  const covered = vendors.filter((vendor) => isHttps(vendor.apiBase));
  const coverage = vendors.length ? covered.length / vendors.length : 0;
  for (const id of PRIMARY_VENDORS) {
    if (!isHttps(byId.get(id)?.apiBase)) errors.push(`头部厂商 ${id} 缺少合法 apiBase`);
  }
  check(coverage >= 0.6, `厂商 apiBase 覆盖率 ${(coverage * 100).toFixed(0)}%，低于 60%`);
  console.log(
    `[validate] 接入覆盖：${covered.length}/${vendors.length} 家有 apiBase（${(coverage * 100).toFixed(0)}%）· 头部 ${PRIMARY_VENDORS.length} 家 ${PRIMARY_VENDORS.filter((id) => isHttps(byId.get(id)?.apiBase)).length} 家`,
  );

  for (const model of models) {
    if (!vendorIds.has(model.vendorId)) errors.push(`模型 ${model.id} 的 vendorId 不存在：${model.vendorId}`);
    if (model.apiBase !== undefined && !isHttps(model.apiBase)) {
      errors.push(`模型 ${model.id} 的 apiBase 不是合法的 https 地址：${model.apiBase}`);
    }
    if (typeof model.name !== 'string' || !model.name) errors.push(`模型 ${model.id} 缺少 name`);
    if (typeof model.modelId !== 'string' || !model.modelId) errors.push(`模型 ${model.id} 缺少 modelId`);
    if (!isDate(model.updatedAt)) errors.push(`模型 ${model.id} 的 updatedAt 不合法：${model.updatedAt}`);
    for (const field of ['input', 'output', 'cachedInput']) {
      if (!isPrice(model[field])) errors.push(`模型 ${model.id} 的 ${field} 非法：${model[field]}`);
    }
    for (const tier of model.tiers ?? []) {
      for (const field of ['input', 'output', 'cachedInput']) {
        if (!isPrice(tier[field])) errors.push(`模型 ${model.id} 的分档 ${field} 非法：${tier[field]}`);
      }
    }
  }
}

/* ---------- 价格历史 ---------- */
const history = load('history.json');
if (history) {
  const series = history.series;
  check(history.schemaVersion === 1, 'history.schemaVersion 不是 1');
  check(/^\d{4}-\d{2}-\d{2}$/.test(history.updatedAt) && isDate(history.updatedAt), 'history.updatedAt 不是合法日期');
  check(history.retention === 52, `history.retention 不是 52：${history.retention}`);
  check(series && typeof series === 'object' && !Array.isArray(series), 'history.series 必须是对象');
  const size = statSync(resolve(root, 'src/data', 'history.json')).size;
  check(size < 1024 * 1024, `history.json 体积 ${(size / 1024).toFixed(0)}KB，超过 1 MB`);

  let pointCount = 0;
  let removedCount = 0;
  for (const [key, points] of Object.entries(series ?? {})) {
    check(/^[a-z0-9-]+:[a-z0-9-]+$/.test(key), `history 序列键非法：${key}`);
    check(Array.isArray(points) && points.length > 0 && points.length <= history.retention, `history 序列 ${key} 的点数非法`);
    let previousDate = '';
    for (const point of points ?? []) {
      pointCount += 1;
      check(/^\d{4}-\d{2}-\d{2}$/.test(point.d) && isDate(point.d), `history ${key} 的日期非法：${point.d}`);
      check(point.d >= previousDate, `history ${key} 的日期不是单调递增：${previousDate} → ${point.d}`);
      previousDate = point.d;
      if (point.removed) {
        removedCount += 1;
        check(point.in === undefined && point.out === undefined && point.cached === undefined, `history ${key} 的下线点不应带价格`);
        continue;
      }
      for (const field of ['in', 'out', 'cached']) {
        if (!isPrice(point[field])) errors.push(`history ${key} 的 ${field} 非法：${point[field]}`);
      }
      check(point.unit === 'per_1m_tokens' || point.unit === 'per_call', `history ${key} 的 unit 非法：${point.unit}`);
      check(typeof point.free === 'boolean', `history ${key} 的 free 非法：${point.free}`);
      check(typeof point.tiers === 'string' && point.tiers.length > 0, `history ${key} 缺少分档指纹`);
      if (point.event !== undefined) check(point.event === 'tiers', `history ${key} 的事件类型非法：${point.event}`);
    }
  }
  console.log(
    `[validate] 价格历史：${Object.keys(series ?? {}).length} 个序列 / ${pointCount} 个点 / ${removedCount} 个下线标记 / ${(size / 1024).toFixed(0)}KB`,
  );
}

/* ---------- AA 排行榜 ---------- */
const aa = load('aa-leaderboard.json');
if (aa) {
  const models = Array.isArray(aa.models) ? aa.models : [];
  check(models.length >= MIN_AA_MODELS, `AA 只有 ${models.length} 条，低于阈值 ${MIN_AA_MODELS}`);
  check(isDate(aa.fetchedAt), 'aa.fetchedAt 不是合法时间');
  if (aa.scoresUpdatedAt !== null && aa.scoresUpdatedAt !== undefined) {
    check(isDate(aa.scoresUpdatedAt), 'aa.scoresUpdatedAt 不是合法时间');
  }
  checkUniqueIds(models, 'aa.models');
  for (const entry of models) {
    if (!isPrice(entry.price1mInput) || !isPrice(entry.price1mOutput)) {
      errors.push(`AA ${entry.id} 的价格字段非法`);
    }
    if (entry.intelligenceIndex !== null && !isNum(entry.intelligenceIndex)) {
      errors.push(`AA ${entry.id} 的 intelligenceIndex 非法`);
    }
    for (const field of [
      'intelligenceIndex',
      'codingIndex',
      'mathIndex',
      'outputSpeed',
      'latencyFirstToken',
      'cacheHitPrice',
      'parameters',
      'omniscience',
    ]) {
      const value = entry[field];
      if (value !== null && value !== undefined && !isNum(value)) {
        errors.push(`AA ${entry.id} 的 ${field} 必须是 number 或 null：${value}`);
      }
    }
    if (entry.benchmarks !== null && entry.benchmarks !== undefined) {
      if (typeof entry.benchmarks !== 'object' || Array.isArray(entry.benchmarks)) {
        errors.push(`AA ${entry.id} 的 benchmarks 必须是对象或 null`);
      } else {
        for (const [key, value] of Object.entries(entry.benchmarks)) {
          if (value !== null && !(isNum(value) && value >= 0 && value <= 1)) {
            errors.push(`AA ${entry.id} 的分项 ${key} 必须是 0~1 之间的 number 或 null：${value}`);
          }
        }
      }
    }
  }
  const speed = models.filter((entry) => isNum(entry.outputSpeed)).length;
  const coding = models.filter((entry) => isNum(entry.codingIndex)).length;
  const terminal = models.filter((entry) => isNum(entry.benchmarks?.['terminalbench-hard'])).length;
  const gpqa = models.filter((entry) => isNum(entry.benchmarks?.['gpqa-diamond'])).length;
  console.log(
    `[validate] AA 能力覆盖：速度 ${speed} · Agent 编程 ${terminal} · 科学推理 ${gpqa} · 编程指数 ${coding} · 智能 ${aa.models.filter((m) => isNum(m.intelligenceIndex)).length}`,
  );
}

/* ---------- AA 编程 Agent 榜 ---------- */
const agents = load('aa-coding-agents.json');
if (agents) {
  const rows = Array.isArray(agents.rows) ? agents.rows : [];
  check(rows.length >= MIN_AGENT_ROWS, `AA 编程 Agent 只有 ${rows.length} 条，低于阈值 ${MIN_AGENT_ROWS}`);
  check(isDate(agents.fetchedAt), 'aa-coding-agents.fetchedAt 不是合法时间');
  checkUniqueIds(rows, 'aa-coding-agents.rows');
  for (const row of rows) {
    if (!isNum(row.index) || row.index < 0 || row.index > 1) {
      errors.push(`AA Agent ${row.id} 的指数必须是 0~1：${row.index}`);
    }
    if (typeof row.model !== 'string' || !row.model) errors.push(`AA Agent ${row.id} 缺少 model`);
    if (!isPrice(row.costPerTask)) errors.push(`AA Agent ${row.id} 的单任务成本非法：${row.costPerTask}`);
    if (row.agentSeconds !== null && !isNum(row.agentSeconds)) {
      errors.push(`AA Agent ${row.id} 的 agentSeconds 非法：${row.agentSeconds}`);
    }
  }
  console.log(
    `[validate] AA 编程 Agent：${rows.length} 个组合 / ${rows.filter((r) => !r.isRouter).length} 个单一模型 / ${agents.components?.length ?? 0} 个分项`,
  );
}

/* ---------- LMArena 排行榜 ---------- */const arena = load('lmarena.json');
if (arena) {
  const models = Array.isArray(arena.models) ? arena.models : [];
  check(models.length >= MIN_ARENA_MODELS, `LMArena 只有 ${models.length} 条，低于阈值 ${MIN_ARENA_MODELS}`);
  check(arena.schemaVersion === 1, 'LMArena schemaVersion 不是 1');
  check(isDate(arena.fetchedAt), 'lmarena.fetchedAt 不是合法时间');
  check(typeof arena.publishDate === 'string' && isDate(arena.publishDate), 'lmarena.publishDate 不是合法日期');
  check(
    typeof arena.sourceUrl === 'string' && arena.sourceUrl.startsWith('https://'),
    'lmarena.sourceUrl 不是 https 地址',
  );
  check(arena.scoreScale === 'arena-rating', 'lmarena.scoreScale 不是预期量纲');
  if (arena.totalModels !== null && arena.totalModels !== undefined) {
    check(
      Number.isInteger(arena.totalModels) && arena.totalModels >= models.length,
      `lmarena.totalModels 必须是不小于快照条数(${models.length})的整数：${arena.totalModels}`,
    );
  }
  checkUniqueIds(models, 'lmarena.models', 'key');
  for (const entry of models) {
    for (const field of ['overall', 'coding', 'math']) {
      const value = entry[field];
      if (value !== null && (!isNum(value) || value < 0)) {
        errors.push(`LMArena ${entry.key} 的 ${field} 非法：${value}`);
      }
    }
    for (const field of ['overallRank', 'codingRank', 'mathRank', 'votes']) {
      const value = entry[field];
      if (value !== null && (!Number.isInteger(value) || value < 0)) {
        errors.push(`LMArena ${entry.key} 的 ${field} 非法：${value}`);
      }
    }
    if (!Array.isArray(entry.variants)) errors.push(`LMArena ${entry.key} 缺少 variants`);
  }
  console.log(
    `[validate] LMArena 能力覆盖：编程 ${models.filter((m) => isNum(m.coding)).length} · 数学 ${models.filter((m) => isNum(m.math)).length} · 评测日期 ${arena.publishDate}`,
  );
}

/* ---------- 订阅套餐 ---------- */
const plans = load('plans.json');
if (plans) {
  const list = Array.isArray(plans.plans) ? plans.plans : [];
  check(list.length >= MIN_PLANS, `套餐只有 ${list.length} 档，低于阈值 ${MIN_PLANS}`);
  check(isDate(plans.generatedAt), 'plans.generatedAt 不是合法时间');
  checkUniqueIds(list, 'plans');
  for (const plan of list) {
    if (!isNum(plan.monthly) || plan.monthly < 0) errors.push(`套餐 ${plan.id} 的 monthly 非法：${plan.monthly}`);
    if (plan.currency !== 'CNY' && plan.currency !== 'USD') errors.push(`套餐 ${plan.id} 的 currency 非法：${plan.currency}`);
    if (typeof plan.sourceUrl !== 'string' || !plan.sourceUrl.startsWith('http')) {
      errors.push(`套餐 ${plan.id} 缺少合法 sourceUrl`);
    }
  }
}

const media = load('media-pricing.json');
if (media) errors.push(...validateMedia(media,new Set(pricing?.vendors?.map(v=>v.id)??[])));

if (errors.length) {
  console.error(`[validate] 发现 ${errors.length} 个问题：`);
  for (const message of errors.slice(0, 30)) console.error(` - ${message}`);
  if (errors.length > 30) console.error(` - 其余 ${errors.length - 30} 条省略`);
  process.exit(1);
}

console.log(
  `[validate] OK · 价格 ${pricing?.models.length ?? 0} 模型 / ${pricing?.vendors.length ?? 0} 平台 · AA ${aa?.models.length ?? 0} · 编程 Agent ${agents?.rows.length ?? 0} · LMArena ${arena?.models.length ?? 0} · 套餐 ${plans?.plans.length ?? 0} 档`,
);
