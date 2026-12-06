/* 站点离线缓存：app shell 与价格数据分开处理，价格永远优先取网络 */
const VERSION = 'llm-radar-v1';
const PRECACHE = `${VERSION}-precache`;
const RUNTIME = `${VERSION}-runtime`;

/* 构建产物清单由 scripts/gen-sw.mjs 在打包后注入，含全部 JS / CSS 分块，
   保证懒加载的页面（排行榜、套餐、调价）断网时也能打开 */
const PRECACHE_URLS = [
  './',
  './index.html',
  './data/pricing-core.json',
  './manifest.webmanifest',
  './favicon.svg',
  './icon-192.png',
  './icon-512.png',
  /* __PRECACHE_ASSETS__ */
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PRECACHE)
      .then((cache) =>
        /* 逐个添加：单个资源缺失不拖垮整批预缓存 */
        Promise.all(
          PRECACHE_URLS.map((url) =>
            cache.add(url).catch(() => {
              /* 忽略单个失败，运行时再按请求回填 */
            }),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, fallbackPath) {
  const cache = await caches.open(RUNTIME);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = (await cache.match(request)) || (await caches.match(request));
    if (cached) return cached;
    if (fallbackPath) {
      const shell = await caches.match(fallbackPath);
      if (shell) return shell;
    }
    return offlineResponse();
  }
}

/** 断网且未缓存时给出明确的 503，避免整个 fetch 被 reject 打断动态导入 */
function offlineResponse() {
  return new Response('', { status: 503, statusText: 'Offline' });
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(RUNTIME);
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    return offlineResponse();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /* 导航请求：联网时取最新页面，断网时回退到已缓存的页面壳 */
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, './index.html'));
    return;
  }

  /* 价格数据：始终保持网络优先，避免拿着过期价格做决策 */
  if (url.pathname.endsWith('/data/pricing-core.json')) {
    event.respondWith(networkFirst(request, null));
    return;
  }

  /* 带内容哈希的构建产物与图标：命中缓存直接返回 */
  event.respondWith(cacheFirst(request));
});
