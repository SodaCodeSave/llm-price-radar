import type { ModelView } from '../types';

/** 厂家别名归一化 */
const ORIGIN_ALIASES: Record<string, string> = {
  qwen: '千问',
  千问: '千问',
  智谱: '智谱',
  glm: '智谱',
  deepseek: 'DeepSeek',
  kimi: 'Kimi',
  月之暗面: 'Kimi',
  腾讯混元: '腾讯混元',
  hunyuan: '腾讯混元',
  minimax: 'MiniMax',
  百度: '百度',
  文心: '百度',
  字节跳动: '字节跳动',
  豆包: '字节跳动',
  阶跃星辰: '阶跃星辰',
  智源研究院: '智源研究院',
  京东云: '京东云',
  蚂蚁百灵: '蚂蚁百灵',
  '天翼 ai': '天翼 AI',
  美团: '美团',
  讯飞星火: '讯飞星火',
  iflytek: '讯飞星火',
};

/** 官方直营平台缺省厂家，按平台归属推断 */
const VENDOR_ORIGIN: Record<string, string> = {
  deepseek: 'DeepSeek',
  aliyun: '千问',
  zhipu: '智谱',
  kimi: 'Kimi',
  minimax: 'MiniMax',
  hunyuan: '腾讯混元',
  doubao: '字节跳动',
  baidu: '百度',
  stepfun: '阶跃星辰',
  xfyun: '讯飞星火',
};

/** 取条目所属厂家 */
export function originOf(view: ModelView): string {
  const raw = view.originVendor?.trim();
  if (raw) {
    const key = raw.toLowerCase();
    return ORIGIN_ALIASES[key] ?? raw;
  }
  return VENDOR_ORIGIN[view.vendorId] ?? '未标注';
}

/** 模型名识别系列，顺序即优先级 */
const FAMILY_RULES: { label: string; pattern: RegExp }[] = [
  { label: 'DeepSeek', pattern: /deepseek|深度求索/i },
  { label: '千问', pattern: /qwen|qwq|通义|千问/i },
  { label: '智谱', pattern: /chatglm|glm|zhipu|智谱/i },
  { label: 'Kimi', pattern: /kimi|moonshot|月之暗面/i },
  { label: 'MiniMax', pattern: /minimax|abab|hailuo|海螺/i },
  { label: '腾讯混元', pattern: /hunyuan|混元|tencent[\s-]?hy|(^|[^a-z])hy[-\s]?(mt[-\s]?)?\d/i },
  { label: '豆包', pattern: /doubao|豆包|seed[-\s]/i },
  { label: '百度', pattern: /ernie|wenxin|文心|qianfan|paddleocr|百度/i },
  { label: '讯飞星火', pattern: /spark|xfyun|讯飞|星火/i },
  { label: '阶跃星辰', pattern: /step[-\s]?\d|stepfun|stepaudio|阶跃/i },
  { label: '智源研究院', pattern: /baai|智源|aquila|bge[-_]|flagembedding/i },
  { label: '百川智能', pattern: /baichuan|百川/i },
  { label: '蚂蚁百灵', pattern: /(^|[^a-z])ling([^a-z]|$)|百灵|inclusion/i },
  { label: '美团', pattern: /longcat|龙猫/i },
  { label: '零一万物', pattern: /(^|[^a-z0-9])yi[-.\s]|零一万物|01\.ai/i },
  { label: 'InternLM', pattern: /internlm|书生/i },
  { label: 'Meta', pattern: /llama|meta[-/]/i },
  { label: 'Mistral', pattern: /mistral|mixtral|devstral/i },
  { label: 'Google', pattern: /gemma|gemini/i },
  { label: 'OpenAI', pattern: /gpt|openai|(^|[^a-z])o[13](-|$)/i },
  { label: '小米', pattern: /mimo|小米/i },
  { label: '商汤', pattern: /sensenova|sensechat|商汤|日日新/i },
  { label: '京东云', pattern: /joyai|jdcloud|京东/i },
  { label: '华为云', pattern: /pangu|华为/i },
  { label: '天翼 AI', pattern: /xing\d|天翼|中国电信/i },
];

/** 按模型名、模型 ID 与别名识别系列，识别不出时返回兜底厂家 */
export function familyOf(view: ModelView): string {
  const text = [view.name, view.modelId, ...(view.aliases ?? [])].join(' ');
  for (const rule of FAMILY_RULES) {
    if (rule.pattern.test(text)) return rule.label;
  }
  return originOf(view);
}

/** 统计每个系列的在售条目数，按条数降序 */
export function familyStatsOf(views: ModelView[]): {
  familyStats: [string, number][];
  familyMap: Map<string, string>;
} {
  const counts = new Map<string, number>();
  const map = new Map<string, string>();
  for (const view of views) {
    const family = familyOf(view);
    map.set(view.id, family);
    counts.set(family, (counts.get(family) ?? 0) + 1);
  }
  return {
    familyStats: [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN')),
    familyMap: map,
  };
}
