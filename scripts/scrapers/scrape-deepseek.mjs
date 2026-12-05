/**
 * 抓取 DeepSeek 官方价格页（静态 HTML 表格）。
 * 价格表按「缓存命中输入 / 缓存未命中输入 / 输出 × 高峰、空闲」展开。
 *
 * 用法：node scripts/scrapers/scrape-deepseek.mjs
 * 输出：scripts/.cache/ds-rows.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, parseTables } from '../lib/html-table.mjs';

const URL = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing';

const html = await fetchText(URL);
const tables = parseTables(html);
const main = tables[0]?.rows ?? [];
if (!main.some((row) => row.join(' ').includes('百万tokens输入'))) {
  throw new Error('DeepSeek 价格表结构变化，未找到「百万tokens输入」行');
}
if (!main.some((row) => /^价格/.test(row[0] ?? ''))) throw new Error('DeepSeek 价格表缺少价格区块');

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  'scripts/.cache/ds-rows.json',
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, rows: main }, null, 2)}\n`,
);

console.log(`[scrape] DeepSeek 价格表 ${main.length} 行 -> scripts/.cache/ds-rows.json`);
