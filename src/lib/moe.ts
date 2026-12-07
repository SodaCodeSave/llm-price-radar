/**
 * AI 娘看板娘映射。
 *
 * 立绘由「蓝色大肥鱼」提供（https://蓝色大肥鱼.com/characters），
 * 卡片上只在悬停时按需引用对应立绘，不预加载。
 */

/** 立绘来源站点 */
export const MOE_SOURCE = 'https://xn--pssy23gqgbz2d718b.com/characters';

const PORTRAIT_BASE = 'https://img.xn--pssy23gqgbz2d718b.com/assets/portraits';

export interface Character {
  /** 站点角色页的 slug，同时是立绘文件名 */
  slug: string;
  /** 角色名 */
  name: string;
}

/** 角色表：与角色页一一对应 */
const CHARACTERS: Character[] = [
  { slug: 'deepseek', name: 'DeepSeek娘' },
  { slug: 'qwen', name: '通义千问娘' },
  { slug: 'glm', name: 'GLM娘' },
  { slug: 'kimi', name: 'Kimi娘' },
  { slug: 'doubao', name: '豆包娘' },
  { slug: 'hunyuan', name: '混元HY娘' },
  { slug: 'minimax', name: 'MiniMax娘' },
  { slug: 'stepfun', name: 'Stepfun娘' },
  { slug: 'mimo', name: 'MiMo娘' },
  { slug: 'claude', name: 'Claude娘' },
  { slug: 'gpt', name: 'GPT娘' },
  { slug: 'gemini', name: 'Gemini娘' },
  { slug: 'grok', name: 'Grok娘' },
  { slug: 'llama', name: 'Llama娘' },
  { slug: 'mistral', name: 'Mistral娘' },
  { slug: 'perplexity', name: 'Perplexity娘' },
  { slug: 'rwkv', name: 'RWKV娘' },
];

const BY_SLUG = new Map(CHARACTERS.map((item) => [item.slug, item]));

/** 模型名 → 角色，按顺序命中第一条；先精确后宽泛 */
const MODEL_RULES: [RegExp, string][] = [
  [/deepseek/i, 'deepseek'],
  [/qwen|qwq|通义|千问/i, 'qwen'],
  [/(^|[^a-z])glm|chatglm|智谱|清言/i, 'glm'],
  [/kimi|moonshot|月之暗面/i, 'kimi'],
  [/doubao|seed|豆包/i, 'doubao'],
  [/hunyuan|混元|元宝/i, 'hunyuan'],
  [/minimax|海螺/i, 'minimax'],
  [/stepfun|step-?\d|阶跃/i, 'stepfun'],
  [/mimo|小米/i, 'mimo'],
  [/claude|anthropic/i, 'claude'],
  [/gpt|chatgpt|openai|o[134]/i, 'gpt'],
  [/gemini|双子/i, 'gemini'],
  [/grok/i, 'grok'],
  [/llama/i, 'llama'],
  [/mistral|mixtral/i, 'mistral'],
  [/perplexity|sonar/i, 'perplexity'],
  [/rwkv/i, 'rwkv'],
];

/** 模型名没命中时按平台兜底 */
const VENDOR_RULES: Record<string, string> = {
  deepseek: 'deepseek',
  aliyun: 'qwen',
  zhipu: 'glm',
  kimi: 'kimi',
  doubao: 'doubao',
  hunyuan: 'hunyuan',
  minimax: 'minimax',
  stepfun: 'stepfun',
  mimo: 'mimo',
  /** 腾讯云 MaaS 聚合平台，沿用混元角色 */
  tokenhub: 'hunyuan',
};

export function portraitUrl(slug: string): string {
  return `${PORTRAIT_BASE}/${slug}.webp`;
}

/**
 * 找一个模型对应的看板娘。
 * 先按模型名匹配（跨平台同款模型会得到同一个角色），再退回平台映射。
 */
export function moeOf(text: string, vendorId?: string): Character | null {
  for (const [pattern, slug] of MODEL_RULES) {
    if (pattern.test(text)) {
      const hit = BY_SLUG.get(slug);
      if (hit) return hit;
    }
  }
  if (vendorId && VENDOR_RULES[vendorId]) {
    return BY_SLUG.get(VENDOR_RULES[vendorId]) ?? null;
  }
  return null;
}
