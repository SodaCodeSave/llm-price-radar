/**
 * 抓取阿里云百炼「模型价格」页（静态 HTML 表格）。
 * 页面按地域与模型族拆成多张表，这里只取「全球」地域的文本模型 token 价。
 *
 * 用法：node scripts/scrapers/scrape-aliyun.mjs
 * 输出：scripts/.cache/aliyun-tables.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, parseTables } from '../lib/html-table.mjs';

const URL = 'https://help.aliyun.com/zh/model-studio/model-pricing';

const html = await fetchText(URL);
const tables = parseTables(html)
  .map((table) => table.rows)
  .filter(
    (rows) =>
      rows[0]?.some((cell) => cell.includes('模型 ID')) &&
      rows[0]?.some((cell) => cell.includes('输入单价')) &&
      rows[0]?.some((cell) => cell.includes('输出单价')) &&
      // 只保留 token 计价的文本模型表，图片 / 语音表没有「单次请求的输入 Token」
      rows[0]?.some((cell) => cell.includes('单次请求的输入 Token')),
  );

if (tables.length < 5) throw new Error(`阿里百炼只解析到 ${tables.length} 张 token 价格表，低于预期 5 张`);

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  'scripts/.cache/aliyun-tables.json',
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, tables }, null, 2)}\n`,
);

console.log(`[scrape] 阿里百炼：${tables.length} 张 token 价格表 -> scripts/.cache/aliyun-tables.json`);
for (const rows of tables) console.log(`   ${rows.length - 1} 行 · ${rows[0].length} 列`);
