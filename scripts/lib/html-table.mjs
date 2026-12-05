/**
 * 静态 HTML 抓取与表格解析工具：抓不到就抛错，交给 CI 的 continue-on-error 兜底。
 */
import { setTimeout as sleep } from 'node:timers/promises';

export const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** 带超时与重试的 fetch 文本：网络错误 / 5xx 退避重试，4xx 直接抛错 */
export async function fetchText(url, { timeout = 30000, headers = {}, retries = 3 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, {
        headers: { 'user-agent': UA, 'accept-language': 'zh-CN', ...headers },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      const status = Number(String(error.message).match(/^HTTP (\d+)/)?.[1] ?? 0);
      const retryable = !status || status >= 500;
      if (!retryable || attempt === retries) throw error;
      await sleep(attempt * 2000);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

/** 去标签并压缩空白 */
export function stripTags(html) {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

const attr = (tag, name) => {
  const match = tag.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i'));
  return match ? Number(match[1]) || 1 : 1;
};

/**
 * 把页面里的所有 <table> 解析成二维网格，按 rowspan / colspan 还原合并单元格。
 * 返回 [{ rows: string[][] }]
 */
export function parseTables(html) {
  const tables = [...String(html).matchAll(/<table[\s\S]*?<\/table>/gi)].map((match) => match[0]);
  return tables.map((tableHtml) => ({ rows: toGrid(tableHtml) }));
}

function toGrid(tableHtml) {
  const grid = [];
  /** 列号 -> { value, remaining }，用于承接上一行的 rowspan */
  const pending = new Map();

  for (const rowMatch of tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cellMatches = [...rowMatch[1].matchAll(/<(t[dh])\b([^>]*)>([\s\S]*?)<\/\1>/gi)];
    if (!cellMatches.length) continue;

    const sparse = new Map();
    for (const [col, cell] of pending) {
      sparse.set(col, cell.value);
      if (cell.remaining <= 1) pending.delete(col);
      else cell.remaining -= 1;
    }

    let col = 0;
    for (const cell of cellMatches) {
      const attrs = cell[2];
      const rowspan = attr(attrs, 'rowspan');
      const colspan = attr(attrs, 'colspan');
      const value = stripTags(cell[3]);
      while (sparse.has(col)) col += 1;
      for (let i = 0; i < colspan; i += 1) {
        sparse.set(col + i, i === 0 ? value : '');
        if (rowspan > 1) pending.set(col + i, { value: i === 0 ? value : '', remaining: rowspan - 1 });
      }
      col += colspan;
    }

    const max = Math.max(-1, ...sparse.keys());
    const row = [];
    for (let i = 0; i <= max; i += 1) row.push(sparse.get(i) ?? '');
    if (row.some(Boolean)) grid.push(row);
  }

  return grid;
}

/** 打印网格，调试用 */
export function formatGrid(rows) {
  return rows.map((row) => `| ${row.join(' | ')}`).join('\n');
}
