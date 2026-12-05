/**
 * 抓取百川智能官方价格页（静态 HTML 表格）。
 * 表格列：计费项 / 上下文长度 / 时间 / 价格 / 备注。
 *
 * 用法：node scripts/scrapers/scrape-baichuan.mjs
 * 输出：scripts/.cache/bc-rows.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, parseTables } from '../lib/html-table.mjs';

const URL = 'https://platform.baichuan-ai.com/prices';

// 国内站点从 GitHub Actions 访问经常连接超时，重试后仍失败就跳过本次抓取，保留旧数据
try {
  const html = await fetchText(URL, { timeout: 30000 });
  const tables = parseTables(html);
  if (!tables.length) throw new Error('百川价格页未找到表格，页面可能改版');

  const chat = tables[0]?.rows ?? [];
  const embedding = tables[1]?.rows ?? [];
  const priced = chat.filter((row) => /元\s*\/\s*千\s*tokens/i.test(row.join(' ')));
  if (priced.length < 5) throw new Error(`百川价格表只解析到 ${priced.length} 行，低于预期 5 行`);

  mkdirSync('scripts/.cache', { recursive: true });
  writeFileSync(
    'scripts/.cache/bc-rows.json',
    `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, chat, embedding }, null, 2)}\n`,
  );

  console.log(`[scrape] 百川：对话模型 ${chat.length} 行 / 向量模型 ${embedding.length} 行 -> scripts/.cache/bc-rows.json`);
} catch (error) {
  console.warn(`::warning title=百川抓取失败::${error.message}，本次跳过，沿用现有数据`);
}
