/**
 * 刷新 src/data/holidays.json 里的法定节假日与调休安排。
 *
 * 数据源用公开的节假日接口，取「今年」和「明年」两年：
 * - 官方安排通常在上一年的 11 月公布，明年数据拉不到时直接跳过，不覆盖已有内容
 * - 任何一步失败都以退出码 0 结束，避免阻断构建与数据更新流水线
 *
 * 用法：node scripts/fetch-holidays.mjs [--year 2027]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = path.join(ROOT, 'src/data/holidays.json');
const ENDPOINT = (year) => `https://timor.tech/api/holiday/year/${year}`;
const MIN_HOLIDAYS = 3;

function readCurrent() {
  try {
    return JSON.parse(readFileSync(TARGET, 'utf8'));
  } catch {
    return { updatedAt: '', source: '', note: '', years: {} };
  }
}

async function fetchYear(year) {
  const response = await fetch(ENDPOINT(year), {
    headers: { 'user-agent': 'llm-price-radar/1.0 (+https://github.com/SodaCodeSave/llm-price-radar)' },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  if (!payload || payload.code !== 0 || !payload.holiday) throw new Error('返回结构不符合预期');

  const holidays = [];
  const makeupWorkdays = [];
  for (const [key, item] of Object.entries(payload.holiday)) {
    const date = item?.date ?? `${year}-${key}`;
    if (item?.holiday === true) holidays.push(date);
    else if (item?.holiday === false) makeupWorkdays.push(date);
  }
  if (holidays.length < MIN_HOLIDAYS) throw new Error(`只拿到 ${holidays.length} 个节假日，疑似未公布`);
  return { holidays: holidays.sort(), makeupWorkdays: makeupWorkdays.sort() };
}

async function main() {
  const argv = process.argv.slice(2);
  const yearFlag = argv.indexOf('--year');
  const now = new Date();
  const years = yearFlag >= 0 && argv[yearFlag + 1]
    ? [Number(argv[yearFlag + 1])]
    : [now.getFullYear(), now.getFullYear() + 1];

  const data = readCurrent();
  let changed = false;

  for (const year of years) {
    if (!Number.isFinite(year)) continue;
    try {
      const parsed = await fetchYear(year);
      data.years[String(year)] = parsed;
      changed = true;
      console.log(`[holidays] ${year} 年：${parsed.holidays.length} 个节假日 / ${parsed.makeupWorkdays.length} 个调休上班日`);
    } catch (error) {
      console.warn(`[holidays] ${year} 年跳过：${error.message}`);
    }
  }

  if (!changed) {
    console.log('[holidays] 没有新数据，保持原文件不变');
    return;
  }

  data.updatedAt = new Date().toISOString().slice(0, 10);
  data.source = data.source || '公开节假日接口';
  data.note = data.note || '用于判断分档价格里的「法定节假日全天」条件；未覆盖的年份退化为仅按周末判断';
  writeFileSync(TARGET, `${JSON.stringify(data, null, 2)}\n`);
  console.log('[holidays] 已更新 src/data/holidays.json');
}

main().catch((error) => {
  console.warn(`[holidays] 刷新失败，保持原文件：${error.message}`);
});
