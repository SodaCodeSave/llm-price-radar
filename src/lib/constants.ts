import type { DisplayUnit, ModelCategory } from '../types';

/** 对比清单上限，桌面端横向对比表按此宽度设计 */
export const MAX_COMPARE = 6;

/** 套餐页同时勾选的档位上限 */
export const MAX_PLAN_SELECTION = 4;

/** 列表视图的分类短标签 */
export const CATEGORY_LABEL: Record<ModelCategory, string> = {
  chat: '对话',
  reasoning: '推理',
  code: '代码',
  vision: '视觉',
  multimodal: '多模态',
  embedding: '向量',
};

/** 详情面板的分类完整标签，比列表多一层说明 */
export const CATEGORY_LABEL_DETAIL: Record<ModelCategory, string> = {
  chat: '通用对话',
  reasoning: '深度推理',
  code: '代码生成',
  vision: '视觉理解',
  multimodal: '多模态',
  embedding: '向量',
};

/** 侧栏类型筛选的选项，all 表示不限制 */
export const CATEGORY_OPTIONS: { value: ModelCategory | 'all'; label: string }[] = [
  { value: 'all', label: '全部类型' },
  { value: 'chat', label: '对话' },
  { value: 'reasoning', label: '推理' },
  { value: 'multimodal', label: '多模态' },
  { value: 'code', label: '代码' },
  { value: 'vision', label: '视觉' },
];

/** 展示单位对应的短标签 */
export function unitShort(unit: DisplayUnit): string {
  return UNIT_SHORT[unit];
}

export const UNIT_SHORT: Record<DisplayUnit, string> = {
  per_1m_tokens: '元/M',
  per_1k_tokens: '元/K',
};

/** 去掉大小写与标点后的名称，用于判断展示名与 model id 是否重复 */
export function compactName(value: string | null | undefined): string {
  return (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}
