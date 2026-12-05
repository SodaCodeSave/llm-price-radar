/**
 * 抓取 MiniMax 官方定价页（静态 HTML 表格）。
 * 语言模型价格表有「标准价 / 优先服务价」两个标签页，这里只取标准价。
 *
 * 用法：node scripts/scrapers/scrape-minimax.mjs
 * 输出：scripts/.cache/minimax-tables.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, parseTables } from '../lib/html-table.mjs';

const URL = 'https://platform.minimax.cn/docs/pricing/overview';

const html = await fetchText(URL);
const tables = parseTables(html)
  .map((table) => table.rows)
  .filter((rows) => rows[0]?.some((cell) => cell.includes('输入价格')) && rows[0]?.some((cell) => cell.includes('输出价格')));

if (!tables.length) throw new Error('MiniMax 定价页未找到语言模型价格表，页面可能改版');

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  'scripts/.cache/minimax-tables.json',
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, tables }, null, 2)}\n`,
);

console.log(`[scrape] MiniMax：${tables.length} 张 token 价格表 -> scripts/.cache/minimax-tables.json`);
for (const rows of tables) console.log(`   ${rows.length - 1} 行：${rows.slice(1).map((row) => row[0]).join('、')}`);
