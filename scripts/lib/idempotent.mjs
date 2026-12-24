/**
 * 数据文件写入与比对工具。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONFIG_PATH = process.env.AI_META_CONFIG ?? path.join(ROOT, 'scripts/ai-meta.config.json');
const EMPTY = new Set();
const VOLATILE = new Set(['generatedAt', 'updatedAt', 'fetchedAt', 'searchedAt', 'syncedAt', 'aiMeta']);

function taxonomy() {
  try {
    return JSON.parse(readFileSync(CONFIG_PATH, 'utf8')).taxonomy ?? {};
  } catch {
    return {};
  }
}

/** 按元数据推导的标签集合 */
export function derivedTags(aiMeta, contextLength) {
  const labels = taxonomy().tagLabels ?? {};
  const tags = [];
  if (aiMeta?.tier?.value && labels[aiMeta.tier.value]) tags.push(labels[aiMeta.tier.value]);
  for (const key of aiMeta?.strengths?.values ?? []) if (labels[key]) tags.push(labels[key]);
  for (const key of aiMeta?.capabilities?.values ?? []) if (labels[key]) tags.push(labels[key]);
  if ((aiMeta?.capabilities?.values ?? []).includes('reasoning') || aiMeta?.reasoning?.supported === true) {
    tags.push('深度思考');
  }
  if (Number(contextLength) >= (taxonomy().longContextThreshold ?? Infinity)) tags.push('长上下文');
  return new Set(tags);
}

function canonical(value, ignoreTags) {
  if (Array.isArray(value)) return value.map((item) => canonical(item, ignoreTags));
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) {
      if (VOLATILE.has(key)) continue;
      const item = canonical(value[key], ignoreTags);
      if (key === 'tags' && Array.isArray(item)) {
        const kept = item.filter((tag) => !ignoreTags.has(tag));
        if (kept.length) out[key] = kept;
      } else out[key] = item;
    }
    return out;
  }
  return value;
}

/** 生成忽略时间戳与指定标签的稳定签名 */
export function signature(value, ignoreTags = EMPTY) {
  return JSON.stringify(canonical(value, ignoreTags));
}

/** 内容一致时保留原文件不动 */
export function writeJsonIfChanged(file, value, label = 'write') {
  const before = existsSync(file) ? readFileSync(file, 'utf8') : null;
  const eol = before?.includes('\r\n') ? '\r\n' : '\n';
  const text = `${JSON.stringify(value, null, 2).replace(/\n/g, eol)}${eol}`;
  if (before === text) {
    console.log(`[${label}] 数据未变，跳过写入 ${file}`);
    return false;
  }
  writeFileSync(file, text);
  return true;
}

/**
 * 按厂商合并模型：未变模型沿用原对象，变化模型更新时间；有变化才更新数据集时间。
 */
export function mergeVendorModels(dataset, vendorId, models, label = 'build') {
  // Reject an ambiguous provider refresh before mutating the existing dataset.
  const ids = new Set(dataset.models.filter(m => m.vendorId !== vendorId).map(m => m.id));
  for (const model of models) {
    if (ids.has(model.id)) throw new Error(`[${label}] 重复模型 ID：${model.id}，保留该平台上次数据`);
    ids.add(model.id);
  }
  const oldById = new Map(dataset.models.filter((m) => m.vendorId === vendorId).map((m) => [m.id, m]));
  const today = new Date().toISOString().slice(0, 10);
  let reused = 0;
  const prepared = models.map((model) => {
    const old = oldById.get(model.id);
    if (!old) return { ...model, updatedAt: today };
    const ignoreTags = derivedTags(old.aiMeta, old.contextLength);
    if (signature(old, ignoreTags) === signature(model, ignoreTags)) {
      reused += 1;
      return old;
    }
    const next = { ...model, updatedAt: today };
    if (old?.aiMeta) {
      next.aiMeta = old.aiMeta;
      next.tags = [...new Set([...(next.tags ?? []), ...derivedTags(old.aiMeta, next.contextLength)])];
    }
    return next;
  });

  const knownIds = new Set(oldById.keys());
  const preparedById = new Map(prepared.map((m) => [m.id, m]));
  const nextModels = [];
  for (const model of dataset.models) {
    if (model.vendorId !== vendorId) nextModels.push(model);
    else if (preparedById.has(model.id)) nextModels.push(preparedById.get(model.id));
  }
  for (const model of prepared) if (!knownIds.has(model.id)) nextModels.push(model);

  const changed = signature(nextModels) !== signature(dataset.models);
  if (changed) dataset.generatedAt = new Date().toISOString();
  dataset.models = nextModels;
  console.log(`[${label}] 沿用未变模型 ${reused} 条，新增或更新 ${models.length - reused} 条`);
  return changed;
}
