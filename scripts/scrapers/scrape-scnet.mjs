/**
 * 抓取国家超算互联网 OpenAPI 文档里的模型计费表（VitePress 静态页）。
 * 语言模型表列：模型 / 上下文长度 / 输入价格（原价）/ 输出价格（原价）/ 备注；
 * 向量模型表列：模型 / 输入价格。按次或按秒计费的服务（OCR、视频等）不并入。
 *
 * 用法：node scripts/scrapers/scrape-scnet.mjs
 * 输出：scripts/.cache/scnet-tables.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, parseTables } from '../lib/html-table.mjs';

const URL = 'https://www.scnet.cn/ac/openapi/doc/2.0/moduleapi/tutorial/modulefee.html';
const CACHE = 'scripts/.cache/scnet-tables.json';

const html = await fetchText(URL, { timeout: 30000 });
const tables = parseTables(html).map((table) => table.rows);

const chat = tables.find((rows) => {
  const header = rows[0] ?? [];
  return header.includes('模型') && header.some((cell) => cell.includes('上下文')) && header.some((cell) => cell.includes('输入价格'));
});
const embedding = tables.find((rows) => {
  const header = rows[0] ?? [];
  return header.includes('模型') && header.length === 2 && header.some((cell) => cell.includes('输入价格'));
});

if (!chat) throw new Error('超算互联网计费页未找到语言模型价格表，页面可能改版');
const priced = chat.filter((row) => /元\s*\/\s*百万\s*Tok/i.test(row.join(' ')));
if (priced.length < 5) throw new Error(`超算互联网语言模型价格表只解析到 ${priced.length} 行，低于预期 5 行`);

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  CACHE,
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, chat, embedding: embedding ?? [] }, null, 2)}\n`,
);

console.log(
  `[scrape] 超算互联网：语言模型 ${chat.length - 1} 行 / 向量模型 ${Math.max(0, (embedding?.length ?? 1) - 1)} 行 -> ${CACHE}`,
);
