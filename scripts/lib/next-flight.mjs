/**
 * Next.js App Router 页面里 self.__next_f.push 内嵌数据的解析工具。
 * AA 的榜单页都靠这套 flight 数据渲染，站点改版时解析会失败，抓取端需保留回退。
 */

/** 把 flight 数据里的转义字符串片段还原成可解析文本 */
export function decodeFlightChunks(html) {
  const chunks = [];
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let match;
  while ((match = re.exec(html))) {
    try {
      chunks.push(JSON.parse(`"${match[1]}"`));
    } catch {
      /* 跳过无法解码的片段 */
    }
  }
  return chunks.join('');
}

/**
 * 从 anchor 之后截取一个完整的 JSON 数组或对象。
 * anchor 需包含起始括号，例如 'initialModels":['
 */
export function extractJsonBlock(text, anchor) {
  const at = text.indexOf(anchor);
  if (at < 0) return null;
  let start = -1;
  for (let i = at; i < at + anchor.length; i += 1) {
    if (text[i] === '[' || text[i] === '{') {
      start = i;
      break;
    }
  }
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '[' || char === '{') depth += 1;
    else if (char === ']' || char === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}
