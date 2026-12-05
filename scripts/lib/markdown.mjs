/**
 * Markdown 表格解析：智谱 / 阶跃 / 火山方舟的官方文档都是 Markdown，
 * 直接抓 .md 或文档 API 比渲染页面稳定得多。
 */
import { stripTags } from './html-table.mjs';

/** 还原 Markdown 转义与行内标签 */
export function cleanCell(value) {
  return stripTags(
    String(value ?? '')
      .replace(/\\-/g, '-')
      .replace(/\\_/g, '_')
      .replace(/\\\./g, '.')
      .replace(/\\\|/g, '|')
      .replace(/\\\[/g, '[')
      .replace(/\\\]/g, ']')
      .replace(/\\</g, '<')
      .replace(/\\>/g, '>'),
  );
}

function splitRow(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cleanCell(cell));
}

const isDivider = (cells) => cells.length > 1 && cells.every((cell) => /^:?-{1,}:?$/.test(cell));

/**
 * 解析全文里的所有 Markdown 表格，记录表格前最近的标题，便于按章节筛选。
 * 返回 [{ section, rows: string[][] }]
 */
export function parseMarkdownTables(markdown) {
  const lines = String(markdown ?? '').split(/\r?\n/);
  const tables = [];
  let section = '';
  let current = null;

  for (const line of lines) {
    const heading = line.match(/^\s{0,3}#{1,6}\s+(.+)$/);
    if (heading) {
      section = cleanCell(heading[1]);
      current = null;
      continue;
    }
    if (line.includes('|')) {
      if (!current) {
        current = { section, rows: [] };
        tables.push(current);
      }
      const cells = splitRow(line);
      if (!isDivider(cells)) current.rows.push(cells);
    } else {
      current = null;
    }
  }

  return tables.filter((table) => table.rows.length >= 2);
}
