import type { AAMetric, ModelView, SortKey } from '../types';

/** 模型比较器，供条目排序与分组排序共用 */
export function compareModels(a: ModelView, b: ModelView, sort: SortKey, metrics: Map<string, AAMetric>): number {
  switch (sort) {
    case 'input':
      return (a.inputPerM ?? 0) - (b.inputPerM ?? 0);
    case 'output':
      return (a.outputPerM ?? 0) - (b.outputPerM ?? 0);
    case 'context':
      return (b.contextLength ?? 0) - (a.contextLength ?? 0);
    case 'params':
      return (b.aiMeta?.params?.totalB ?? -1) - (a.aiMeta?.params?.totalB ?? -1);
    case 'updated':
      return b.updatedAt.localeCompare(a.updatedAt);
    case 'value': {
      const av = metrics.get(a.id)?.valueIndex ?? -1;
      const bv = metrics.get(b.id)?.valueIndex ?? -1;
      if (bv !== av) return bv - av;
      return (a.blendedPerM ?? 0) - (b.blendedPerM ?? 0);
    }
    default:
      return (a.blendedPerM ?? 0) - (b.blendedPerM ?? 0);
  }
}
