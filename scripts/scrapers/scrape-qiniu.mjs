/**
 * 抓取七牛云「AI 大模型广场」的价格数据。
 * 页面是 Next.js 服务端渲染，价格与上下文都在 __NEXT_DATA__ 的 models 里，直接解析 JSON 即可。
 *
 * 用法：node scripts/scrapers/scrape-qiniu.mjs
 * 输出：scripts/.cache/qiniu-models.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText } from '../lib/html-table.mjs';

const URL = 'https://www.qiniu.com/ai/models';
const CACHE = 'scripts/.cache/qiniu-models.json';

const html = await fetchText(URL, { timeout: 30000 });
const payload = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
if (!payload) throw new Error('七牛云模型广场未找到 __NEXT_DATA__，页面可能改版');

const data = JSON.parse(payload[1]);
const models = data.props?.pageProps?.models;
if (!Array.isArray(models) || models.length < 40) {
  throw new Error(`七牛云模型广场只解析到 ${models?.length ?? 0} 个模型，低于预期 40 个`);
}

/** 只保留构建价格需要的字段，避免缓存文件过大 */
const slim = models.map((model) => ({
  id: model.id,
  name: model.name,
  issuer: model.issuer?.name ?? '',
  features: model.features ?? [],
  private: Boolean(model.private),
  service_status: model.service_status ?? '',
  model_constraints: model.model_constraints ?? {},
  architecture: model.architecture ?? {},
  model_alias: model.model_alias ?? [],
  pricing_rules_v2: model.pricing_rules_v2 ?? [],
}));

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  CACHE,
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, models: slim }, null, 2)}\n`,
);

console.log(`[scrape] 七牛云：${slim.length} 个模型 -> ${CACHE}`);
