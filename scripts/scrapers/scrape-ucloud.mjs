/**
 * 抓取优刻得旗下优云智算 ModelVerse「计费说明」页（Nextra 服务端渲染的静态表格）。
 * 语言模型表按「厂商 / 模型 / 价格」公示，单位元/百万 tokens；生图、视频、语音表按张或按秒计费，不并入。
 *
 * 用法：node scripts/scrapers/scrape-ucloud.mjs
 * 输出：scripts/.cache/ucloud-tables.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, parseTables } from '../lib/html-table.mjs';

const URL = 'https://compshare.cn/docs/modelverse/price';
const CACHE = 'scripts/.cache/ucloud-tables.json';

const html = await fetchText(URL, { timeout: 30000 });
const tables = parseTables(html).map((table) => table.rows);

/** 语言模型表：表头是「厂商 / 模型 / 价格」，价格列按元/百万 tokens 公示 */
const llm = tables.find((rows) => {
  const header = rows[0] ?? [];
  return header.includes('厂商') && header.some((cell) => cell.includes('模型')) && header.includes('价格');
});
if (!llm) throw new Error('优云智算计费页未找到语言模型价格表，页面可能改版');

const priced = llm.filter((row) => /元\s*\/\s*百万\s*tokens/i.test(row[2] ?? ''));
if (priced.length < 20) throw new Error(`优云智算语言模型价格表只解析到 ${priced.length} 行，低于预期 20 行`);

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  CACHE,
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, rows: llm }, null, 2)}\n`,
);

console.log(`[scrape] 优云智算：${llm.length - 1} 行语言模型 -> ${CACHE}`);
