/**
 * 抓取 PPIO 派欧云「产品价格」页（静态 HTML 表格）。
 * 大语言模型表按「阶梯 / 上下文 / 输入 / 缓存写入 / 缓存读取 / 输出」公示，单位 ￥/百万 tokens。
 *
 * 用法：node scripts/scrapers/scrape-ppio.mjs
 * 输出：scripts/.cache/ppio-tables.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, parseTables } from '../lib/html-table.mjs';

const URL = 'https://ppio.com/pricing';

const html = await fetchText(URL);
const tables = parseTables(html)
  .map((table) => table.rows)
  .filter((rows) => {
    const header = rows[0] ?? [];
    if (!header.some((cell) => cell.includes('模型名称'))) return false;
    // 语言模型表用「输入 (/Mt)」，向量模型表只有「价格」
    return header.some((cell) => /输入/.test(cell) && /Mt|百万/.test(cell)) || header.some((cell) => cell.trim() === '价格');
  });

if (tables.length < 8) throw new Error(`PPIO 价格页只解析到 ${tables.length} 张模型价格表，低于预期 8 张`);

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  'scripts/.cache/ppio-tables.json',
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, tables }, null, 2)}\n`,
);

console.log(`[scrape] PPIO：${tables.length} 张模型价格表 -> scripts/.cache/ppio-tables.json`);
for (const rows of tables) console.log(`   ${rows.length - 1} 行 · ${rows[0].join(' / ').slice(0, 60)}`);
