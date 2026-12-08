/**
 * 抓取 DeepInfra 官方公开模型列表与按量价格。
 * 用法：node scripts/scrapers/scrape-deepinfra.mjs
 * 输出：scripts/.cache/deepinfra-models.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText } from '../lib/html-table.mjs';

const URL = 'https://api.deepinfra.com/models/list';
const CACHE = 'scripts/.cache/deepinfra-models.json';
const MIN_MODELS = 50;

const payload = JSON.parse(await fetchText(URL, { timeout: 30000 }));
const list = Array.isArray(payload) ? payload : [];

const models = list
  .filter((model) => {
    const price = model.pricing ?? {};
    return (
      model.type === 'text-generation' &&
      !model.deprecated &&
      !model.private &&
      price.type === 'tokens' &&
      Number.isFinite(Number(price.cents_per_input_token)) &&
      Number.isFinite(Number(price.cents_per_output_token))
    );
  })
  .map((model) => {
    const price = model.pricing;
    const [provider, ...rest] = String(model.model_name).split('/');
    return {
      id: String(model.model_name).replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase(),
      name: rest.join('/') || provider,
      modelId: model.model_name,
      provider,
      input: Number(price.cents_per_input_token) * 10_000,
      output: Number(price.cents_per_output_token) * 10_000,
      cachedRatio: Number(price.rate_per_input_token_cached) || null,
      discount: price.discount ?? null,
      discountEndsAt: price.discount_ends_at ?? null,
      contextLength: Number(model.max_tokens) || null,
      tags: Array.isArray(model.tags) ? model.tags : [],
    };
  });

if (models.length < MIN_MODELS) {
  throw new Error(`DeepInfra 只返回 ${models.length} 个可计价模型，低于预期 ${MIN_MODELS} 个`);
}

const ids = new Set(models.map((model) => model.id));
if (ids.size !== models.length) throw new Error('DeepInfra 模型 ID 存在冲突');

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(CACHE, `${JSON.stringify({ fetchedAt: new Date().toISOString(), sourceUrl: URL, models }, null, 2)}\n`);
console.log(`[scrape] DeepInfra：${models.length} 个模型 -> ${CACHE}`);
