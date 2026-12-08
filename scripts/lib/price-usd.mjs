/**
 * 海外平台美元价目表的通用折算与字段推导。
 */
export const USD_TO_CNY = 7.2;

/** 美元/百万 tokens 转人民币/百万 tokens */
export function perMillion(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return null;
  return Number((Number(value) * USD_TO_CNY).toFixed(4));
}

/** 美元原价的展示文本 */
export const usdPrice = (value) =>
  value === null || value === undefined ? '未列出' : `$${Number(Number(value).toPrecision(6))}/百万 tokens`;

/** 通用模型标签 */
export function commonTags(text, contextLength) {
  const value = String(text ?? '');
  const tags = [];
  if (/reasoning|thinking|深度思考/i.test(value)) tags.push('深度思考');
  if (/tools|tool-call|function/i.test(value)) tags.push('Function Call');
  if (/vision|multimodal|image|图片|视觉/i.test(value)) tags.push('视觉理解');
  if (Number(contextLength) >= 1_000_000) tags.push('长上下文');
  return tags;
}

/** 按模型名推断原厂，供跨平台合并与筛选使用 */
export function originFromName(text) {
  const value = String(text ?? '');
  const rules = [
    [/deepseek/i, 'DeepSeek'],
    [/glm|zhipu/i, '智谱'],
    [/kimi|moonshot/i, 'Kimi'],
    [/qwen|qwq/i, '千问'],
    [/minimax/i, 'MiniMax'],
    [/gpt|openai|o[13](-|$)/i, 'OpenAI'],
    [/gemini|gemma/i, 'Google'],
    [/grok/i, 'xAI'],
    [/llama|meta/i, 'Meta'],
    [/mistral|mixtral/i, 'Mistral'],
    [/nemotron|nvidia/i, 'Nvidia'],
    [/step[-\s]?\d|stepfun/i, '阶跃星辰'],
    [/hy4|hunyuan/i, '腾讯混元'],
    [/seed|doubao/i, '豆包'],
  ];
  return rules.find(([pattern]) => pattern.test(value))?.[1] ?? null;
}

/** 通用模型分类 */
export function commonCategory(text) {
  const value = String(text ?? '');
  if (/embedding|rerank/i.test(value)) return 'embedding';
  if (/vision|multimodal|图片|视觉/i.test(value)) return 'vision';
  if (/reasoning|thinking|深度思考/i.test(value)) return 'reasoning';
  if (/code|coder|编程/i.test(value)) return 'code';
  return 'chat';
}

/** 美元计价平台的详情备注 */
export function usdNote({ input, output, cachedInput, cachedWrite, extra = [] }) {
  const parts = [
    `官方价：输入 ${usdPrice(input)}、输出 ${usdPrice(output)}，按 1 USD = ${USD_TO_CNY} CNY 折算为元/百万 tokens；实际计费以平台为准。`,
  ];
  if (cachedInput !== null && cachedInput !== undefined) parts.push(`缓存命中 ${usdPrice(cachedInput)}。`);
  if (cachedWrite !== null && cachedWrite !== undefined) parts.push(`缓存写入 ${usdPrice(cachedWrite)}。`);
  for (const item of extra) if (item) parts.push(item);
  return parts.join('');
}
