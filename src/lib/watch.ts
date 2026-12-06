import { canonicalKey } from './pricing';
import { MAX_WATCH } from './storage';
import type { ModelGroup, ModelView } from '../types';

/** 关注键用同款归一化名，合并开关切换后仍然对得上 */
export function watchKeyOf(view: ModelView): string {
  return canonicalKey(view);
}

export function isWatched(watch: string[], group: ModelGroup): boolean {
  return watch.includes(group.key) || group.entries.some((entry) => watch.includes(watchKeyOf(entry)));
}

/** 新增或移除关注，超过上限时不新增 */
export function toggleWatch(watch: string[], group: ModelGroup): string[] {
  const keys = group.entries.map(watchKeyOf);
  const allWatched = keys.every((key) => watch.includes(key));
  if (allWatched) return watch.filter((key) => !keys.includes(key) && key !== group.key);
  const next = [...new Set([...watch.filter((key) => key !== group.key), ...keys])];
  return next.length <= MAX_WATCH ? next : watch;
}
