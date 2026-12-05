// 将 src 下的价格数据同步到 public，供运行时刷新接口读取
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const from = resolve(root, 'src/data/pricing.json');
const to = resolve(root, 'public/data/pricing.json');

mkdirSync(dirname(to), { recursive: true });
const text = readFileSync(from, 'utf8');
if (existsSync(to) && readFileSync(to, 'utf8') === text) {
  console.log('[sync-data] 运行数据未变，跳过 public/data/pricing.json');
} else {
  writeFileSync(to, text);
  console.log('[sync-data] pricing.json -> public/data/pricing.json');
}
