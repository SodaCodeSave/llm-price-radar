/**
 * 抓取商汤日日新（SenseNova）官方计费页（静态 HTML 表格）。
 * 文本模型按「输入 / 输出」两列、元/千 tokens 公示。
 *
 * 用法：node scripts/scrapers/scrape-sensenova.mjs
 * 输出：scripts/.cache/sensenova-tables.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText, parseTables } from '../lib/html-table.mjs';

const URL = 'https://www.sensecore.cn/help/docs/model-as-a-service/nova/pricing';

/** 商汤文档偶尔会返回未渲染的空壳，重试几次再放弃 */
async function loadTables() {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const html = await fetchText(URL);
    const tables = parseTables(html)
      .map((table) => table.rows)
      // 表头只有「计费项 / 单价」，token 口径写在数据行里
      .filter((rows) => rows.some((row) => row.some((cell) => cell.includes('输入tokens'))));
    if (tables.length) return tables;
    await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
  }
  return [];
}

const tables = await loadTables();

if (tables.length < 2) throw new Error(`商汤计费页只解析到 ${tables.length} 张 token 表，低于预期 2 张`);

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  'scripts/.cache/sensenova-tables.json',
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, tables }, null, 2)}\n`,
);

console.log(`[scrape] 商汤日日新：${tables.length} 张 token 价格表 -> scripts/.cache/sensenova-tables.json`);
for (const rows of tables) console.log(`   ${rows.length - 1} 行`);
