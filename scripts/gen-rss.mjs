/**
 * 由 src/data/changes.json 生成订阅源：
 * - dist/rss.xml：全站调价动态
 * - dist/rss/<vendorId>.xml：每家平台的调价动态，关注列表只在站内生效
 * 在 build 末尾执行；没有调价记录时输出合法空频道，避免订阅端 404。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'src/data/changes.json');
const PRICING = path.join(ROOT, 'src/data/pricing.json');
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

function readJson(file, fallback) {
  if (!existsSync(file)) return fallback;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function itemText(item) {
  if (item.kind === 'billing') {
    return `${item.name}（${item.vendorName}）开始计费，${item.field} ${item.from} → ${item.to}`;
  }
  return `${item.name}（${item.vendorName}）${item.field} ${item.from} → ${item.to}，${item.pct > 0 ? '涨' : '降'} ${Math.abs(item.pct)}%`;
}

function renderItems(periods) {
  return periods
    .map((period) => {
      const lines = period.items.slice(0, 12).map(itemText).join('\n');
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
}

function renderFeed({ title, description, link, items }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escape(title)}</title>
    <link>${escape(link)}</link>
    <description>${escape(description)}</description>
    <language>zh-CN</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

const data = readJson(SOURCE, EMPTY);
const periods = (data.periods ?? []).slice(0, 12);

if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

writeFileSync(
  path.join(OUT_DIR, 'rss.xml'),
  renderFeed({
    title: '国内大模型调价动态 · LLM Price Radar',
    description: '各平台大模型 API 价格变动记录，每周抓取一次',
    link: SITE,
    items: renderItems(periods),
  }),
);

const vendors = readJson(PRICING, { vendors: [] }).vendors ?? [];
const vendorDir = path.join(OUT_DIR, 'rss');
mkdirSync(vendorDir, { recursive: true });
for (const vendor of vendors) {
  const scoped = periods
    .map((period) => {
      const items = period.items.filter((item) => item.vendorId === vendor.id);
      return items.length ? { ...period, total: items.length, items } : null;
    })
    .filter(Boolean);
  writeFileSync(
    path.join(vendorDir, `${vendor.id}.xml`),
    renderFeed({
      title: `${vendor.name} 调价动态 · LLM Price Radar`,
      description: `${vendor.name} 大模型 API 价格变动记录，每周抓取一次`,
      link: `${SITE}#/changes`,
      items: renderItems(scoped),
    }),
  );
}

console.log(`[rss] 生成全站 ${periods.length} 期调价记录 · ${vendors.length} 个平台订阅源`);
