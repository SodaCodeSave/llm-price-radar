/**
 * 生成价格变动记录 src/data/changes.json。
 *
 * 采集端每周覆盖一次 pricing.json，旧价格不会保留；
 * 这里把它和「仓库里已提交的上一版」逐条比对，把涨跌抽出来滚动留存（默认 12 期）。
 *
 * 上一版取自 git HEAD，因此在工作区没有版本历史时直接跳过，不写脏数据。
 * 用法：node scripts/diff-history.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CURRENT = path.join(ROOT, 'src/data/pricing.json');
const HISTORY = path.join(ROOT, 'src/data/changes.json');
const MAX_PERIODS = 12;

/** 只比较价格字段，其余元信息变动不算调价 */
const PRICE_FIELDS = [
  { key: 'input', label: '输入' },
  { key: 'cachedInput', label: '缓存命中' },
  { key: 'output', label: '输出' },
];

function readJson(file) {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function readPrevious() {
  try {
    const raw = execFileSync('git', ['show', 'HEAD:src/data/pricing.json'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function round(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

function diffPrices(previous, current) {
  const before = new Map((previous.models ?? []).map((model) => [model.id, model]));
  const vendors = new Map((current.vendors ?? []).map((vendor) => [vendor.id, vendor]));
  const items = [];

  for (const model of current.models ?? []) {
    const old = before.get(model.id);
    if (!old) continue;
    for (const field of PRICE_FIELDS) {
      const from = old[field.key];
      const to = model[field.key];
      if (typeof from !== 'number' || typeof to !== 'number') continue;
      if (from === to) continue;
      if (from === 0) continue;
      items.push({
        modelId: model.id,
        name: model.name,
        vendorId: model.vendorId,
        vendorName: vendors.get(model.vendorId)?.name ?? model.vendorId,
        field: field.label,
        from,
        to,
        pct: round(((to - from) / from) * 100),
        unit: model.unit ?? 'per_1m_tokens',
      });
    }
  }

  return items.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
}

function main() {
  const current = readJson(CURRENT);
  if (!current) {
    console.warn('[changes] 找不到 src/data/pricing.json，跳过');
    return;
  }

  const previous = readPrevious();
  if (!previous) {
    console.log('[changes] 没有可比的上一版（工作区无 git 历史），保持现有记录');
    return;
  }

  const items = diffPrices(previous, current);
  if (!items.length) {
    console.log('[changes] 本期没有价格变动');
    return;
  }

  const history = readJson(HISTORY) ?? { periods: [] };
  const date = String(current.generatedAt ?? new Date().toISOString()).slice(0, 10);
  const from = String(previous.generatedAt ?? '').slice(0, 10);
  const periods = [
    { date, from, total: items.length, items },
    ...(history.periods ?? []).filter((period) => period.date !== date),
  ].slice(0, MAX_PERIODS);

  writeFileSync(
    HISTORY,
    `${JSON.stringify({ schemaVersion: 1, updatedAt: date, periods }, null, 2)}\n`,
  );
  console.log(`[changes] 记录 ${items.length} 条调价，累积 ${periods.length} 期`);
}

main();
