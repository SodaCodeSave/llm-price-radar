/**
 * 抓取智谱 BigModel 官方定价文档（Mintlify Markdown）。
 * 文档把文本 / 视觉 / 向量模型的价格都写成 Markdown 表格，直接按表头筛选即可。
 *
 * 用法：node scripts/scrapers/scrape-zhipu.mjs
 * 输出：scripts/.cache/zhipu-tables.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText } from '../lib/html-table.mjs';
import { parseMarkdownTables } from '../lib/markdown.mjs';

const URL = 'https://docs.bigmodel.cn/cn/guide/start/pricing.md';

const markdown = await fetchText(URL, { headers: { accept: 'text/markdown' } });
if (!/输入单价/.test(markdown)) throw new Error('智谱定价文档结构变化，未找到「输入单价」表头');

const tables = parseMarkdownTables(markdown)
  // 折叠区里每行前面多一个引用标记，去掉它才能对齐列
  .map((table) => ({ ...table, rows: table.rows.map((row) => (row[0] === '>' ? row.slice(1) : row)) }))
  .filter((table) => table.rows[0]?.some((cell) => cell.includes('输入单价')));

if (tables.length < 4) throw new Error(`智谱定价文档只解析到 ${tables.length} 张价格表，低于预期 4 张`);

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  'scripts/.cache/zhipu-tables.json',
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, tables }, null, 2)}\n`,
);

console.log(`[scrape] 智谱：${tables.length} 张 token 价格表 -> scripts/.cache/zhipu-tables.json`);
for (const table of tables) console.log(`   ${table.section}：${table.rows.length - 1} 行`);
