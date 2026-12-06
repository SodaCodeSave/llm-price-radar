/**
 * 抓取国内 AI 订阅套餐官方页，合并写回 plans.json。
 *
 * 用法：npm run data:plans
 * 单家失败时保留 plans.json 里的旧值并输出警告，不影响其他厂商。
 */
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { fetchText, parseTables } from '../lib/html-table.mjs';

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const configPath = join(root, 'scripts', 'plans.config.json');
const dataPath = join(root, 'src', 'data', 'plans.json');
const grabPath = join(here, 'grab.mjs');

const round = (value) => Math.round(value * 100) / 100;

/** 从任意文本里取第一个数字 */
const firstNumber = (text) => {
  const match = String(text ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : NaN;
};

/** 从人民币金额文本里取数字 */
const cny = (text) => {
  const match = String(text ?? '').match(/¥\s*([\d,]+(?:\.\d+)?)/);
  return match ? Number(match[1].replace(/,/g, '')) : NaN;
};

/** 缺值时直接抛错，让这一家走保留旧值的分支 */
const required = (value, label) => {
  if (!Number.isFinite(value)) throw new Error(`${label} 解析失败`);
  return value;
};

/** 配置里的静态字段转成套餐条目骨架 */
function baseOf(vendor, template) {
  return {
    id: template.id,
    vendorId: vendor.vendorId,
    vendorName: vendor.vendorName,
    icon: vendor.icon,
    plan: template.plan,
    audience: template.audience,
    currency: vendor.currency,
    monthly: 0,
    benefits: [...template.benefits],
    models: [...vendor.models],
    tools: [...vendor.tools],
    ...(template.badge ? { badge: template.badge } : {}),
    ...(template.note || vendor.note ? { note: template.note ?? vendor.note } : {}),
    ...(template.noteSourceUrl ? { noteSourceUrl: template.noteSourceUrl } : {}),
    ...(template.review ? { review: template.review } : {}),
    ...(template.reviewSourceUrl ? { reviewSourceUrl: template.reviewSourceUrl } : {}),
    sourceUrl: vendor.sourceUrl,
  };
}

function planOf(vendor, template, dynamic) {
  return { ...baseOf(vendor, template), ...dynamic };
}

/** 阿里云百炼 Token Plan：个人版定价表 + 模型清单 */
async function aliyunToken(vendor) {
  const tables = parseTables(await fetchText(vendor.sourceUrl));
  const priceTable = tables.find((table) =>
    table.rows.some((row) => row[0] === '定价' && /元\s*\/\s*月/.test(row[1] ?? '')),
  );
  if (!priceTable) throw new Error('未找到个人版定价表');

  const header = priceTable.rows[0] ?? [];
  const priceRow = priceTable.rows.find((row) => row[0] === '定价') ?? [];
  const quotaRow = priceTable.rows.find((row) => row[0] === '每月限额') ?? [];
  const agentRow = priceTable.rows.find((row) => row[0] === '并发 Agent') ?? [];
  const models = [
    ...new Set(
      tables
        .filter((table) => /模型 ID/.test(table.rows[0]?.[0] ?? ''))
        .flatMap((table) => table.rows.slice(1).map((row) => row[0]).filter(Boolean)),
    ),
  ];

  return vendor.plans.map((template) => {
    const index = header.findIndex((cell) => cell.includes(template.plan));
    if (index < 0) throw new Error(`未找到档位 ${template.plan}`);
    const monthly = required(firstNumber(priceRow[index]), `${template.plan} 月付`);
    const dynamic = {
      monthly,
      benefits: [quotaRow[index], agentRow[index], ...template.benefits].filter(Boolean),
    };
    if (models.length) dynamic.models = models;
    return planOf(vendor, template, dynamic);
  });
}

/** 小米 MiMo Token Plan：个人版月付与年付表 */
async function mimoToken(vendor) {
  const tables = parseTables(await fetchText(vendor.sourceUrl));
  const monthlyTable = tables.find((table) =>
    table.rows.some((row) => row[0] === '定价' && /¥/.test(row[1] ?? '')) &&
    table.rows.some((row) => row[0] === '每月额度'),
  );
  const yearlyTable = tables.find((table) =>
    table.rows.some((row) => row[0] === '定价' && /年/.test(row[1] ?? '')),
  );
  if (!monthlyTable) throw new Error('未找到个人版月付表');

  const header = monthlyTable.rows[0] ?? [];
  const monthRow = monthlyTable.rows.find((row) => row[0] === '定价') ?? [];
  const quotaRow = monthlyTable.rows.find((row) => row[0] === '每月额度') ?? [];
  const yearRow = yearlyTable?.rows.find((row) => row[0] === '定价') ?? [];

  return vendor.plans.map((template) => {
    const index = header.findIndex((cell) => cell.trim() === template.plan);
    if (index < 0) throw new Error(`未找到档位 ${template.plan}`);
    const monthly = required(cny(monthRow[index]), `${template.plan} 月付`);
    const dynamic = {
      monthly,
      benefits: [`每月 ${quotaRow[index]}`, ...template.benefits].filter(Boolean),
    };
    const yearlyTotal = cny(yearRow[index]);
    if (Number.isFinite(yearlyTotal)) {
      dynamic.yearlyTotal = yearlyTotal;
      dynamic.yearlyMonthly = round(yearlyTotal / 12);
    }
    return planOf(vendor, template, dynamic);
  });
}

/** 阶跃星辰 Step Plan：客户端渲染页，用无头浏览器切到月付后读文本 */
async function stepPlan(vendor) {
  const { stdout } = await run(
    process.execPath,
    [grabPath, vendor.sourceUrl, '--json', '--click', '月付'],
    { cwd: root, maxBuffer: 32 * 1024 * 1024 },
  );
  const payload = JSON.parse(stdout);
  const lines = (payload.lines ?? []).map((line) => String(line).trim()).filter(Boolean);
  const positions = vendor.plans.map((template) => lines.indexOf(template.plan));
  if (positions.some((index) => index < 0)) throw new Error('未渲染出全部档位');

  return vendor.plans.map((template, order) => {
    const chunk = lines.slice(positions[order] + 1, positions[order + 1] ?? lines.length);
    const price = chunk.find((line) => /^¥\s*[\d,]+$/.test(line));
    const credits = chunk.find((line) => /^[\d,]+M$/.test(line));
    const monthly = required(firstNumber(price), `${template.plan} 月付`);
    const creditValue = required(firstNumber(credits), `${template.plan} Credits`);
    return planOf(vendor, template, {
      monthly,
      benefits: [`每月 ${creditValue}M Credits`, ...template.benefits],
    });
  });
}

/** 讯飞星辰 MaaS Coding Plan：月度与季度套餐表 */
async function xfyunCoding(vendor) {
  const tables = parseTables(await fetchText(vendor.sourceUrl));
  const monthlyTable = tables.find((table) =>
    table.rows[0]?.[0] === '套餐类型' &&
    table.rows.some((row) => /¥\s*[\d,]+\s*\/\s*月/.test(row[1] ?? '')),
  );
  const quarterTable = tables.find((table) =>
    table.rows[0]?.[0] === '套餐类型' &&
    table.rows.some((row) => /¥\s*[\d,]+\s*\/\s*季/.test(row[1] ?? '')),
  );
  if (!monthlyTable) throw new Error('未找到月度套餐表');

  const modelTable = tables.find((table) => table.rows[0]?.[0] === '模型名称' && table.rows[0]?.[1] === 'modelId');
  const models = modelTable?.rows.slice(1).map((row) => row[0]).filter(Boolean) ?? [];

  return vendor.plans.map((template) => {
    const row = monthlyTable.rows.find((item) => item[0]?.includes(template.plan) && !item[0].includes('已下线'));
    if (!row) throw new Error(`未找到档位 ${template.plan}`);
    const monthly = required(cny(row[1]), `${template.plan} 月付`);
    const quarterRow = quarterTable?.rows.find((item) => item[0]?.includes(template.plan) && !item[0].includes('已下线'));
    const dynamic = {
      monthly,
      benefits: [
        ...String(row[3] ?? '').split(/[；;]/).map((item) => item.trim()).filter(Boolean),
        ...template.benefits,
      ],
    };
    const quarterTotal = cny(quarterRow?.[1]);
    if (Number.isFinite(quarterTotal)) dynamic.quarterlyMonthly = round(quarterTotal / 3);
    if (models.length) dynamic.models = models;
    return planOf(vendor, template, dynamic);
  });
}

const PARSERS = { aliyunToken, mimoToken, stepPlan, xfyunCoding };

const config = JSON.parse(readFileSync(configPath, 'utf8'));
const dataset = JSON.parse(readFileSync(dataPath, 'utf8'));
const originalPlans = JSON.stringify(dataset.plans);
const today = new Date().toISOString().slice(0, 10);
let okVendors = 0;
let okPlans = 0;

for (const vendor of config.vendors) {
  try {
    const parser = PARSERS[vendor.parser];
    if (!parser) throw new Error(`未知 parser：${vendor.parser}`);
    const parsed = await parser(vendor);
    if (!parsed.length) throw new Error('没有解析到档位');
    for (const plan of parsed) {
      if (!Number.isFinite(plan.monthly) || plan.monthly <= 0) throw new Error(`档位 ${plan.plan} 价格无效`);
    }

    const oldById = new Map(
      dataset.plans.filter((plan) => plan.vendorId === vendor.vendorId).map((plan) => [plan.id, plan]),
    );
    const next = parsed.map((plan) => ({ ...(oldById.get(plan.id) ?? {}), ...plan, updatedAt: today }));
    const merged = [];
    let inserted = false;
    for (const plan of dataset.plans) {
      if (plan.vendorId !== vendor.vendorId) {
        merged.push(plan);
        continue;
      }
      if (!inserted) {
        merged.push(...next);
        inserted = true;
      }
    }
    if (!inserted) merged.push(...next);
    dataset.plans = merged;
    okVendors += 1;
    okPlans += next.length;
    console.log(`[plans] ${vendor.vendorName}：${next.length} 档`);
  } catch (error) {
    console.warn(`[plans] 警告：${vendor.vendorName} 抓取失败，保留旧数据。${error?.message ?? error}`);
  }
}

if (okVendors > 0 && JSON.stringify(dataset.plans) !== originalPlans) {
  dataset.generatedAt = new Date().toISOString();
  writeFileSync(dataPath, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8');
  console.log('[plans] plans.json 已更新');
} else {
  console.log('[plans] 数据无变化，跳过写入');
}
console.log(`[plans] 完成：成功 ${okVendors} 家 / ${okPlans} 档，失败 ${config.vendors.length - okVendors} 家`);
