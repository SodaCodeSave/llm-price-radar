/**
 * 抓取腾讯云 TokenHub 广州地域的语言模型按量计费表。
 * 页面是 slate 结构 HTML，语言模型为第一个表格，含 rowspan 的峰谷/长度分档。
 *
 * 用法：node scripts/scrapers/scrape-tokenhub.mjs
 * 输出：scripts/.cache/th-rows.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';

const URL = 'https://cloud.tencent.com/document/product/1823/130055';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const COLS = 9;

const strip = (value) =>
  value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const response = await fetch(URL, { headers: { 'user-agent': UA, 'accept-language': 'zh-CN' } });
if (!response.ok) throw new Error(`HTTP ${response.status}`);
const html = await response.text();

/** 九列：模型名 / model / 条件 / 峰谷 / 推理输入 / 推理输出 / 缓存命中 / 缓存写入5min / 缓存写入1h */
function parseTable(tableHtml) {
  const rowMatches = [...tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  const grid = [];

  for (const rowMatch of rowMatches) {
    const cells = [...rowMatch[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)];
    if (cells.length < COLS) continue;
    const row = cells.map((cell) => strip(cell[1]));
    if (row.some(Boolean)) grid.push(row);
  }
  return grid;
}

const tables = [...html.matchAll(/<table[\s\S]*?<\/table>/gi)];
if (!tables.length) throw new Error('页面未找到表格');
const firstTable = tables[0][0];
if (!/推理输入/.test(strip(firstTable))) throw new Error('首个表格不是语言模型计费表，页面可能改版');

const rows = parseTable(firstTable);
const priced = rows.filter((row) => /^[0-9.]+$/.test(row[4]) && /^[0-9.]+$/.test(row[5]));
if (priced.length < 10) {
  throw new Error(`计费表只解析到 ${priced.length} 行有效价格，低于预期 10 行，疑似页面改版`);
}

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  'scripts/.cache/th-rows.json',
  JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, rows }, null, 2) + '\n',
);

console.log(`[scrape] 语言模型计费表 ${rows.length} 行 / ${priced.length} 行有效价格 -> scripts/.cache/th-rows.json`);
for (const name of [...new Set(priced.map((row) => row[0]))]) {
  const group = priced.filter((row) => row[0] === name);
  console.log(`   ${name}：${group.length} 档`);
}
