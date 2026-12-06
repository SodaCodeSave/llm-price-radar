import type { ApiCompat, Vendor } from '../types';

/** 片段生成所需的最小入参 */
export interface SnippetInput {
  modelId: string;
  vendor: Vendor;
  baseUrl: string;
  compat?: ApiCompat[];
  chatPath?: string;
  anthropicBase?: string;
  messagesPath?: string;
}

export interface Snippets {
  curl: string;
  python: string;
  node: string;
  anthropic?: string;
}

const trimSlash = (value: string) => value.replace(/\/+$/, '');

/** 版本化基址直接接 /chat/completions，其余按 OpenAI 默认补 /v1 */
function chatEndpoint(input: SnippetInput): string {
  const path = input.chatPath ?? (/\/(v\d+|compatible-mode\/v\d+|openai)$/.test(new URL(input.baseUrl).pathname)
    ? '/chat/completions'
    : '/v1/chat/completions');
  return `${trimSlash(input.baseUrl)}${path.startsWith('/') ? path : `/${path}`}`;
}

/** 生成不含真实密钥的接入示例，模型 ID 使用 API 实际标识 */
export function buildSnippets(input: SnippetInput): Snippets {
  const model = JSON.stringify(input.modelId);
  const compat = input.compat ?? input.vendor.compat ?? [];
  const baseUrl = trimSlash(input.baseUrl);
  const endpoint = chatEndpoint(input);
  const body = JSON.stringify(
    {
      model: input.modelId,
      messages: [{ role: 'user', content: '你好' }],
      stream: false,
    },
    null,
    2,
  );

  const curl = [
    '# 先在终端执行 export API_KEY="你的密钥"，不要提交真实密钥',
    `curl ${endpoint} \\`,
    '  -H "Content-Type: application/json" \\',
    '  -H "Authorization: Bearer $API_KEY" \\',
    `  -d '${body}'`,
  ].join('\n');

  const python = [
    'import os',
    'from openai import OpenAI',
    '',
    'client = OpenAI(',
    '    api_key=os.environ["API_KEY"],',
    `    base_url="${baseUrl}",`,
    ')',
    '',
    'response = client.chat.completions.create(',
    `    model=${model},`,
    '    messages=[{"role": "user", "content": "你好"}],',
    ')',
    'print(response.choices[0].message.content)',
  ].join('\n');

  const node = [
    'import OpenAI from "openai";',
    '',
    'const client = new OpenAI({',
    '  apiKey: process.env.API_KEY,',
    `  baseURL: ${JSON.stringify(baseUrl)},`,
    '});',
    '',
    'async function main() {',
    '  const response = await client.chat.completions.create({',
    `    model: ${model},`,
    '    messages: [{ role: "user", content: "你好" }],',
    '  });',
    '  console.log(response.choices[0].message.content);',
    '}',
    '',
    'main();',
  ].join('\n');

  if (!compat.includes('anthropic') || !input.anthropicBase) return { curl, python, node };

  const anthropic = [
    'import os',
    'from anthropic import Anthropic',
    '',
    'client = Anthropic(',
    '    api_key=os.environ["API_KEY"],',
    `    base_url=${JSON.stringify(trimSlash(input.anthropicBase))},`,
    ')',
    '',
    'message = client.messages.create(',
    `    model=${model},`,
    '    max_tokens=1024,',
    '    messages=[{"role": "user", "content": "你好"}],',
    ')',
    'print(message.content[0].text)',
  ].join('\n');

  return { curl, python, node, anthropic };
}
