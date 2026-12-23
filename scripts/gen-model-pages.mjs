/**
 * 为每款模型生成一张静态落地页，补上纯前端 hash 路由抓不到的内容：
 * - 标题 / 描述 / canonical / Open Graph
 * - WebPage 结构化数据与静态模型目录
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
const modelDirectory = [];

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
  const lastmod = rows.map((row) => row.model.updatedAt).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(String(date))).sort().at(-1) ?? null;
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
        <td class="num">${row.cached === null ? '—' : formatPrice(row.cached)}</td>
        <td class="num">${row.model.updatedAt ?? '—'}</td>
        <td>${row.model.sourceUrl ? `<a href="${escapeHtml(row.model.sourceUrl)}" rel="nofollow noopener" target="_blank">来源</a>` : '—'}</td>
      </tr>`,
    )
    .join('\n');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description,
    url: `${SITE}/model/${slug}/`,
    inLanguage: 'zh-CN',
    ...(lastmod ? { dateModified: lastmod } : {}),
    isPartOf: { '@type': 'WebSite', name: '国内大模型价格速查', url: `${SITE}/` },
  };

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${SITE}/model/${slug}/">
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(name)} API 价格">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${SITE}/model/${slug}/">
<meta property="og:image" content="${SITE}/icon-512.png">
<meta name="theme-color" content="#fbf8ff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#121318" media="(prefers-color-scheme: dark)">
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>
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
  <p class="crumb"><a href="${SITE}/">国内大模型价格速查</a> / <a href="${SITE}/models/">模型目录</a> / 模型价格</p>
  <h1>${escapeHtml(name)}</h1>
  <p class="lede">参考报价平台：${escapeHtml(cheapest.vendor?.name ?? cheapest.model.vendorId)} · ${escapeHtml(vendorNames.join(' / '))}${context ? ` · 上下文 ${context.toLocaleString('en-US')} tokens` : ''}${
    category ? ` · ${CATEGORY[category] ?? category}` : ''
  }</p>
  <div class="prices">
    <div class="price"><span>参考输入价</span><strong>${cheapest.model.free ? '免费' : formatPrice(cheapest.input)}</strong><small>元 / 百万 tokens</small></div>
    <div class="price"><span>参考输出价</span><strong>${cheapest.model.free ? '免费' : formatPrice(cheapest.output)}</strong><small>元 / 百万 tokens</small></div>
    <div class="price"><span>缓存命中</span><strong>${cheapest.cached === null ? '—' : formatPrice(cheapest.cached)}</strong><small>元 / 百万 tokens</small></div>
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
  urls.push({ loc: `${SITE}/model/${slug}/`, lastmod });
  modelDirectory.push({ slug, name, category: CATEGORY[category] ?? category ?? '其他', vendors: vendorNames, lastmod });
}

/* 可访问的静态目录：供读者直接查阅，也让爬虫通过普通链接发现所有模型。 */
const directoryUrl = `${SITE}/models/`;
const generatedDate = String(dataset.generatedAt ?? '').slice(0, 10);
const validDate = /^\d{4}-\d{2}-\d{2}$/.test(generatedDate);
const orderedModels = [...modelDirectory].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN') || a.slug.localeCompare(b.slug));
const grouped = new Map();
for (const item of orderedModels) {
  const group = grouped.get(item.category) ?? [];
  group.push(item);
  grouped.set(item.category, group);
}
const sections = [...grouped.entries()].map(([category, models]) =>
  `<section><h2>${escapeHtml(category)}（${models.length}）</h2><ul>${models.map(item =>
    `<li><a href="../model/${item.slug}/">${escapeHtml(item.name)} API 价格</a> <span>${escapeHtml(item.vendors.slice(0, 3).join(' / '))}${item.vendors.length > 3 ? ` 等 ${item.vendors.length} 家` : ''}</span></li>`
  ).join('\n')}</ul></section>`
).join('\n');
const directory = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>模型 API 价格目录 | 国内大模型价格速查</title>
<meta name="description" content="国内大模型价格速查的模型 API 价格目录，按类型浏览 ${modelDirectory.length} 个模型价格页面及官方定价来源。">
<link rel="canonical" href="${directoryUrl}">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<style>
:root{color-scheme:light dark;--bg:#fbf8ff;--fg:#1b1b21;--muted:#5a5a66;--card:#f3f0fa;--accent:#4a50b8}
@media(prefers-color-scheme:dark){:root{--bg:#121318;--fg:#e5e3ea;--muted:#a9a7b4;--card:#1e1f25;--accent:#bcc2ff}}
body{background:var(--bg);color:var(--fg);font:16px/1.65 system-ui,sans-serif;margin:0;padding:24px}
main{max-width:900px;margin:auto}a{color:var(--accent)}section{background:var(--card);padding:18px 24px;margin:16px 0;border-radius:16px}h1{font-size:28px}h2{font-size:20px;margin-top:0}li{margin:8px 0;overflow-wrap:anywhere}li span{color:var(--muted);font-size:.85em}p{color:var(--muted)}
</style>
</head>
<body><main><p><a href="../">返回国内大模型价格速查</a></p>
<h1>大模型 API 价格目录</h1>
<p>涵盖 ${vendorMap.size} 家平台、${dataset.models.length} 条价格数据，按模型类型查看输入、输出、缓存价格及官方来源。${validDate ? `数据更新于 ${generatedDate}。` : ''}</p>
${sections}
</main></body></html>`;
mkdirSync(path.join(DIST, 'models'), { recursive: true });
writeFileSync(path.join(DIST, 'models', 'index.html'), directory);

/* 首屏预渲染：JS 尚未加载或被禁用时，用户也能看到真实内容和静态目录。 */
const featured = modelDirectory.slice(0, 12).map(item =>
  `<li><a href="./model/${item.slug}/">${escapeHtml(item.name)} API 价格</a></li>`
).join('\n');
const fallback = `<!-- seo-fallback:start --><main class="seo-fallback">
<h1>国内大模型价格速查 · API 价格对比</h1>
<p>收录 DeepSeek、千问、智谱、Kimi 等模型，比较输入、输出及缓存 Token 单价、上下文长度、平台报价和官方数据来源。</p>
<p>${vendorMap.size} 家平台 · ${dataset.models.length} 条价格数据 · ${modelDirectory.length} 款模型价格页${validDate ? ` · 数据更新于 ${generatedDate}` : ''}</p>
<p><a href="./models/">浏览全部模型价格目录</a></p>
<h2>部分模型价格页</h2><ul>${featured}</ul>
<p>交互页面加载完成后可筛选、排序、横向比较，还能浏览 AA 排行榜和订阅套餐。</p>
</main><!-- seo-fallback:end -->`;
const indexPath = path.join(DIST, 'index.html');
let indexHtml = readFileSync(indexPath, 'utf8');
const existing = /<!-- seo-fallback:start -->[\s\S]*?<!-- seo-fallback:end -->/;
const emptyRoot = /<div id="root">\s*<\/div>/;
if (existing.test(indexHtml)) indexHtml = indexHtml.replace(existing, fallback);
else if (emptyRoot.test(indexHtml)) indexHtml = indexHtml.replace(emptyRoot, `<div id="root">${fallback}</div>`);
else throw new Error('[model-pages] 未找到首页根节点，不能生成预渲染内容');
writeFileSync(indexPath, indexHtml);

/* 重写 sitemap，使用数据更新时间而非部署时间。 */
const roots = [{ loc: `${SITE}/`, lastmod: validDate ? generatedDate : null }, { loc: directoryUrl, lastmod: validDate ? generatedDate : null }];
const allUrls = [...roots, ...urls];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allUrls.map(item => `  <url>
    <loc>${escapeHtml(item.loc)}</loc>
${item.lastmod ? `    <lastmod>${escapeHtml(item.lastmod)}</lastmod>\n` : ''}  </url>`).join('\n')}
</urlset>
`;
writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap);
console.log(`[model-pages] 生成 ${urls.length} 张模型落地页、1 张目录及首页预渲染 · sitemap ${allUrls.length} 条`);
