/**
 * 为每款模型生成一张静态落地页，补上纯前端 hash 路由抓不到的内容：
 * - 标题 / 描述 / canonical / Open Graph
 * - Product + Offer 结构化数据
 * - 不依赖 JS 的价格表与官方来源链接
 *
 * 由 npm run build 在 vite build 之后调用，产物写入 dist/model/<slug>/index.html，
 * 同时按同一批 URL 重写 dist/sitemap.xml。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SOURCE = path.join(ROOT, 'src/data/pricing.json');
const SITE = (process.env.SITE_URL || 'https://sodacodesave.github.io/llm-price-radar').replace(/\/$/, '');

if (!existsSync(path.join(DIST, 'index.html'))) {
  console.warn('[model-pages] dist/index.html 不存在，先执行 vite build');
  process.exit(0);
}

const dataset = JSON.parse(readFileSync(SOURCE, 'utf8'));
const vendorMap = new Map((dataset.vendors ?? []).map((vendor) => [vendor.id, vendor]));

const NOISE = [
  'free', 'preview', 'latest', 'beta', 'exp', 'default', 'fallback', 'thinking',
  'nonthinking', 'eco', 'economy', '正式版', '稳定版', '限时', '即将下线',
];

/** 与 src/lib/pricing.ts 的 canonicalKey 保持同一套归一化规则 */
function canonicalKey(model) {
  for (const candidate of [model.name, String(model.modelId).split('/').pop()]) {
    let key = String(candidate ?? '').toLowerCase();
    if (!key.trim()) continue;
    key = key.split('/').pop();
    key = key.replace(/[（(\[][^）)\]]*[）)\]]/g, '-');
    key = key.replace(/[^a-z0-9]+/g, '-');
    key = key.replace(/(^|-)(?:\d{4}|\d{6}|\d{8})(?=-|$)/g, '$1');
    key = key.replace(new RegExp(`(^|-)(${NOISE.join('|')})(?=-|$)`, 'g'), '$1');
    key = key.replace(/[^a-z0-9]/g, '');
    if (key.length >= 3) return key;
  }
  return '';
}

/** 价格统一折算到「元 / 百万 tokens」 */
function perMillion(value, unit) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
  return Number(value) * (unit === 'per_1k_tokens' ? 1000 : 1);
}

function blended(input, output) {
  if (input === null && output === null) return Number.POSITIVE_INFINITY;
  return (input ?? 0) * 0.75 + (output ?? 0) * 0.25;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatPrice(value) {
  if (value === null) return '—';
  if (value === 0) return '0';
  if (value >= 100) return value.toFixed(0);
  if (value >= 10) return value.toFixed(2).replace(/\.?0+$/, '');
  if (value >= 1) return value.toFixed(2).replace(/\.?0+$/, '');
  if (value >= 0.1) return value.toFixed(3).replace(/\.?0+$/, '');
  return value.toFixed(4).replace(/\.?0+$/, '');
}

const CATEGORY = {
  chat: '对话',
  reasoning: '推理',
  code: '代码',
  vision: '视觉',
  multimodal: '多模态',
  embedding: '向量',
};

/* 按同款规则分组 */
const buckets = new Map();
for (const model of dataset.models ?? []) {
  const key = model.free ? `free-${model.id}` : canonicalKey(model) || `id-${model.id}`;
  const bucket = buckets.get(key);
  if (bucket) bucket.push(model);
  else buckets.set(key, [model]);
}

const usedSlugs = new Set();
const urls = [];

for (const [key, entries] of buckets) {
  const rows = entries.map((model) => {
    const vendor = vendorMap.get(model.vendorId);
    const input = model.free ? 0 : perMillion(model.input, model.unit);
    const output = model.free ? 0 : perMillion(model.output, model.unit);
    const cached = model.free ? 0 : perMillion(model.cachedInput, model.unit);
    return { model, vendor, input, output, cached, blend: blended(input, output) };
  });

  const sorted = [...rows].sort((a, b) => a.blend - b.blend);
  const cheapest = sorted[0];
  const name = cheapest.model.name;
  /* 免费模型在应用里以 free:<id> 分组，链接要按应用实际的 key 拼 */
  const linkKey = key.startsWith('free-') ? `free:${entries[0].id}` : key;
  const vendorNames = [...new Set(rows.map((row) => row.vendor?.name).filter(Boolean))];
  const context = Math.max(0, ...entries.map((model) => Number(model.contextLength) || 0));
  const category = entries.find((model) => model.category)?.category;

  let slug = key.replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  if (!slug) slug = `m-${entries[0].id.replace(/[^a-z0-9-]/gi, '-').toLowerCase()}`;
  let unique = slug;
  for (let index = 2; usedSlugs.has(unique); index += 1) unique = `${slug}-${index}`;
  usedSlugs.add(unique);
  slug = unique;

  const title = `${name} API 价格 · ${vendorNames.slice(0, 2).join(' / ')}${vendorNames.length > 2 ? ` 等 ${vendorNames.length} 家` : ''} | LLM Price Radar`;
  const descParts = [
    cheapest.input === null ? null : `输入 ${formatPrice(cheapest.input)}`,
    cheapest.output === null ? null : `输出 ${formatPrice(cheapest.output)}`,
  ].filter(Boolean);
  const description = `${name} 在国内大模型平台的 API 单价（元 / 百万 tokens）：${descParts.join('，') || '暂无公开报价'}${
    context ? `；上下文 ${context.toLocaleString('en-US')} tokens` : ''
  }。收录 ${vendorNames.length} 家平台，含官方定价来源与核对日期。`;

  const rowsHtml = sorted
    .slice(0, 12)
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.vendor?.name ?? row.model.vendorId)}</td>
        <td class="num">${row.model.free ? '免费' : formatPrice(row.input)}</td>
        <td class="num">${row.model.free ? '免费' : formatPrice(row.output)}</td>
        <td class="num">${row.cached ? formatPrice(row.cached) : '—'}</td>
        <td class="num">${row.model.updatedAt ?? '—'}</td>
        <td>${row.model.sourceUrl ? `<a href="${escapeHtml(row.model.sourceUrl)}" rel="nofollow noopener" target="_blank">来源</a>` : '—'}</td>
      </tr>`,
    )
    .join('\n');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    description,
    category: category ? CATEGORY[category] ?? category : '大模型 API',
    brand: { '@type': 'Brand', name: cheapest.vendor?.name ?? vendorNames[0] ?? '未知' },
    offers: {
      '@type': 'Offer',
      price: cheapest.input === null ? undefined : Number(cheapest.input.toFixed(4)),
      priceCurrency: 'CNY',
      availability: 'https://schema.org/InStock',
      url: `${SITE}/model/${slug}/`,
    },
  };

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${SITE}/model/${slug}/">
<meta property="og:type" content="product">
<meta property="og:title" content="${escapeHtml(name)} API 价格">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${SITE}/model/${slug}/">
<meta property="og:image" content="${SITE}/icon-512.png">
<meta name="theme-color" content="#fbf8ff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#121318" media="(prefers-color-scheme: dark)">
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
<style>
  :root { color-scheme: light dark; --fg:#1b1b21; --muted:#5a5a66; --bg:#fbf8ff; --card:#f3f0fa; --line:#dddbe6; --accent:#4a50b8; }
  @media (prefers-color-scheme: dark) { :root { --fg:#e5e3ea; --muted:#a9a7b4; --bg:#121318; --card:#1e1f25; --line:#3a3a44; --accent:#bcc2ff; } }
  * { box-sizing: border-box; }
  body { margin:0; padding:32px 20px 64px; background:var(--bg); color:var(--fg); font:16px/1.65 "HarmonyOS Sans SC","PingFang SC","Microsoft YaHei",system-ui,sans-serif; }
  main { max-width:820px; margin:0 auto; }
  a { color:var(--accent); }
  .crumb { margin:0 0 12px; font-size:13px; color:var(--muted); }
  h1 { margin:0 0 8px; font-size:28px; line-height:1.3; }
  .lede { margin:0 0 20px; color:var(--muted); font-size:14px; }
  .prices { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:12px; margin:0 0 24px; }
  .price { padding:14px 16px; border-radius:14px; background:var(--card); border:1px solid var(--line); }
  .price span { display:block; font-size:12px; color:var(--muted); }
  .price strong { font-size:22px; font-variant-numeric:tabular-nums; }
  .price small { margin-left:4px; font-size:12px; color:var(--muted); }
  table { width:100%; border-collapse:collapse; font-size:13px; background:var(--card); border:1px solid var(--line); border-radius:12px; overflow:hidden; }
  th, td { padding:9px 10px; border-bottom:1px solid var(--line); text-align:left; }
  th { font-weight:500; color:var(--muted); font-size:12px; }
  tr:last-child td { border-bottom:0; }
  td.num { text-align:right; font-variant-numeric:tabular-nums; }
  .cta { display:inline-block; margin:24px 0 12px; padding:10px 18px; border-radius:999px; background:var(--accent); color:var(--bg); text-decoration:none; font-weight:500; }
  .meta { margin:8px 0 0; font-size:12px; color:var(--muted); }
</style>
</head>
<body>
<main>
  <p class="crumb"><a href="${SITE}/">国内大模型价格速查</a> / 模型价格</p>
  <h1>${escapeHtml(name)}</h1>
  <p class="lede">${escapeHtml(vendorNames.join(' / '))}${context ? ` · 上下文 ${context.toLocaleString('en-US')} tokens` : ''}${
    category ? ` · ${CATEGORY[category] ?? category}` : ''
  }</p>
  <div class="prices">
    <div class="price"><span>最低输入价</span><strong>${cheapest.model.free ? '免费' : formatPrice(cheapest.input)}</strong><small>元 / 百万 tokens</small></div>
    <div class="price"><span>最低输出价</span><strong>${cheapest.model.free ? '免费' : formatPrice(cheapest.output)}</strong><small>元 / 百万 tokens</small></div>
    <div class="price"><span>缓存命中</span><strong>${cheapest.cached ? formatPrice(cheapest.cached) : '—'}</strong><small>元 / 百万 tokens</small></div>
  </div>
  <table>
    <thead><tr><th>平台</th><th class="num">输入</th><th class="num">输出</th><th class="num">缓存</th><th class="num">核对</th><th>来源</th></tr></thead>
    <tbody>
${rowsHtml}
    </tbody>
  </table>
  <a class="cta" href="${SITE}/#/pricing?model=${encodeURIComponent(linkKey)}">在比价总表中查看 →</a>
  <p class="meta">数据来自各平台官方定价页，最后核对 ${escapeHtml(cheapest.model.updatedAt ?? '未知')}。价格可能随官方调整变化，下单前请以官网为准。</p>
</main>
</body>
</html>`;

  const dir = path.join(DIST, 'model', slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'index.html'), html);
  urls.push({ loc: `${SITE}/model/${slug}/`, lastmod: cheapest.model.updatedAt ?? null });
}

/* 重写 sitemap，把首页与全部模型页一起提交给搜索引擎 */
const today = new Date().toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
${urls
  .map(
    (item) => `  <url>
    <loc>${item.loc}</loc>
${item.lastmod ? `    <lastmod>${item.lastmod}</lastmod>\n` : ''}    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`;
writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap);

console.log(`[model-pages] 生成 ${urls.length} 张模型落地页 · sitemap ${urls.length + 1} 条`);
