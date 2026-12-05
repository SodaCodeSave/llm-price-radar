// 部署与数据提交前的兜底校验：抓取异常时拦住坏数据，避免把空库或脏数据发布上线
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** 规模阈值：低于这些数字视为抓取异常 */
const MIN_MODELS = 150;
const MIN_VENDORS = 8;
const MIN_AA_MODELS = 100;
const MIN_PLANS = 10;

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

  for (const model of models) {
    if (!vendorIds.has(model.vendorId)) errors.push(`模型 ${model.id} 的 vendorId 不存在：${model.vendorId}`);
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

/* ---------- AA 排行榜 ---------- */
const aa = load('aa-leaderboard.json');
if (aa) {
  const models = Array.isArray(aa.models) ? aa.models : [];
  check(models.length >= MIN_AA_MODELS, `AA 只有 ${models.length} 条，低于阈值 ${MIN_AA_MODELS}`);
  check(isDate(aa.fetchedAt), 'aa.fetchedAt 不是合法时间');
  checkUniqueIds(models, 'aa.models');
  for (const entry of models) {
    if (!isPrice(entry.price1mInput) || !isPrice(entry.price1mOutput)) {
      errors.push(`AA ${entry.id} 的价格字段非法`);
    }
    if (entry.intelligenceIndex !== null && !isNum(entry.intelligenceIndex)) {
      errors.push(`AA ${entry.id} 的 intelligenceIndex 非法`);
    }
  }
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

if (errors.length) {
  console.error(`[validate] 发现 ${errors.length} 个问题：`);
  for (const message of errors.slice(0, 30)) console.error(` - ${message}`);
  if (errors.length > 30) console.error(` - 其余 ${errors.length - 30} 条省略`);
  process.exit(1);
}

console.log(
  `[validate] OK · 价格 ${pricing.models.length} 模型 / ${pricing.vendors.length} 平台 · AA ${aa.models.length} · 套餐 ${plans.plans.length} 档`,
);
