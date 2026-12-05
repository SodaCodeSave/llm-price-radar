/**
 * 抓取华为云 MaaS 文本生成模型的计费表与模型元数据。
 * 计费页是静态 HTML，表格含 rowspan，按列状态机还原每行七列。
 *
 * 用法：node scripts/scrapers/scrape-huaweicloud.mjs
 * 输出：scripts/.cache/hw-rows.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';

const PRICE_URL = 'https://support.huaweicloud.com/price-maas/price-maas-0002.html';
const MODEL_URL = 'https://support.huaweicloud.com/model-list-maas/model_list_0001.md';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const COLS = 7;

const strip = (value) =>
  value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

async function get(url) {
  const res = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'zh-CN' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.text();
}

/** 把计费表格按 rowspan 还原成每行七列：模型名 / 忙闲时 / Token数 / 时段 / 缓存 / 输入 / 输出 */
function parsePriceTable(html) {
  const tbody = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  if (!tbody) throw new Error('未找到计费表格 tbody');

  const rowMatches = [...tbody[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  const carry = [];
  const grid = [];

  for (const rowMatch of rowMatches) {
    const row = Array(COLS).fill('');
    for (const span of carry) {
      if (span.rowsLeft > 0) {
        row[span.col] = span.value;
        span.rowsLeft -= 1;
      }
    }

    let col = 0;
    const cells = [...rowMatch[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)];
    for (const cell of cells) {
      const text = strip(cell[2]);
      while (col < COLS && row[col] !== '') col += 1;
      if (col >= COLS) break;
      row[col] = text;
      const rowspan = cell[1].match(/rowspan\s*=\s*["']?(\d+)/i);
      if (rowspan && Number(rowspan[1]) > 1) {
        carry.push({ col, value: text, rowsLeft: Number(rowspan[1]) - 1 });
      }
      col += 1;
    }

    if (row.some(Boolean)) grid.push(row);
  }
  return grid;
}

/** 从模型列表 markdown 提取上下文长度、最大输出与能力 */
function parseModelMeta(md) {
  const meta = {};
  for (const line of md.split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const cols = line.split('|').map((x) => x.trim());
    const id = cols[1] ?? '';
    const limit = cols[3] ?? '';
    if (!/^[a-zA-Z][a-zA-Z0-9._-]*$/.test(id) || !/上下文长度/.test(limit)) continue;
    const context = limit.match(/上下文长度：\s*(\d+)\s*([KM])/i);
    const output = limit.match(/最大输出长度：\s*(\d+)\s*([KM])/i);
    const scale = (value, unit) => (value ? Number(value[1]) * (/K/i.test(value[2]) ? 1024 : 1048576) : null);
    meta[id.toLowerCase()] = {
      contextLength: scale(context),
      maxOutput: scale(output),
      ability: cols[2] ?? '',
    };
  }
  return meta;
}

const [priceHtml, modelMd] = await Promise.all([get(PRICE_URL), get(MODEL_URL)]);
const rows = parsePriceTable(priceHtml);
const meta = parseModelMeta(modelMd);

const named = rows.filter((row) => /^[A-Za-z][A-Za-z0-9._-]+$/.test(row[0]));
if (named.length < 5) {
  throw new Error(`计费表只解析到 ${named.length} 个模型，低于预期 5 个，疑似页面改版`);
}

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  'scripts/.cache/hw-rows.json',
  JSON.stringify(
    { fetchedAt: new Date().toISOString(), priceUrl: PRICE_URL, modelUrl: MODEL_URL, rows, meta },
    null,
    2,
  ) + '\n',
);

console.log(`[scrape] 计费表 ${rows.length} 行 / ${named.length} 个模型，元数据 ${Object.keys(meta).length} 条 -> scripts/.cache/hw-rows.json`);
for (const name of [...new Set(named.map((row) => row[0]))]) {
  const group = rows.filter((row) => row[0] === name);
  console.log(`   ${name}：${group.length} 档`);
}
