/**
 * 抓取零一万物官方文档里的模型价格表。
 * 页面是 Next.js 流式渲染（RSC），表格数据直接嵌在 HTML 的 flight 载荷里，
 * 因此不需要浏览器，按顺序取「模型 / 上下文 / 特性 / 场景 / 价格」五元组即可。
 *
 * 用法：node scripts/scrapers/scrape-lingyiwanwu.mjs
 * 输出：scripts/.cache/yi-rows.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText } from '../lib/html-table.mjs';

const URL = 'https://platform.lingyiwanwu.com/docs';
const COLS = 5;

const html = await fetchText(URL);
const header = html.indexOf('价格/1M token');
if (header < 0) throw new Error('零一万物文档页未找到价格表头，页面可能改版');

const bodyStart = html.indexOf('tbody', header);
const bodyEnd = html.indexOf('关于计费', bodyStart);
if (bodyStart < 0 || bodyEnd < 0) throw new Error('零一万物价格表结构变化，未定位到 tbody 结尾');

const segment = html.slice(bodyStart, bodyEnd);
// flight 载荷里的引号是 JSON 转义过的，先还原再按隐藏的 children 字段取文本
const decoded = segment.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
const cells = [...decoded.matchAll(/"children":"([^"]*)"/g)].map((match) => match[1].trim());

if (cells.length < COLS * 2) throw new Error(`零一万物价格表只解析到 ${cells.length} 个单元格`);
const rows = [];
for (let i = 0; i + COLS <= cells.length; i += COLS) rows.push(cells.slice(i, i + COLS));

const priced = rows.filter((row) => /¥|免费/.test(row[COLS - 1]));
if (!priced.length) throw new Error('零一万物价格表未解析到有效价格');

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  'scripts/.cache/yi-rows.json',
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, rows }, null, 2)}\n`,
);

console.log(`[scrape] 零一万物：${priced.length} 个模型 -> scripts/.cache/yi-rows.json`);
for (const row of priced) console.log(`   ${row[0]} | ${row[1]} | ${row[4]}`);
