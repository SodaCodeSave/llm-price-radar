/**
 * 抓取讯飞星辰 MaaS 平台的模型推理定价。
 * 官网模型广场是客户端渲染，但模型列表接口直接返回每个模型的推理单价，纯 JSON 即可。
 *
 * 用法：node scripts/scrapers/scrape-xfyun.mjs
 * 输出：scripts/.cache/xfyun-models.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText } from '../lib/html-table.mjs';

const URL = 'https://maas.xfyun.cn/api/v1/gpt-finetune/model/base/list-v2?current=1&size=100';

const json = JSON.parse(await fetchText(URL, { headers: { accept: 'application/json' } }));
const rows = json?.data?.rows ?? [];
if (rows.length < 10) throw new Error(`讯飞星辰接口只返回 ${rows.length} 个模型，低于预期 10 个`);

const models = rows.map((row) => ({
  name: row.name,
  modelId: row.modelId ?? row.pretrainedModel ?? row.name,
  showPrice: row.price?.inferencePrice?.showPrice === true,
  price: row.price?.inferencePrice ?? null,
}));
const priced = models.filter((model) => model.showPrice);
if (!priced.length) throw new Error('讯飞星辰接口未返回任何可见价格的模型');

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  'scripts/.cache/xfyun-models.json',
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, models }, null, 2)}\n`,
);

console.log(`[scrape] 讯飞星辰：${models.length} 个模型中 ${priced.length} 个可见价格 -> scripts/.cache/xfyun-models.json`);
