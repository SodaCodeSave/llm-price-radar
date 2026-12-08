import type { ComponentType } from 'react';

import Anthropic from '@lobehub/icons/es/Anthropic/components/Mono';
import Alibaba from '@lobehub/icons/es/Alibaba/components/Color';
import BAAI from '@lobehub/icons/es/BAAI/components/Mono';
import Baidu from '@lobehub/icons/es/Baidu/components/Color';
import Baichuan from '@lobehub/icons/es/Baichuan/components/Color';
import ByteDance from '@lobehub/icons/es/ByteDance/components/Color';
import DeepSeek from '@lobehub/icons/es/DeepSeek/components/Color';
import Doubao from '@lobehub/icons/es/Doubao/components/Color';
import Google from '@lobehub/icons/es/Google/components/Color';
import Hunyuan from '@lobehub/icons/es/Hunyuan/components/Color';
import InternLM from '@lobehub/icons/es/InternLM/components/Color';
import Kimi from '@lobehub/icons/es/Kimi/components/Color';
import Ling from '@lobehub/icons/es/Ling/components/Color';
import LongCat from '@lobehub/icons/es/LongCat/components/Color';
import Meta from '@lobehub/icons/es/Meta/components/Color';
import Minimax from '@lobehub/icons/es/Minimax/components/Color';
import Mistral from '@lobehub/icons/es/Mistral/components/Color';
import Moonshot from '@lobehub/icons/es/Moonshot/components/Mono';
import OpenAI from '@lobehub/icons/es/OpenAI/components/Mono';
import OpenRouter from '@lobehub/icons/es/OpenRouter/components/Color';
import Qwen from '@lobehub/icons/es/Qwen/components/Color';
import Qiniu from '@lobehub/icons/es/Qiniu/components/Color';
import PPIO from '@lobehub/icons/es/PPIO/components/Color';
import SenseNova from '@lobehub/icons/es/SenseNova/components/Color';
import SiliconCloud from '@lobehub/icons/es/SiliconCloud/components/Color';
import Spark from '@lobehub/icons/es/Spark/components/Color';
import Stepfun from '@lobehub/icons/es/Stepfun/components/Mono';
import StateCloud from '@lobehub/icons/es/StateCloud/components/Color';
import Tencent from '@lobehub/icons/es/Tencent/components/Color';
import TencentCloud from '@lobehub/icons/es/TencentCloud/components/Color';
import HuaweiCloud from '@lobehub/icons/es/HuaweiCloud/components/Color';
import Wenxin from '@lobehub/icons/es/Wenxin/components/Color';
import Yi from '@lobehub/icons/es/Yi/components/Color';
import Zhipu from '@lobehub/icons/es/Zhipu/components/Color';
import OpenCode from '@lobehub/icons/es/OpenCode/components/Mono';
import Together from '@lobehub/icons/es/Together/components/Color';
import DeepInfra from '@lobehub/icons/es/DeepInfra/components/Color';
import Baseten from '@lobehub/icons/es/Baseten/components/Mono';
import Ai360 from '@lobehub/icons/es/Ai360/components/Color';
import CommandCode from '@lobehub/icons/es/CommandCode/components/Color';
import XiaomiMiMo from '@lobehub/icons/es/XiaomiMiMo/components/Mono';
import Ai2 from '@lobehub/icons/es/Ai2/components/Color';
import Ai21 from '@lobehub/icons/es/Ai21/components/Mono';
import Arcee from '@lobehub/icons/es/Arcee/components/Color';
import Aws from '@lobehub/icons/es/Aws/components/Color';
import Cohere from '@lobehub/icons/es/Cohere/components/Color';
import IBM from '@lobehub/icons/es/IBM/components/Mono';
import Inception from '@lobehub/icons/es/Inception/components/Mono';
import LG from '@lobehub/icons/es/LG/components/Color';
import Liquid from '@lobehub/icons/es/Liquid/components/Mono';
import Microsoft from '@lobehub/icons/es/Microsoft/components/Color';
import Nvidia from '@lobehub/icons/es/Nvidia/components/Color';
import NousResearch from '@lobehub/icons/es/NousResearch/components/Mono';
import Perplexity from '@lobehub/icons/es/Perplexity/components/Color';
import Reka from '@lobehub/icons/es/Reka/components/Mono';
import Upstage from '@lobehub/icons/es/Upstage/components/Color';
import XAI from '@lobehub/icons/es/XAI/components/Mono';
import Claude from '@lobehub/icons/es/Claude/components/Color';
import Gemini from '@lobehub/icons/es/Gemini/components/Color';
import Gemma from '@lobehub/icons/es/Gemma/components/Color';
import Grok from '@lobehub/icons/es/Grok/components/Mono';
import Nova from '@lobehub/icons/es/Nova/components/Color';

export type BrandGlyphProps = {
  size?: number | string;
  className?: string;
  style?: React.CSSProperties;
  color?: string;
};

/** 无官方图标的云服务厂商使用的中性云图形 */
function GenericCloud({ size = 24, color = '#777680', className, style }: BrandGlyphProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <path d="M7 18h10a3.5 3.5 0 0 0 .3-7 5.5 5.5 0 0 0-10.5-1.4A4 4 0 0 0 7 18Z" />
    </svg>
  );
}

/**
 * 品牌图形注册表：键为 LobeHub Icons 的图标名
 * 统一使用无底色变体（Color 彩色 / Mono 单色），不再叠圆形或圆角底板
 */
export const BRAND_GLYPHS: Record<string, ComponentType<BrandGlyphProps>> = {
  Anthropic,
  Alibaba,
  BAAI,
  Baidu,
  Baichuan,
  ByteDance,
  DeepSeek,
  Doubao,
  Google,
  Hunyuan,
  InternLM,
  Kimi,
  Ling,
  LongCat,
  Meta,
  Minimax,
  Mistral,
  Moonshot,
  OpenAI,
  OpenRouter,
  Qwen,
  Qiniu,
  PPIO,
  SenseNova,
  SiliconCloud,
  Spark,
  Stepfun,
  StateCloud,
  Tencent,
  TencentCloud,
  HuaweiCloud,
  Wenxin,
  Yi,
  Zhipu,
  OpenCode,
  Together,
  DeepInfra,
  Baseten,
  Ai360,
  XiaomiMiMo,
  CommandCode,
  Ai2,
  Ai21,
  Arcee,
  Aws,
  Cohere,
  IBM,
  Inception,
  LG,
  Liquid,
  Microsoft,
  Nvidia,
  NousResearch,
  Perplexity,
  Reka,
  Upstage,
  XAI,
  Claude,
  Gemini,
  Gemma,
  Grok,
  Nova,
  JDCloud: GenericCloud,
  Tianyi: StateCloud,
  UCloud: GenericCloud,
  SCNet: GenericCloud,
  Unbranded: GenericCloud,
};

/** 单色图标品牌的主色，彩色图标忽略此表 */
export const BRAND_TINT: Record<string, string> = {
  BAAI: '#1A73E8',
  Stepfun: '#0F62FE',
  Anthropic: '#D97757',
  Moonshot: '#111111',
  OpenAI: '#111111',
  OpenCode: '#111111',
  Baseten: '#19E76E',
  IBM: '#0F62FE',
  Inception: '#111111',
  Liquid: '#111111',
  NousResearch: '#111111',
  Reka: '#111111',
  XAI: '#111111',
  Grok: '#111111',
  JDCloud: '#e1251b',
  UCloud: '#0057FF',
  SCNet: '#1B57C7',
  Unbranded: '#777680',
};

/** 名称到图标名的别名映射，覆盖中文厂商名与常见写法 */
export const BRAND_ALIASES: Record<string, string> = {
  deepseek: 'DeepSeek',
  深度求索: 'DeepSeek',
  qwen: 'Qwen',
  '通义千问': 'Qwen',
  千问: 'Qwen',
  通义: 'Qwen',
  alibaba: 'Alibaba',
  阿里云: 'Alibaba',
  aliyun: 'Alibaba',
  zhipu: 'Zhipu',
  智谱: 'Zhipu',
  智谱ai: 'Zhipu',
  glm: 'Zhipu',
  chatglm: 'Zhipu',
  siliconcloud: 'SiliconCloud',
  siliconflow: 'SiliconCloud',
  硅基流动: 'SiliconCloud',
  kimi: 'Kimi',
  moonshot: 'Moonshot',
  月之暗面: 'Moonshot',
  minimax: 'Minimax',
  abab: 'Minimax',
  hunyuan: 'Hunyuan',
  混元: 'Hunyuan',
  腾讯混元: 'Hunyuan',
  tencent: 'Tencent',
  腾讯云: 'TencentCloud',
  tokenhub: 'TencentCloud',
  华为云: 'HuaweiCloud',
  huaweicloud: 'HuaweiCloud',
  doubao: 'Doubao',
  豆包: 'Doubao',
  bytedance: 'ByteDance',
  字节跳动: 'ByteDance',
  火山方舟: 'ByteDance',
  baidu: 'Baidu',
  百度: 'Baidu',
  百度千帆: 'Baidu',
  wenxin: 'Wenxin',
  文心: 'Wenxin',
  文心一言: 'Wenxin',
  ernie: 'Wenxin',
  spark: 'Spark',
  xfyun: 'Spark',
  iflytek: 'Spark',
  讯飞: 'Spark',
  讯飞星火: 'Spark',
  星火: 'Spark',
  stepfun: 'Stepfun',
  阶跃星辰: 'Stepfun',
  阶跃: 'Stepfun',
  baichuan: 'Baichuan',
  百川智能: 'Baichuan',
  百川: 'Baichuan',
  baai: 'BAAI',
  智源: 'BAAI',
  智源研究院: 'BAAI',
  北京智源人工智能研究院: 'BAAI',
  longcat: 'LongCat',
  美团: 'LongCat',
  ling: 'Ling',
  蚂蚁百灵: 'Ling',
  百灵: 'Ling',
  yi: 'Yi',
  '01.ai': 'Yi',
  零一万物: 'Yi',
  internlm: 'InternLM',
  书生: 'InternLM',
  meta: 'Meta',
  llama: 'Meta',
  mistral: 'Mistral',
  mixtral: 'Mistral',
  google: 'Google',
  gemma: 'Gemma',
  gemini: 'Gemini',
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
  opencode: 'OpenCode',
  'open code': 'OpenCode',
  together: 'Together',
  'together ai': 'Together',
  deepinfra: 'DeepInfra',
  'deep infra': 'DeepInfra',
  baseten: 'Baseten',
  ai360: 'Ai360',
  '360': 'Ai360',
  '360智脑': 'Ai360',
  commandcode: 'CommandCode',
  'command code': 'CommandCode',
  anthropic: 'Anthropic',
  claude: 'Claude',
  grok: 'Grok',
  nova: 'Nova',
  jdcloud: 'JDCloud',
  jd: 'JDCloud',
  京东云: 'JDCloud',
  京东: 'JDCloud',
  tianyi: 'Tianyi',
  '天翼 ai': 'Tianyi',
  天翼: 'Tianyi',
  天翼云: 'Tianyi',
  中国电信: 'Tianyi',
  mimo: 'XiaomiMiMo',
  小米: 'XiaomiMiMo',
  sensenova: 'SenseNova',
  商汤: 'SenseNova',
  商汤日日新: 'SenseNova',
  日日新: 'SenseNova',
  ai2: 'Ai2',
  'allen institute for ai': 'Ai2',
  ai21: 'Ai21',
  'ai21 labs': 'Ai21',
  arcee: 'Arcee',
  'arcee ai': 'Arcee',
  aws: 'Aws',
  amazon: 'Aws',
  cohere: 'Cohere',
  ibm: 'IBM',
  inception: 'Inception',
  lg: 'LG',
  'lg ai research': 'LG',
  liquid: 'Liquid',
  'liquid ai': 'Liquid',
  microsoft: 'Microsoft',
  nvidia: 'Nvidia',
  nousresearch: 'NousResearch',
  'nous research': 'NousResearch',
  perplexity: 'Perplexity',
  reka: 'Reka',
  'reka ai': 'Reka',
  upstage: 'Upstage',
  xai: 'XAI',
  spacexai: 'XAI',
  'z ai': 'Zhipu',
  'z.ai': 'Zhipu',
  'z-ai': 'Zhipu',
  inclusionai: 'Ling',
  'bytedance seed': 'ByteDance',
  ppio: 'PPIO',
  派欧: 'PPIO',
  派欧云: 'PPIO',
  qiniu: 'Qiniu',
  七牛: 'Qiniu',
  七牛云: 'Qiniu',
  ksyun: 'Unbranded',
  金山云: 'Unbranded',
  金山云星流: 'Unbranded',
  ucloud: 'UCloud',
  优刻得: 'UCloud',
  优云智算: 'UCloud',
  compshare: 'UCloud',
  scnet: 'SCNet',
  超算: 'SCNet',
  超算互联网: 'SCNet',
  国家超算互联网: 'SCNet',
  未标注: 'Unbranded',
  未知: 'Unbranded',
};

/** 模型名里出现这些特征就判定归属品牌，顺序即优先级 */
const NAME_RULES: Array<[RegExp, string]> = [
  [/deepseek/i, 'DeepSeek'],
  [/qwen|通义|千问/i, 'Qwen'],
  [/glm|chatglm|zhipu|智谱/i, 'Zhipu'],
  [/kimi|moonshot|月之暗面/i, 'Kimi'],
  [/minimax|abab|hailuo|海螺/i, 'Minimax'],
  [/(^|[^a-z])hy\s?-?\d|hunyuan|混元|tencent\s*hy/i, 'Hunyuan'],
  [/doubao|豆包/i, 'Doubao'],
  [/ernie|wenxin|文心/i, 'Wenxin'],
  [/^spark|xfyun|讯飞|星火/i, 'Spark'],
  [/step\s?-?\d|stepfun|阶跃/i, 'Stepfun'],
  [/baai|智源|aquila|bge-|flagembedding/i, 'BAAI'],
  [/baichuan|百川/i, 'Baichuan'],
  [/(^|[^a-z])ling([^a-z]|$)|百灵|inclusion/i, 'Ling'],
  [/longcat|龙猫/i, 'LongCat'],
  [/(^|[^a-z0-9])yi[-.\s]|零一万物|01\.ai/i, 'Yi'],
  [/internlm|书生/i, 'InternLM'],
  [/nemotron/i, 'Nvidia'],
  [/hermes/i, 'NousResearch'],
  [/llama|meta-/i, 'Meta'],
  [/mistral|mixtral|magistral|devstral|ministral/i, 'Mistral'],
  [/gemini/i, 'Gemini'],
  [/gemma/i, 'Gemma'],
  [/gpt|openai|(^|[^a-z])o[13](-|$)/i, 'OpenAI'],
  [/mimo|小米/i, 'XiaomiMiMo'],
  [/sensenova|商汤|日日新/i, 'SenseNova'],
  [/ppio|派欧/i, 'PPIO'],
  [/jdcloud|京东/i, 'JDCloud'],
  [/tianyi|中国电信|天翼|天翼云|天翼 ai/i, 'Tianyi'],
  [/claude/i, 'Claude'],
  [/siliconcloud|siliconflow/i, 'SiliconCloud'],
  [/grok/i, 'Grok'],
  [/(^|[^a-z])nova([^a-z]|$)/i, 'Nova'],
  [/cohere|command\s?-?a/i, 'Cohere'],
];

/** 直接按图标名或别名取注册表键 */
export function resolveBrandKey(name: string | null | undefined): string | null {
  if (!name) return null;
  const raw = name.trim();
  if (!raw) return null;
  if (BRAND_GLYPHS[raw]) return raw;
  const direct = BRAND_ALIASES[raw] ?? BRAND_ALIASES[raw.toLowerCase()] ?? BRAND_ALIASES[raw.replace(/\s+/g, '')];
  if (direct) return direct;
  return null;
}

/** 从模型名推断品牌，取不到返回 null */
export function inferBrandKey(text: string | null | undefined): string | null {
  if (!text) return null;
  for (const [pattern, key] of NAME_RULES) {
    if (pattern.test(text)) return key;
  }
  return null;
}

/** 名称能否解析出品牌图形 */
export function hasBrandGlyph(text: string | null | undefined): boolean {
  return Boolean(inferBrandKey(text) ?? resolveBrandKey(text));
}
