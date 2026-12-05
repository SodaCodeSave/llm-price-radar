/**
 * 抓取硅基流动价格页的全部对话模型价格。
 * 站点价格表按厂商折叠，需要先点开所有「展开更多」再取行文本。
 *
 * 用法：node scripts/scrapers/scrape-siliconflow.mjs
 * 输出：scripts/.cache/sf-rows.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { findBrowser, headlessArgs } from '../lib/browser.mjs';

const PORT = 9455;
const URL = 'https://www.siliconflow.cn/pricing';

async function connect() {
  for (let i = 0; i < 30; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = list.find((t) => t.type === 'page' && t.url.includes('siliconflow'));
      if (page) return page;
    } catch {
      /* 端口尚未就绪 */
    }
    await sleep(500);
  }
  throw new Error('无法连接浏览器调试端口');
}

function attach(page) {
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
  });
  const ready = new Promise((r) => (ws.readyState === 1 ? r() : ws.addEventListener('open', r)));
  const send = async (method, params = {}) => {
    await ready;
    return new Promise((res) => {
      const mid = ++id;
      pending.set(mid, res);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
  };
  return { ws, send };
}

const profile = `${process.env.TMPDIR ?? process.env.TEMP ?? '/tmp'}/sf-scrape-${Date.now()}`;
const child = spawn(findBrowser(), [...headlessArgs(PORT, profile).slice(0, -1), URL], {
  stdio: 'ignore',
  detached: false,
});

try {
  const page = await connect();
  const { send, ws } = attach(page);

  await send('Runtime.enable');
  await sleep(3000);

  // 逐个点开折叠区
  const expand = await send('Runtime.evaluate', {
    expression: `(async () => {
      let total = 0;
      for (let i = 0; i < 15; i++) {
        const btns = [...document.querySelectorAll('button')].filter(b => /^展开更多/.test(b.textContent.trim()));
        if (!btns.length) break;
        btns.forEach(b => b.click());
        total += btns.length;
        await new Promise(r => setTimeout(r, 700));
      }
      return total;
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  const expanded = expand.result?.result?.value ?? 0;
  console.log(`[scrape] 展开分组 ${expanded} 个`);

  const dump = await send('Runtime.evaluate', {
    expression: `(() => {
      const anchors = [...document.querySelectorAll('a[href*="models?target="]')];
      return JSON.stringify(anchors.map(a => {
        let el = a.parentElement;
        for (let i = 0; i < 8 && el; i++) {
          const t = el.innerText || '';
          if (/¥|免费/.test(t)) break;
          el = el.parentElement;
        }
        return {
          href: a.getAttribute('href'),
          raw: (el?.innerText || '').trim()
        };
      }));
    })()`,
    returnByValue: true,
  });

  const payload = dump.result?.result?.value;
  if (!payload) throw new Error('未能读取页面内容');

  const rows = JSON.parse(payload);
  mkdirSync('scripts/.cache', { recursive: true });
  writeFileSync('scripts/.cache/sf-rows.json', JSON.stringify({ fetchedAt: new Date().toISOString(), rows }, null, 2));
  console.log(`[scrape] 原始行 ${rows.length} 条 -> scripts/.cache/sf-rows.json`);
  ws.close();
} finally {
  child.kill();
}
