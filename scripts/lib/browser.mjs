/**
 * 找一个可用于 headless 的 Chromium 内核浏览器。
 * 本地 Windows 用 Edge，GitHub Actions（ubuntu）用系统自带 Chrome。
 * 可用环境变量 CHROME_PATH / EDGE_PATH 覆盖。
 */
import { existsSync } from 'node:fs';

const CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.EDGE_PATH,
  // Windows
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  // macOS
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  // Linux（GitHub Actions 预装 google-chrome-stable）
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

export function findBrowser() {
  const hit = CANDIDATES.find((path) => {
    try {
      return existsSync(path);
    } catch {
      return false;
    }
  });
  if (!hit) {
    throw new Error('找不到 Edge / Chrome，可用 CHROME_PATH=/path/to/chrome 指定');
  }
  return hit;
}

/** headless 模式下通用的启动参数 */
export function headlessArgs(port, profile) {
  return [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--window-size=1440,1100',
    'about:blank',
  ];
}
