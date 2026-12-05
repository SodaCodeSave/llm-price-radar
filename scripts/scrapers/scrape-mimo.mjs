/**
 * 抓取小米 MiMo 按量计费价格页。
 * 页面是纯客户端渲染，静态 HTML 里没有价格，因此复用 grab.mjs 的无头浏览器渲染，
 * 再用 --json 拿回结构化表格。
 *
 * 用法：node scripts/scrapers/scrape-mimo.mjs
 * 输出：scripts/.cache/mimo-tables.json
 */
import { execFile } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';

const run = promisify(execFile);
const URL = 'https://platform.xiaomimimo.com/docs/pricing';
const CACHE = 'scripts/.cache/mimo-tables.json';

const { stdout } = await run(process.execPath, ['scripts/scrapers/grab.mjs', URL, '--json'], {
  maxBuffer: 32 * 1024 * 1024,
  env: process.env,
});
const payload = JSON.parse(stdout);
const tables = (payload.tables ?? []).filter((rows) => rows[0]?.some((cell) => cell.includes('推理类型')));
if (!tables.length) throw new Error('小米 MiMo 价格页未渲染出推理价格表，页面可能改版或被风控');

const cnyTable = tables.find((rows) => rows.some((row) => row.some((cell) => cell.includes('¥'))));
if (!cnyTable) throw new Error('小米 MiMo 价格表未找到人民币（¥）价格');

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  CACHE,
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: payload.url ?? URL, rows: cnyTable }, null, 2)}\n`,
);

console.log(`[scrape] 小米 MiMo：${cnyTable.length - 1} 行 -> ${CACHE}`);
