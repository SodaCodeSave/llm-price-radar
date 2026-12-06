/**
 * 抓取 OpenRouter 官方模型列表与按量价格。
 * 用法：node scripts/scrapers/scrape-openrouter.mjs
 * 输出：scripts/.cache/openrouter-models.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText } from '../lib/html-table.mjs';

const URL = 'https://openrouter.ai/api/v1/models';
const CACHE = 'scripts/.cache/openrouter-models.json';
const MIN_MODELS = 200;

const payload = JSON.parse(await fetchText(URL, { timeout: 30000 }));
const data = Array.isArray(payload.data) ? payload.data : [];
if (data.length < MIN_MODELS) {
  throw new Error(`OpenRouter 只返回 ${data.length} 个模型，低于预期 ${MIN_MODELS} 个`);
}

const today = Date.now() / 1000;
const slim = data
  .filter((model) => !model.expiration_date || Date.parse(model.expiration_date) / 1000 > today)
  .map((model) => ({
    id: model.id,
    name: model.name,
    description: model.description ?? '',
    context_length: Number(model.context_length) || null,
    is_open_weight: Boolean(model.is_open_weight),
    architecture: model.architecture ?? {},
    pricing: {
      prompt: model.pricing?.prompt ?? '0',
      completion: model.pricing?.completion ?? '0',
      input_cache_read: model.pricing?.input_cache_read ?? null,
    },
    top_provider: model.top_provider ?? {},
    supported_parameters: model.supported_parameters ?? [],
  }));

if (slim.length < MIN_MODELS) {
  throw new Error(`OpenRouter 过滤到期模型后只剩 ${slim.length} 个，低于预期 ${MIN_MODELS} 个`);
}

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  CACHE,
  `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, models: slim }, null, 2)}\n`,
);

console.log(`[scrape] OpenRouter：${slim.length} 个模型 -> ${CACHE}`);
