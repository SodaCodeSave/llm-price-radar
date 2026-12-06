/**
 * 把 dist/assets 下的实际产物清单注入 dist/sw.js。
 *
 * Service Worker 拿不到打包后的哈希文件名，靠这里补上：
 * 预缓存全部 JS / CSS 分块，懒加载页面断网时也能打开。
 * 在 build 末尾执行，早于部署。
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSET_DIR = path.join(ROOT, 'dist/assets');
const DETAIL_DIR = path.join(ROOT, 'src/data/details');
const SW_PATH = path.join(ROOT, 'dist/sw.js');
const PLACEHOLDER = '/* __PRECACHE_ASSETS__ */';

if (!existsSync(SW_PATH) || !existsSync(ASSET_DIR)) {
  console.warn('[sw] 找不到 dist/sw.js 或 dist/assets，跳过注入');
  process.exit(0);
}

/* 详情页画像按平台拆包、只在打开某个模型时用到，交给运行时缓存即可，
   首访不必为全部平台预付流量 */
const vendorIds = existsSync(DETAIL_DIR)
  ? readdirSync(DETAIL_DIR)
      .filter((name) => name.endsWith('.json'))
      .map((name) => name.replace(/\.json$/, ''))
  : [];
const detailPattern = vendorIds.length
  ? new RegExp(`^(?:${vendorIds.map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})-`)
  : null;

const assets = readdirSync(ASSET_DIR)
  .filter((name) => /\.(js|css)$/.test(name))
  .filter((name) => !(detailPattern && detailPattern.test(name)))
  .sort();

const total = assets.reduce((sum, name) => sum + statSync(path.join(ASSET_DIR, name)).size, 0);
const list = assets.map((name) => `  './assets/${name}',`).join('\n');

const source = readFileSync(SW_PATH, 'utf8');
if (!source.includes(PLACEHOLDER)) {
  console.warn('[sw] 清单占位符已被替换，跳过');
  process.exit(0);
}

writeFileSync(SW_PATH, source.replace(PLACEHOLDER, list));
console.log(
  `[sw] 预缓存 ${assets.length} 个产物分块（${(total / 1024).toFixed(0)}KB）`,
);
