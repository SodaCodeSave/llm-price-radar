/**
 * 抓取小米 MiMo 按量计费价格页。
 * 页面是纯客户端渲染，静态 HTML 里没有价格，因此复用 grab.mjs 的无头浏览器渲染，
 * 再用 --json 拿回结构化表格。渲染慢或偶发风控时重试几次，仍失败则跳过本次抓取。
 *
 * 用法：node scripts/scrapers/scrape-mimo.mjs
 * 输出：scripts/.cache/mimo-tables.json
 */
import { execFile } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const URL = 'https://platform.xiaomimimo.com/docs/pricing';
const CACHE = 'scripts/.cache/mimo-tables.json';
const ATTEMPTS = 3;

async function readTables() {
  const { stdout } = await run(process.execPath, ['scripts/scrapers/grab.mjs', URL, '--json'], {
    maxBuffer: 32 * 1024 * 1024,
    env: process.env,
  });
  const payload = JSON.parse(stdout);
  const tables = (payload.tables ?? []).filter((rows) => rows[0]?.some((cell) => cell.includes('推理类型')));
  return { payload, tables };
}

let payload = null;
let tables = [];
for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
  try {
    ({ payload, tables } = await readTables());
    if (tables.length) break;
    console.warn(`[scrape] 小米 MiMo 第 ${attempt} 次渲染未拿到推理价格表`);
  } catch (error) {
    console.warn(`[scrape] 小米 MiMo 第 ${attempt} 次渲染失败：${error.message}`);
  }
  if (attempt < ATTEMPTS) await sleep(5000);
}

const cnyTable = tables.find((rows) => rows.some((row) => row.some((cell) => cell.includes('¥'))));

if (!tables.length || !cnyTable) {
  const reason = tables.length ? '价格表未找到人民币（¥）价格' : '未渲染出推理价格表';
  console.warn(`::warning title=小米 MiMo 抓取失败::${reason}，本次跳过，沿用现有数据`);
} else {
  mkdirSync('scripts/.cache', { recursive: true });
  writeFileSync(
    CACHE,
    `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: payload.url ?? URL, rows: cnyTable }, null, 2)}\n`,
  );

  console.log(`[scrape] 小米 MiMo：${cnyTable.length - 1} 行 -> ${CACHE}`);
}
