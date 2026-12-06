/**
 * 生成价格变动记录 changes.json 与按模型的连续序列 history.json。
 *
 * 采集端每周覆盖一次 pricing.json，旧价格不会保留；这里把它和仓库里已提交的上一版比对，
 * 抽出涨跌写进 changes，并把真正变化过的价格追加成 history 的点。
 * 上一版取自 git HEAD，工作区没有版本历史时只做首期基线。
 * 用法：node scripts/diff-history.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  dateOf,
  pointOf,
  priceChanged,
  samePoint,
  seriesKey,
  toPerMillion,
} from './lib/history.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CURRENT = path.join(ROOT, 'src/data/pricing.json');
const CHANGES = path.join(ROOT, 'src/data/changes.json');
const HISTORY = path.join(ROOT, 'src/data/history.json');
const MAX_PERIODS = 12;
const MAX_POINTS = 52;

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
      maxBuffer: 16 * 1024 * 1024,
    });
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** 内容没变就不写，避免每周产生空提交 */
function writeIfChanged(file, payload, compact = false) {
  const next = compact ? `${JSON.stringify(payload)}\n` : `${JSON.stringify(payload, null, 2)}\n`;
  if (existsSync(file) && readFileSync(file, 'utf8') === next) return false;
  writeFileSync(file, next);
  return true;
}

function round(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

/** 同一厂商同一模型有多个条目时，用最低综合价代表该序列 */
function indexModels(dataset) {
  const map = new Map();
  for (const model of dataset?.models ?? []) {
    const key = seriesKey(model);
    const input = toPerMillion(model.input, model.unit) ?? 0;
    const output = toPerMillion(model.output, model.unit) ?? 0;
    const cost = input * 0.75 + output * 0.25;
    const previous = map.get(key);
    if (!previous || cost < previous.cost) map.set(key, { model, cost });
  }
  return map;
}

/** 价格字段按统一口径比对，单位从元/千换成元/百万不算调价 */
function diffPrices(previous, current) {
  const before = new Map((previous.models ?? []).map((model) => [model.id, model]));
  const vendors = new Map((current.vendors ?? []).map((vendor) => [vendor.id, vendor]));
  const items = [];

  for (const model of current.models ?? []) {
    const old = before.get(model.id);
    if (!old) continue;
    const unit = model.unit === 'per_call' ? 'per_call' : 'per_1m_tokens';
    for (const field of PRICE_FIELDS) {
      const from = toPerMillion(old[field.key], old.unit);
      const to = toPerMillion(model[field.key], model.unit);
      if (from === null || to === null || from === to) continue;
      const base = {
        modelId: model.id,
        name: model.name,
        vendorId: model.vendorId,
        vendorName: vendors.get(model.vendorId)?.name ?? model.vendorId,
        unit,
      };
      if (from === 0) {
        /* 免费转收费单独标事件，不能算成「上涨 100%」 */
        items.push({ ...base, field: '计费状态', from: 0, to, pct: 0, kind: 'billing' });
        continue;
      }
      items.push({
        ...base,
        field: field.label,
        from,
        to,
        pct: round(((to - from) / from) * 100),
      });
    }
  }

  return items
    .filter((item) => item.kind === 'billing' || item.pct !== 0)
    .sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
}

/** 把新点追加到序列；同一天只保留一条，重复运行不产生重复点 */
function appendPoint(series, point) {
  const last = series[series.length - 1];
  if (last && last.d === point.d) {
    if (samePoint(last, point)) return false;
    series[series.length - 1] = point;
    return true;
  }
  series.push(point);
  return true;
}

/** 用当前价格建立首期基线，历史只能从改造当周开始 */
function buildBaseline(current, date) {
  const series = {};
  for (const [key, { model }] of indexModels(current)) {
    series[key] = [pointOf(model, date)];
  }
  return { schemaVersion: 1, updatedAt: date, retention: MAX_POINTS, series };
}

/** 在已有序列上追加变化点、分档事件与下线标记 */
function updateSeries(history, current, previous, date) {
  const series = history.series ?? {};
  const currentMap = indexModels(current);
  const previousMap = previous ? indexModels(previous) : new Map();
  let appended = 0;

  for (const [key, { model }] of currentMap) {
    const points = Array.isArray(series[key]) ? series[key] : [];
    const last = points[points.length - 1];
    const next = pointOf(model, date);
    if (!last || last.removed) {
      points.push(next);
      appended += 1;
    } else if (priceChanged(last, next)) {
      if (appendPoint(points, next)) appended += 1;
    } else if (last.tiers !== next.tiers) {
      const event = { ...next, event: 'tiers' };
      if (appendPoint(points, event)) appended += 1;
    }
    series[key] = points.slice(-MAX_POINTS);
  }

  for (const key of Object.keys(series)) {
    if (currentMap.has(key)) continue;
    /* 只有上一版确实在售才算下线；抓取失败导致的临时缺条目不能误标 */
    if (!previousMap.has(key)) continue;
    const points = series[key];
    const last = points[points.length - 1];
    if (last?.removed) continue;
    if (appendPoint(points, { d: date, removed: true })) appended += 1;
    series[key] = points.slice(-MAX_POINTS);
  }

  return {
    schemaVersion: 1,
    updatedAt: date,
    retention: MAX_POINTS,
    series,
    appended,
  };
}

function main() {
  const current = readJson(CURRENT);
  if (!current) {
    console.warn('[history] 找不到 src/data/pricing.json，跳过');
    return;
  }
  const date = dateOf(current.generatedAt, new Date().toISOString().slice(0, 10));
  const previous = readPrevious();

  /* changes.json：保持现有期次结构 */
  if (previous) {
    const items = diffPrices(previous, current);
    if (items.length) {
      const history = readJson(CHANGES) ?? { periods: [] };
      const from = dateOf(previous.generatedAt);
      const periods = [
        { date, from, total: items.length, items },
        ...(history.periods ?? []).filter((period) => period.date !== date),
      ].slice(0, MAX_PERIODS);
      writeIfChanged(CHANGES, { schemaVersion: 1, updatedAt: date, periods });
      console.log(`[changes] 记录 ${items.length} 条调价，累积 ${periods.length} 期`);
    } else {
      console.log('[changes] 本期没有价格变动');
    }
  } else {
    console.log('[changes] 没有可比的上一版（工作区无 git 历史），保持现有记录');
  }

  /* history.json：首期建基线，之后只在价格或分档变化时追加 */
  const existing = readJson(HISTORY);
  const result = existing && Object.keys(existing.series ?? {}).length
    ? updateSeries(existing, current, previous, date)
    : { ...buildBaseline(current, date), appended: Object.keys(indexModels(current)).length };
  const written = writeIfChanged(
    HISTORY,
    {
      schemaVersion: result.schemaVersion,
      updatedAt: result.updatedAt,
      retention: result.retention,
      series: result.series,
    },
    true,
  );
  const keys = Object.keys(result.series).length;
  const points = Object.values(result.series).reduce((sum, list) => sum + list.length, 0);
  console.log(
    `[history] ${written ? '写入' : '无变化'} · ${keys} 个序列 / ${points} 个点 / 新增 ${result.appended} 个`,
  );
}

main();
