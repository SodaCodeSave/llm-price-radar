/**
 * 抓「静态 HTML 抓不到」的页面：自带无头浏览器渲染，输出表格 + 价格相关文本行。
 *
 * 只用于客户端渲染的页面（Kimi 文档表格、MiniMax M Plan、GLM Coding Plan、
 * OpenCode / Command Code / OpenDesign 定价页等）。纯静态页用 curl 就够了，别走这里。
 *
 * 用法：
 *   node scripts/scrapers/grab.mjs <url>                      # 表格 + 价格行，打印前 200 行
 *   node scripts/scrapers/grab.mjs <url> --grep M Plan        # 只看命中关键词的段落
 *   node scripts/scrapers/grab.mjs <url> --lines 400          # 放宽打印行数
 *   node scripts/scrapers/grab.mjs <url> --text               # 直接打印全文（滚完懒加载）
 *   node scripts/scrapers/grab.mjs <url> --json               # 输出 JSON，便于脚本消费
 *   node scripts/scrapers/grab.mjs <url> --expand             # 先点开「展开更多 / 月付 / 年付」类按钮
 *   node scripts/scrapers/grab.mjs <url> --click 月付         # 点开指定文本的标签后再抓
 *
 * 输出同时落盘到 scripts/.cache/<slug>.txt，完整文本不截断。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findBrowser, headlessArgs } from '../lib/browser.mjs';

/* ---------------- 参数 ---------------- */

const argv = process.argv.slice(2);
const url = argv.find((a) => !a.startsWith('--'));
const flag = (name) => argv.includes(`--${name}`);
const value = (name, fallback) => {
  const at = argv.indexOf(`--${name}`);
  return at >= 0 && argv[at + 1] && !argv[at + 1].startsWith('--') ? argv[at + 1] : fallback;
};

if (!url) {
  console.error('用法: node scripts/scrapers/grab.mjs <url> [--grep 关键词] [--lines 200] [--text] [--json] [--expand]');
  process.exit(1);
}

const keyword = value('grep', '');
const maxLines = Number(value('lines', '200'));
const wantJson = flag('json');
const wantText = flag('text');
const wantExpand = flag('expand');
const clickText = value('click', '');

/* ---------------- 启动无头浏览器 ---------------- */

const port = 9600 + Math.floor(Math.random() * 300);
const profile = mkdtempSync(join(tmpdir(), 'grab-'));
const browser = spawn(findBrowser(), headlessArgs(port, profile), { stdio: 'ignore', windowsHide: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function findTarget() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page;
    } catch {
      /* 还没起来 */
    }
    await sleep(250);
  }
  throw new Error('调试端口未就绪');
}

function closeBrowser() {
  try {
    browser.kill();
  } catch {
    /* ignore */
  }
}

/* ---------------- CDP ---------------- */

const target = await findTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  if (ws.readyState === 1) return resolve();
  ws.onopen = resolve;
  ws.onerror = reject;
});

let seq = 0;
const waiting = new Map();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && waiting.has(msg.id)) {
    waiting.get(msg.id)(msg);
    waiting.delete(msg.id);
  }
};

const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++seq;
    waiting.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });

const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.text);
  return res.result?.result?.value;
};

/* ---------------- 渲染 ---------------- */

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Page.navigate', { url });

// 等 load 完成，之后留出客户端渲染的时间
for (let i = 0; i < 80; i += 1) {
  const state = await evaluate('document.readyState').catch(() => 'loading');
  if (state === 'complete') break;
  await sleep(250);
}

// 表格是异步渲染的，等表格数量稳定后再取，避免慢机器上拿到空表
await evaluate(`(async () => {
  const count = () => document.querySelectorAll('table').length;
  let last = -1;
  let stable = 0;
  for (let i = 0; i < 60; i += 1) {
    const current = count();
    // 5 秒内一个表格都没有，说明这页本来就没有表格，不再空等
    if (current === 0 && i >= 20) return 0;
    if (current > 0 && current === last) {
      stable += 1;
      if (stable >= 3) return current;
    } else {
      stable = 0;
    }
    last = current;
    await new Promise((r) => setTimeout(r, 250));
  }
  return count();
})()`);
await sleep(300);

// 触发懒加载：滚到底再回顶
await evaluate(`(async () => {
  const step = Math.round(innerHeight * 0.85);
  for (let y = 0; y < document.body.scrollHeight; y += step) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 180));
  }
  window.scrollTo(0, 0);
  await new Promise((r) => setTimeout(r, 300));
  return 1;
})()`);

if (wantExpand) {
  // 点开「展开更多 / 显示全部」这类折叠区，最多点 20 次
  await evaluate(`(async () => {
    const pattern = /展开|更多|显示全部|show more|expand/i;
    for (let round = 0; round < 20; round += 1) {
      const hit = [...document.querySelectorAll('button, [role="button"], a')].find(
        (el) => pattern.test(el.innerText || '') && el.offsetParent !== null && !el.dataset.grabbed,
      );
      if (!hit) break;
      hit.dataset.grabbed = '1';
      hit.click();
      await new Promise((r) => setTimeout(r, 350));
    }
    return 1;
  })()`);
  await sleep(800);
}

let clickFailed = false;
if (clickText) {
  // 点开指定文本的标签，例如 Step Plan 的「月付」
  const clicked = await evaluate(`(() => {
    const target = ${JSON.stringify(clickText)};
    const hit = [...document.querySelectorAll('button, [role="button"], a, span, div')].find(
      (el) => (el.innerText || '').trim() === target && el.offsetParent !== null,
    );
    if (!hit) return 0;
    hit.click();
    return 1;
  })()`);
  if (!clicked) {
    console.error(`[grab] 未找到可点击标签：${clickText}`);
    clickFailed = true;
  }
  await sleep(600);
}

const payload = await evaluate(`(() => {
  const clean = (s) => (s || '').replace(/\\u00a0/g, ' ').replace(/[ \\t]+/g, ' ').trim();
  const tables = [...document.querySelectorAll('table')].map((table) =>
    [...table.rows].map((row) => [...row.cells].map((cell) => clean(cell.innerText).replace(/\\n+/g, ' / '))),
  );
  return {
    title: document.title,
    url: location.href,
    text: document.body.innerText,
    tables,
  };
})()`);

/* ---------------- 输出 ---------------- */

const allLines = (payload.text ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
const body = payload.text ?? '';

mkdirSync('scripts/.cache', { recursive: true });
const slug = url.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/-+$/, '').slice(0, 70);
writeFileSync(`scripts/.cache/${slug}.txt`, body, 'utf8');

if (wantJson) {
  const rows = payload.tables.flat();
  console.log(JSON.stringify({ title: payload.title, url: payload.url, tables: payload.tables, lines: allLines }, null, 2));
} else {
  console.log(`TITLE: ${payload.title}`);
  console.log(`URL:   ${payload.url}`);
  console.log(`CACHE: scripts/.cache/${slug}.txt (${allLines.length} 行)`);

  if (payload.tables.length) {
    console.log(`\n===== 表格 ${payload.tables.length} 个 =====`);
    payload.tables.forEach((table, index) => {
      if (!table.length) return;
      console.log(`\n--- table ${index + 1} (${table.length} 行) ---`);
      for (const row of table.slice(0, 60)) console.log(row.join(' | '));
    });
  }

  const priceLine = /[¥$€￥]|元|价格|月付|年付|\/月|\/年|套餐|订阅|积分|额度|plan|price/i;
  // 价格常被拆成「¥ / 118 / 月」三个节点，命中行要带上前后各一行才读得出数值
  const keep = new Set();
  allLines.forEach((line, i) => {
    if (priceLine.test(line) || (keyword && line.includes(keyword))) {
      keep.add(i - 1);
      keep.add(i);
      keep.add(i + 1);
    }
  });
  const textLines = wantText
    ? allLines
    : [...keep]
        .filter((i) => i >= 0 && i < allLines.length)
        .sort((a, b) => a - b)
        .map((i) => allLines[i]);

  console.log(`\n===== 文本（${wantText ? '全文' : '价格相关'}，显示前 ${maxLines} 行） =====`);
  const lines = keyword && !wantText
    ? textLines.filter((line) => line.includes(keyword) || priceLine.test(line))
    : textLines;
  console.log(lines.slice(0, maxLines).join('\n'));
  if (lines.length > maxLines) console.log(`... 还有 ${lines.length - maxLines} 行，见 cache 文件或调大 --lines`);
}

ws.close();
closeBrowser();
process.exit(clickFailed ? 2 : 0);
