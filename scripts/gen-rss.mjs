/**
 * 由 src/data/changes.json 生成 dist/rss.xml，供订阅调价动态。
 * 在 build 末尾执行；没有调价记录时输出一个合法的空频道，避免订阅端 404。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'src/data/changes.json');
const OUT_DIR = path.join(ROOT, 'dist');
const SITE = 'https://sodacodesave.github.io/llm-price-radar/';

const EMPTY = { periods: [] };

function escape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function readChanges() {
  if (!existsSync(SOURCE)) return EMPTY;
  try {
    return JSON.parse(readFileSync(SOURCE, 'utf8'));
  } catch {
    return EMPTY;
  }
}

const data = readChanges();
const periods = (data.periods ?? []).slice(0, 12);

const items = periods
  .map((period) => {
    const lines = period.items
      .slice(0, 12)
      .map((item) => `${item.name}（${item.vendorName}）${item.field} ${item.from} → ${item.to}，${item.pct > 0 ? '涨' : '降'} ${Math.abs(item.pct)}%`)
      .join('\n');
    const more = period.items.length > 12 ? `\n另有 ${period.items.length - 12} 条` : '';
    return `    <item>
      <title>${escape(`${period.date} 调价 ${period.total} 条`)}</title>
      <link>${escape(`${SITE}#/changes`)}</link>
      <guid isPermaLink="false">${escape(`llm-radar-changes-${period.date}`)}</guid>
      <pubDate>${new Date(`${period.date}T00:00:00+08:00`).toUTCString()}</pubDate>
      <description>${escape(lines + more)}</description>
    </item>`;
  })
  .join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>国内大模型调价动态 · LLM Price Radar</title>
    <link>${escape(SITE)}</link>
    <description>各平台大模型 API 价格变动记录，每周抓取一次</description>
    <language>zh-CN</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;

if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(path.join(OUT_DIR, 'rss.xml'), xml);
console.log(`[rss] 生成 ${periods.length} 期调价记录`);
