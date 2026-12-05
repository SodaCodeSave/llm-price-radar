/**
 * 抓取京东云 JoyBuilder 在线推理按 token 后付费价格表。
 * 表以 markdown 转义字符串嵌在页面里，单价单位为元/千 token。
 *
 * 用法：node scripts/scrapers/scrape-jdcloud.mjs
 * 输出：scripts/.cache/jd-rows.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText } from '../lib/html-table.mjs';

const URL = 'https://docs.jdcloud.com/cn/jdaip/maas-billing-rules';

/** 页面把 markdown 存成 JSON 字符串，还原转义 */
function decode(raw) {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\u003C/gi, '<')
    .replace(/\\u003E/gi, '>')
    .replace(/\\u002F/gi, '/')
    .replace(/\\"/g, '"');
}

/** 定位「按 token 后付费价格」之后的第一张表 */
function extractTable(text) {
  const anchor = text.indexOf('按 token 后付费价格');
  if (anchor < 0) throw new Error('未找到按 token 后付费价格段落');
  const tableStart = text.indexOf('| 模型', anchor);
  if (tableStart < 0) throw new Error('未找到价格表');
  const lines = [];
  for (const line of text.slice(tableStart).split('\n')) {
    if (!line.trim().startsWith('|')) break;
    lines.push(line);
  }
  return lines;
}

// 国内站点从 GitHub Actions 访问经常连接超时，重试后仍失败就跳过本次抓取，保留旧数据
try {
  const raw = await fetchText(URL, { timeout: 30000 });
  const lines = extractTable(decode(raw));

  const rows = [];
  for (const line of lines) {
    if (/^\|\s*-/.test(line) || /模型\s*\|/.test(line)) continue;
    const cells = line.split('|').slice(1, -1).map((x) => x.trim());
    if (cells.length < 3 || !cells[1]) continue;
    rows.push({ model: cells[0], input: cells[1], output: cells[2] });
  }

  if (rows.length < 10) {
    throw new Error(`只解析到 ${rows.length} 行价格，低于预期 10 行，疑似页面改版`);
  }

  mkdirSync('scripts/.cache', { recursive: true });
  writeFileSync(
    'scripts/.cache/jd-rows.json',
    JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, rows }, null, 2) + '\n',
  );

  console.log(`[scrape] 在线推理价格表 ${rows.length} 行 -> scripts/.cache/jd-rows.json`);
  for (const row of rows.slice(0, 8)) console.log(`   ${row.model} | ${row.input} | ${row.output}`);
} catch (error) {
  console.warn(`::warning title=京东云抓取失败::${error.message}，本次跳过，沿用现有数据`);
}
