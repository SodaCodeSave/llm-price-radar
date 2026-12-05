/**
 * 抓取阶跃星辰官方定价文档（Mintlify Markdown）。
 * 文本 / 多模态与实时语音两张表都是「输入未命中 / 输入命中 / 输出」结构。
 *
 * 用法：node scripts/scrapers/scrape-stepfun.mjs
 * 输出：scripts/.cache/stepfun-tables.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText } from '../lib/html-table.mjs';
import { parseMarkdownTables } from '../lib/markdown.mjs';

const URL = 'https://platform.stepfun.com/docs/zh/guides/pricing/details.md';

// 国内站点从 GitHub Actions 访问经常连接超时，重试后仍失败就跳过本次抓取，保留旧数据
try {
  const markdown = await fetchText(URL, { timeout: 30000, headers: { accept: 'text/markdown' } });
  if (!/输入价格（缓存未命中）/.test(markdown)) throw new Error('阶跃星辰定价文档结构变化，未找到缓存价格表头');

  const tables = parseMarkdownTables(markdown)
    .filter((table) => table.rows[0]?.some((cell) => cell.includes('缓存未命中')))
    .map((table) => ({ ...table, rows: table.rows.map((row) => row.map((cell) => cell.replace(/`/g, '').trim())) }));

  if (!tables.length) throw new Error('阶跃星辰文档未解析到 token 价格表');

  mkdirSync('scripts/.cache', { recursive: true });
  writeFileSync(
    'scripts/.cache/stepfun-tables.json',
    `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, tables }, null, 2)}\n`,
  );

  console.log(`[scrape] 阶跃星辰：${tables.length} 张 token 价格表 -> scripts/.cache/stepfun-tables.json`);
  for (const table of tables) console.log(`   ${table.section}：${table.rows.length - 1} 行`);
} catch (error) {
  console.warn(`::warning title=阶跃星辰抓取失败::${error.message}，本次跳过，沿用现有数据`);
}
