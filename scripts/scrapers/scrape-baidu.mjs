/**
 * 抓取百度千帆官方价格页（静态 HTML 表格）。
 * 官方表格偶有漏写 <tr> 的情况，先补齐再按 rowspan / colspan 还原网格。
 *
 * 用法：node scripts/scrapers/scrape-baidu.mjs
 * 输出：scripts/.cache/baidu-tables.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, parseTables } from '../lib/html-table.mjs';

const URL = 'https://cloud.baidu.com/doc/qianfan/s/wmh4sv6ya';

const raw = await fetchText(URL);
const html = raw.replace(/<\/tr>\s*<td/gi, '</tr><tr><td');

const tables = parseTables(html)
  .map((table) => table.rows)
  .filter((rows) => rows[0]?.some((cell) => cell.includes('在线推理')) && rows[0]?.some((cell) => cell.includes('单位')));

if (!tables.length) throw new Error('百度千帆价格页未找到在线推理表，页面可能改版');

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  'scripts/.cache/baidu-tables.json',
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, tables }, null, 2)}\n`,
);

console.log(`[scrape] 百度千帆：${tables.length} 张在线推理表 -> scripts/.cache/baidu-tables.json`);
for (const rows of tables) console.log(`   ${rows.length - 1} 行 · ${rows[0].length} 列`);
