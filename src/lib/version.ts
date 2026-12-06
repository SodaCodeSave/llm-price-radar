import type { ModelView } from '../types';

/** 模型名中的版本号与产品线 */
export interface ModelVersion {
  /** 归一化版本号：4.1 → 4.1，5 → 5 */
  version: number;
  /** 去掉版本、日期、参数规模与档位词后的产品线标识 */
  family: string;
}

/** 日期快照后缀：250414 / 20260601 / 2026-07-15 */
const DATE_PATTERN = /(?:^|[-_ ])(?:20\d{6}|\d{6}|20\d{2}[-_]\d{1,2}[-_]\d{1,2})(?=[-_ ]|$)/g;
/** 参数规模与上下文后缀：70B / 13b / 128K */
const SIZE_PATTERN = /\d+(?:\.\d+)?[bBmMkK](?![a-zA-Z])/g;
/** 单独出现的年份 */
const YEAR_PATTERN = /(?:^|[-_ ])(?:19|20)\d{2}(?=[-_ ]|$)/g;
/** 版本号 */
const VERSION_PATTERN = /(\d+(?:\.\d+)?)/;
/** 同一产品线下的档位词，不参与产品线判定 */
const ROLE_WORDS = new Set([
  'highspeed',
  'instruct',
  'thinking',
  'preview',
  'turbo',
  'flashx',
  'flash',
  'think',
  'coder',
  'vision',
  'code',
  'pro',
  'max',
  'mini',
  'lite',
  'plus',
  'ultra',
  'fast',
  'air',
  'chat',
  'exp',
  'beta',
  'latest',
  'general',
  'v',
]);

/** 去掉日期、年份与参数规模，避免把 128K、250414 当成版本号 */
function stripNoise(raw: string): string {
  return raw
    .replace(DATE_PATTERN, ' ')
    .replace(YEAR_PATTERN, ' ')
    .replace(SIZE_PATTERN, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 解析模型名的版本号与产品线，识别不出时返回 null */
export function modelVersion(name: string): ModelVersion | null {
  const cleaned = stripNoise(name);
  const match = cleaned.match(VERSION_PATTERN);
  if (!match || match.index === undefined) return null;
  const version = Number(match[1]);
  if (!Number.isFinite(version) || version <= 0) return null;
  const tokens = `${cleaned.slice(0, match.index)} ${cleaned.slice(match.index + match[1].length)}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .filter((token) => !ROLE_WORDS.has(token));
  const family = tokens.join('');
  return family ? { version: Math.round(version * 1000) / 1000, family } : null;
}

/** 版本号降到一位小数比较，4.10 与 4.1 视为同一版 */
function versionKey(version: number): number {
  return Math.round(version * 10) / 10;
}

/**
 * 找出过时版本的条目。
 * 同一产品线内按版本号去重排序，只保留最高与次高两档，
 * 低于次高档的视为旧版本（如 GLM 5.4 / 5.3 保留，5.2、5.1 淘汰）。
 */
export function staleModelIds(views: ModelView[]): Set<string> {
  const families = new Map<string, Map<number, string[]>>();
  for (const view of views) {
    const info = modelVersion(view.name);
    if (!info) continue;
    const key = versionKey(info.version);
    const versions = families.get(info.family) ?? new Map<number, string[]>();
    const ids = versions.get(key) ?? [];
    ids.push(view.id);
    versions.set(key, ids);
    families.set(info.family, versions);
  }

  const stale = new Set<string>();
  for (const versions of families.values()) {
    if (versions.size < 2) continue;
    const sorted = [...versions.keys()].sort((a, b) => b - a);
    const floor = sorted[1];
    for (const [version, ids] of versions) {
      if (version >= floor) continue;
      ids.forEach((id) => stale.add(id));
    }
  }
  return stale;
}
