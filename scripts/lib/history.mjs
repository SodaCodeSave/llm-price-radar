/**
 * 价格历史序列的键、单位归一化与分档指纹计算。
 * 归一化规则与 src/lib/pricing.ts 保持一致，避免脚本和前端对同一条价格得出不同结论。
 */
import { createHash } from 'node:crypto';

const KEY_NOISE = [
  'free', 'preview', 'latest', 'beta', 'exp', 'default', 'fallback',
  'thinking', 'nonthinking', 'eco', 'economy', '正式版', '稳定版', '限时', '即将下线',
];

/** 与前端 normalizeModelKey 同规则：去路径、去修饰词、只保留字母数字 */
export function normalizeModelKey(raw) {
  let key = String(raw ?? '').toLowerCase();
  if (!key.trim()) return '';
  key = key.split('/').pop() ?? key;
  key = key.replace(/[（(\[][^）)\]]*[）)\]]/g, '-');
  key = key.replace(/[^a-z0-9]+/g, '-');
  key = key.replace(/(^|-)(?:\d{4}|\d{6}|\d{8})(?=-|$)/g, '$1');
  key = key.replace(new RegExp(`(^|-)(${KEY_NOISE.join('|')})(?=-|$)`, 'g'), '$1');
  key = key.replace(/[^a-z0-9]/g, '');
  return key.length >= 3 ? key : '';
}

/** 历史序列键：厂商 + 归一化模型名 */
export function canonicalKey(model) {
  const candidates = [model.name, String(model.modelId ?? '').split('/').pop() ?? ''];
  for (const candidate of candidates) {
    const key = normalizeModelKey(candidate);
    if (key) return key;
  }
  return `id:${model.id}`;
}

export function seriesKey(model) {
  const canonical = canonicalKey(model).replace(/^id:/, 'id-').replace(/[^a-z0-9-]/g, '-');
  return `${model.vendorId}:${canonical}`;
}

/** 统一换算到每百万 tokens；按次计费保留原口径，不与 token 价混比 */
export function toPerMillion(value, unit) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return null;
  const factor = unit === 'per_1k_tokens' ? 1000 : 1;
  const result = Number(value) * factor;
  return Math.round(result * 1e6) / 1e6;
}

/** 分档条件的稳定指纹，基础价不变但分档规则变化时单独记为事件 */
export function tiersHash(model) {
  const payload = JSON.stringify({
    tiers: model.tiers ?? [],
    unit: model.unit ?? 'per_1m_tokens',
  });
  return createHash('sha256').update(payload).digest('hex').slice(0, 12);
}

/** 把一条价格条目转成历史点 */
export function pointOf(model, date) {
  const free = model.free === true;
  const unit = model.unit === 'per_call' ? 'per_call' : 'per_1m_tokens';
  return {
    d: date,
    in: free ? 0 : toPerMillion(model.input, model.unit),
    out: free ? 0 : toPerMillion(model.output, model.unit),
    cached: free ? 0 : toPerMillion(model.cachedInput, model.unit),
    unit,
    free,
    tiers: tiersHash(model),
  };
}

/** 两个点是否构成价格变化；计量口径不同也算变化，不能混为一次调价 */
export function priceChanged(a, b) {
  if (!a) return true;
  if (a.unit !== b.unit || a.free !== b.free) return true;
  return ['in', 'out', 'cached'].some((field) => !sameNumber(a[field], b[field]));
}

function sameNumber(a, b) {
  if (a === null || a === undefined) return b === null || b === undefined;
  return b !== null && b !== undefined && Math.abs(Number(a) - Number(b)) < 1e-9;
}

/** 点是否等价，用于同日重复运行时避免写入重复点 */
export function samePoint(a, b) {
  if (!a || !b) return false;
  if (a.removed || b.removed || (a.event ?? '') !== (b.event ?? '')) return false;
  if (a.d !== b.d || a.unit !== b.unit || a.free !== b.free || a.tiers !== b.tiers) return false;
  return ['in', 'out', 'cached'].every((field) => sameNumber(a[field], b[field]));
}

/** 日期取 YYYY-MM-DD，兼容带时区的 ISO 时间 */
export function dateOf(iso, fallback = '') {
  const value = String(iso ?? '');
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : fallback;
}
