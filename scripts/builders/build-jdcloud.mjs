/**
 * 把京东云抓取结果解析成标准模型条目，并合并进 src/data/pricing.json。
 * 官方按元/千 token 公示，统一折算为元/百万 tokens；长度分档以低档为基准。
 *
 * 用法：node scripts/builders/build-jdcloud.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { mergeVendorModels, writeJsonIfChanged } from '../lib/idempotent.mjs';

const CACHE = process.env.JD_ROWS ?? 'scripts/.cache/jd-rows.json';
const TARGET = process.env.PRICING_TARGET ?? 'src/data/pricing.json';
const VENDOR_ID = 'jdcloud';
const SOURCE_URL = 'https://docs.jdcloud.com/cn/jdaip/maas-billing-rules';
const SCALE = 1000;
const round = (value) => (Number.isFinite(value) ? Number(value.toFixed(4)) : null);

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const clean = (text) =>
  String(text ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** 取「标签：数值」序列，按出现顺序返回；支持 0.0042 这类千 token 价 */
function amounts(text) {
  return [...String(text).matchAll(/([0-9]+(?:\.[0-9]+)?)/g)].map((m) => round(Number(m[1]) * SCALE));
}

/** 按「标签：数值」提取，跳过标签里的数字（如 512k），只取冒号后的价格 */
function labeled(text, label) {
  const re = new RegExp(`${label}[^：:]*[：:]\\s*([0-9.]+)`, 'g');
  const out = [];
  let m;
  while ((m = re.exec(String(text))) !== null) out.push(round(Number(m[1]) * SCALE));
  return out;
}

/** 把长度分档解析成基准与 tier；无分档时取首个数字 */
function splitTiers(inputText, outputText) {
  const cachePrices = labeled(inputText, '缓存命中');
  const cached = cachePrices[0] ?? null;

  const normalIn = /输入小于|输入大于|标准输入/.test(inputText)
    ? labeled(inputText, '输入(?:小于|大于)?[^：:]*')
    : amounts(inputText.replace(/缓存命中[^：:]*[：:]\s*[0-9.]+/g, ''));
  const normalOut = /输入小于|输入大于|标准输入/.test(outputText)
    ? labeled(outputText, '输入(?:小于|大于)?[^：:]*')
    : amounts(outputText);

  if (!normalIn.length || !normalOut.length) return null;
  const base = { input: normalIn[0], output: normalOut[0], cachedInput: cached, tiers: [] };

  const threshold = inputText.match(/输入大于\s*([0-9]+)\s*([kKmM])/);
  if (normalIn.length > 1 && threshold) {
    const unit = /m/i.test(threshold[2]) ? 'M' : 'K';
    base.tiers.push({
      condition: `输入长度 > ${threshold[1]}${unit}`,
      input: normalIn[1],
      cachedInput: cachePrices[1] ?? null,
      output: normalOut[1] ?? normalOut[0],
      unit: 'per_1m_tokens',
    });
  }
  return base;
}

function originOf(name) {
  if (/deepseek/i.test(name)) return { originVendor: 'DeepSeek', iconBrand: 'DeepSeek' };
  if (/^glm|^jd\//i.test(name)) return { originVendor: '智谱', iconBrand: 'Zhipu' };
  if (/kimi/i.test(name)) return { originVendor: 'Kimi', iconBrand: 'Kimi' };
  if (/minimax/i.test(name)) return { originVendor: 'MiniMax', iconBrand: 'Minimax' };
  if (/qwen/i.test(name)) return { originVendor: '千问', iconBrand: 'Qwen' };
  if (/doubao/i.test(name)) return { originVendor: '豆包', iconBrand: 'Doubao' };
  if (/joyai/i.test(name)) return { originVendor: '京东云', iconBrand: undefined };
  if (/ernie/i.test(name)) return { originVendor: '文心', iconBrand: 'Wenxin' };
  return {};
}

if (!existsSync(CACHE)) {
  console.warn('[build] 没有新的抓取结果，跳过本次写入，沿用现有数据');
  process.exit(0);
}

const cache = JSON.parse(readFileSync(CACHE, 'utf8'));
const dataset = JSON.parse(readFileSync(TARGET, 'utf8'));

const models = [];
const skipped = [];
for (const row of cache.rows ?? []) {
  const name = clean(row.model);
  const inputText = clean(row.input);
  const outputText = clean(row.output);

  // 按小时 / 按字符 / 无输出价的模型不进 token 价格表
  if (/元\/小时|元\/千字符|元\/万字符/.test(inputText) || outputText === '-') {
    skipped.push(name);
    continue;
  }

  const parsed = splitTiers(inputText, outputText);
  if (!parsed) continue;

  const origin = originOf(name);
  models.push({
    id: `jd-${slug(name)}`,
    vendorId: VENDOR_ID,
    name,
    modelId: name,
    ...origin,
    category: 'chat',
    input: parsed.input,
    cachedInput: parsed.cachedInput,
    output: parsed.output,
    unit: 'per_1m_tokens',
    tags: name.includes('/') ? ['第三方供给'] : undefined,
    note: '官方按元/千 token 公示，此处折算为元/百万 tokens。',
    sourceUrl: SOURCE_URL,
    ...(parsed.tiers.length ? { tiers: parsed.tiers } : {}),
  });
}

if (models.length < 10) {
  console.warn(`::warning title=京东云抓取异常::仅解析到 ${models.length} 个模型，低于预期 10 个，本次跳过，沿用旧数据`);
  process.exit(0);
}

mergeVendorModels(dataset, VENDOR_ID, models, 'jdcloud');
writeJsonIfChanged(TARGET, dataset, 'jdcloud');

console.log(`[build] JoyBuilder ${models.length} 个模型 -> ${TARGET}（总计 ${dataset.models.length} 条）`);
console.log(`[build] 跳过按次计费 ${skipped.length} 个：${skipped.join('、')}`);
for (const m of models.filter((m) => m.tiers?.length || m.cachedInput !== undefined)) {
  console.log(`   ${m.name} | 输入 ${m.input} 缓存 ${m.cachedInput ?? '—'} 输出 ${m.output} | ${m.tiers?.length ?? 0} 档`);
}
