// 将 src 下的价格数据同步到 public，供运行时刷新接口读取
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const from = resolve(root, 'src/data/pricing.json');
const to = resolve(root, 'public/data/pricing.json');

await mkdir(dirname(to), { recursive: true });
await copyFile(from, to);
console.log('[sync-data] pricing.json -> public/data/pricing.json');
