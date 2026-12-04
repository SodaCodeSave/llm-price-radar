/**
 * 用无头浏览器渲染页面并导出可见文本，供人工核对价格表
 * 用法：node scripts/dump-page.mjs <url> [关键字]
 */
import { writeFileSync, mkdirSync } from 'node:fs';

const PORT = process.env.CDP_PORT ?? '9555';
const url = process.argv[2];
const keyword = process.argv[3] ?? '';

if (!url) {
  console.error('usage: node scripts/dump-page.mjs <url> [keyword]');
  process.exit(1);
}

const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const page = list.find((t) => t.type === 'page');
if (!page) {
  console.error('no debug target, start Edge with --remote-debugging-port');
  process.exit(1);
}

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.readyState === 1 ? r() : (ws.onopen = r)));

let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
};
const send = (method, params = {}) =>
  new Promise((res) => {
    const mid = ++id;
    pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const evaluate = async (expression) =>
  (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;

await send('Page.enable');
await send('Page.navigate', { url });
await wait(6000);

// 懒加载页面：逐步滚动到底部再回顶
await evaluate(`(async () => {
  const step = Math.round(innerHeight * 0.8);
  for (let y = 0; y < document.body.scrollHeight; y += step) {
    window.scrollTo(0, y);
    await new Promise(r => setTimeout(r, 220));
  }
  window.scrollTo(0, 0);
  await new Promise(r => setTimeout(r, 400));
  return 1;
})()`);
await wait(1200);

const text = await evaluate('document.body.innerText');
const title = await evaluate('document.title');

mkdirSync('scripts/.cache', { recursive: true });
const slug = url.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-').slice(0, 60);
writeFileSync(`scripts/.cache/${slug}.txt`, text ?? '', 'utf8');

console.log(`TITLE: ${title}`);
const body = text ?? '';
if (keyword) {
  const at = body.indexOf(keyword);
  console.log(at >= 0 ? body.slice(Math.max(0, at - 400), at + 4000) : `[未找到关键字 ${keyword}]`);
} else {
  console.log(body.slice(0, 6000));
}
ws.close();
