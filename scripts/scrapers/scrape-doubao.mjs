/**
 * 抓取火山方舟「模型价格」文档。
 * 文档正文由文档中心 API 返回，Content 是 Quill 结构、MDContent 是同一份 Markdown，
 * 因此直接用 MDContent，无需渲染页面。
 *
 * 用法：node scripts/scrapers/scrape-doubao.mjs
 * 输出：scripts/.cache/doubao-doc.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchText } from '../lib/html-table.mjs';

const DOC_ID = '1099320';
const API = `https://www.volcengine.com/api/doc/getDocDetail?DocumentID=${DOC_ID}`;

const first = JSON.parse(await fetchText(API));
const redirect = first?.Result?.RedirectInfo?.RedirectDocumentID;
const detail = redirect ? JSON.parse(await fetchText(`https://www.volcengine.com/api/doc/getDocDetail?DocumentID=${redirect}`)) : first;
const markdown = detail?.Result?.MDContent ?? '';
if (!/在线推理/.test(markdown)) throw new Error('火山方舟价格文档结构变化，未找到「在线推理」章节');

mkdirSync('scripts/.cache', { recursive: true });
writeFileSync(
  'scripts/.cache/doubao-doc.json',
  `${JSON.stringify(
    {
      fetchedAt: new Date().toISOString(),
      sourceUrl: `https://www.volcengine.com/docs/82379/${detail.Result.DocumentID}`,
      title: detail.Result.Title,
      markdown,
    },
    null,
    2,
  )}\n`,
);

console.log(`[scrape] 火山方舟：${detail.Result.Title}（${markdown.length} 字符）-> scripts/.cache/doubao-doc.json`);
